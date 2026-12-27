import { test } from "node:test";
import * as assert from "node:assert/strict";
import { bindTaskTouch } from "../src/views/tasks/taskTouch";

function fixture() {
  const events: string[] = [];
  let onHold: (() => void) | undefined;
  const win = Object.assign(new EventTarget(), {
    setTimeout: (callback: () => void) => { onHold = callback; return 1; },
    clearTimeout: () => { onHold = undefined; }
  });
  const row = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: win }, isConnected: true,
    closest: () => null, addClass() {}, removeClass() {}
  });
  bindTaskTouch(row as unknown as HTMLElement, () => events.push("menu"), () => ({
    move: () => events.push("move"),
    end: () => events.push("drop"),
    cancel: () => events.push("cancel")
  }), () => ({
    move: () => events.push("swiping"),
    end: () => events.push("swiped"),
    cancel: () => events.push("reverted")
  }));
  function touch(type: string, y: number, count = 1, x = 120) {
    const point = { identifier: 0, clientX: x, clientY: y };
    return row.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
      touches: Array(count).fill(point), changedTouches: [point]
    }));
  }
  touch("touchstart", 50);
  return { events, touch, hold: () => onHold?.() };
}

test("a tap or an early swipe leaves native click and scrolling alone", () => {
  for (const distance of [0, 20]) {
    const {events,touch,hold} = fixture();
    if (distance) { assert.ok(touch("touchmove", 50 + distance)); hold(); }
    assert.ok(touch("touchend", 50 + distance, 0));
    hold();
    assert.deepEqual(events, []);
  }
});

test("holding still opens actions on release and suppresses the follow-up click", () => {
  const {events,touch,hold} = fixture();
  hold();
  assert.deepEqual(events, []);
  touch("touchmove", 52);
  assert.equal(touch("touchend", 52, 0), false);
  assert.deepEqual(events, ["menu"]);
});

test("moving after a hold captures the drag until drop or cancellation", () => {
  for (const end of ["touchend", "touchcancel", "multitouch"]) {
    const {events,touch,hold} = fixture();
    hold();
    assert.equal(touch("touchmove", 100), false);
    if (end === "multitouch") touch("touchstart", 120, 2);
    else touch(end, 100, 0);
    assert.deepEqual(events, ["move", end === "touchend" ? "drop" : "cancel"]);
  }
});

test("horizontal intent takes priority before a hold and cannot open the task or menu", () => {
  const {events,touch,hold} = fixture();
  assert.equal(touch("touchmove", 51, 1, 94), false);
  hold();
  assert.equal(touch("touchend", 54, 0, 20), false);
  assert.deepEqual(events, ["swiping", "swiped"]);
});

test("cancelled horizontal swipes reset and diagonal scrolling stays native", () => {
  const left = fixture();
  left.touch("touchmove", 54, 1, 86);
  left.touch("touchcancel", 54, 0, 80);
  assert.deepEqual(left.events, ["swiping", "reverted"]);
  const scroll = fixture();
  assert.equal(scroll.touch("touchmove", 70, 1, 105), true);
  assert.equal(scroll.touch("touchmove", 80, 1, 20), true);
  assert.deepEqual(scroll.events, []);
});

test("rightward motion stays native and cannot complete a task", () => {
  const {events,touch,hold} = fixture();
  assert.equal(touch("touchmove", 51, 1, 142), true);
  hold();
  assert.equal(touch("touchend", 52, 0, 250), true);
  assert.deepEqual(events, []);
});
