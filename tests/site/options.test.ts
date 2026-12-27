import { expect, test } from "bun:test";

import { siteOptions } from "../../src/site/options";

test("preview is opt-in and accepts only HTTP(S) endpoints without credentials", () => {
  for (const sitePreviewUrl of [
    undefined,
    "",
    "file:///tmp",
    "https://user@example.com",
    "javascript:void 0",
  ]) {
    expect(siteOptions({ sitePreviewUrl }).previewUrl).toBeUndefined();
  }
  const endpoint = "https://preview.example.org/_preview";
  expect(siteOptions({ sitePreviewUrl: endpoint }).previewUrl).toBe(endpoint);
  expect(siteOptions(null)).toEqual({});
});

test("the age counter requires a real ISO calendar date", () => {
  expect(
    siteOptions({ siteBirthDate: "2001-02-29" }).birthTime,
  ).toBeUndefined();
  expect(siteOptions({ siteBirthDate: "2000-02-29" }).birthTime).toBe(
    Date.UTC(2000, 1, 29),
  );
});
