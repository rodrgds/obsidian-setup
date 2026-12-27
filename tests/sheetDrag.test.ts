import { test } from "node:test";
import * as assert from "node:assert/strict";
import { bindSheetDrag } from "../src/views/sheetDrag";

function sheet(height = 420, dirty = false, nested = "") {
  let closes = 0;
  const panel = Object.assign(new EventTarget(), {
    offsetHeight: height, style: { translate: "" }, scrollTop: 0,
    closest: (selector: string) => nested && selector.split(/,\s*/).includes(nested) ? {} : null,
    ownerDocument: { defaultView: { matchMedia: () => ({ matches: true }) } }
  });
  bindSheetDrag(panel as unknown as HTMLElement, () => !dirty, () => closes++);
  function touch(type: string, y: number, x = 20) {
    const point = { identifier: 0, clientX: x, clientY: y };
    return panel.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
      touches: type === "touchend" ? [] : [point], changedTouches: [point]
    }));
  }
  touch("touchstart", 50);
  return { panel, touch, closes: () => closes };
}

test("pulls follow the finger in both directions and release below threshold springs back", () => {
  const {panel, touch, closes} = sheet();
  assert.equal(touch("touchmove", 205), false);
  assert.equal(panel.style.translate, "0 155px");
  touch("touchmove", 63);
  assert.equal(panel.style.translate, "0 13px");
  touch("touchend", 63);
  assert.equal(panel.style.translate, "");
  assert.equal(closes(), 0);
});

test("pulling down closes either sheet but cancellation and edited drafts keep it open", () => {
  for (const height of [126, 420]) {
    for (const mode of ["close", "dirty", "cancel"]) {
      const {touch, closes} = sheet(height, mode === "dirty");
      touch("touchmove", 50 + height / 2);
      touch(mode === "cancel" ? "touchcancel" : "touchend", 50 + height / 2);
      assert.equal(closes(), mode === "close" ? 1 : 0);
    }
  }
});

test("horizontal motion and upward scrolling stay native", () => {
  for (const [x, y] of [[100, 65], [20, 10]]) {
    const {touch, closes} = sheet();
    assert.ok(touch("touchmove", y, x));
    assert.ok(touch("touchend", 220));
    assert.equal(closes(), 0);
  }
});

test("a pull on a subtask or picker belongs to that control", () => {
  for (const nested of [".belki-subtask-row", ".belki-project-menu", ".belki-composer-popover"]) {
    const {touch, closes} = sheet(420, false, nested);
    assert.ok(touch("touchmove", 250));
    assert.ok(touch("touchend", 250));
    assert.equal(closes(), 0);
  }
});
