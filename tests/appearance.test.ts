import * as assert from "node:assert/strict";
import { test } from "node:test";
import { appearance } from "../src/appearance/preferences";

test("Minimal applies independent palettes, sizing, native editor preferences and inverse switches", () => {
  const { classes, styles } = appearance({
    lightScheme: "minimal-flexoki-light", darkScheme: "minimal-nord-dark", maxWidth: 88,
    lineWidth: 44, lineHeight: 1.65, bordersToggle: false, trimNames: true,
    readableLineLength: false, folding: false, tableWidth: "table-wide",
  }, {});
  assert.ok(classes.has("minimal-flexoki-light") && classes.has("minimal-nord-dark"));
  assert.ok(classes.has("borders-none") && classes.has("table-wide"));
  assert.ok(!classes.has("full-file-names") && !classes.has("minimal-folding"));
  assert.ok(classes.has("minimal-readable-off") && !classes.has("minimal-readable"));
  assert.equal(styles["--line-width"], "44rem");
  assert.equal(styles["--line-height"], "1.65");
  assert.equal(styles["--max-width"], "88%");
});

test("motion can be customized and disabled independently of Minimal", () => {
  const { classes, styles } = appearance({ enabled: false }, {
    speed: 0.18, easing: "cubic-bezier(0.2, 0, 0, 1)", enableModalAnimations: true, enableButtonAnimations: false,
  });
  assert.equal(styles["--setup-duration"], "0.18s");
  assert.equal(styles["--setup-easing"], "cubic-bezier(0.2, 0, 0, 1)");
  assert.ok(classes.has("setup-dialogs") && !classes.has("setup-buttons"));
  assert.ok(!classes.has("minimal-theme"));
  const still = appearance({}, { enabled: false });
  assert.ok(still.classes.has("minimal-theme"));
  assert.ok(!still.classes.has("setup-motion") && !still.classes.has("setup-dialogs"));
  assert.ok(!("--setup-duration" in still.styles));
});

test("malformed imported preferences cannot inject classes or invalid styles", () => {
  const { classes, styles } = appearance({
    lightStyle: "is-mobile", darkScheme: "constructor", imgWidth: "two words", textSmall: Infinity,
  }, { easing: "unset", speed: -1 });
  assert.ok(classes.has("minimal-light") && classes.has("minimal-flexoki-dark") && classes.has("img-default-width"));
  assert.equal(styles["--font-ui-small"], "13px");
  assert.equal(styles["--setup-duration"], "0.05s");
  assert.notEqual(styles["--setup-easing"], "unset");
});
