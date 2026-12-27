import type { Plugin } from "obsidian";
import minimal from "./minimal.css";
import typography from "./rgo.css";
import geist from "./geist-serif-latin.woff2";

const css = minimal + `
@font-face {
  font-family: "Geist Serif";
  src: url(data:font/woff2;base64,${geist}) format("woff2");
  font-weight: 400;
  font-display: swap;
}
` + typography;

export function setupTheme(host: Plugin) {
  const sheets = new Map<Document, HTMLStyleElement>();
  let enabled = false;
  function apply(doc: Document) {
    if (enabled && !sheets.has(doc)) {
      sheets.set(doc, doc.head.createEl("style", { text: css, attr: { "data-setup-theme": "minimal" } }));
    }
  }
  function remove(doc: Document) {
    sheets.get(doc)?.remove();
    sheets.delete(doc);
  }
  const { workspace } = host.app;
  host.registerEvent(workspace.on("window-open", (_, win) => apply(win.document)));
  host.registerEvent(workspace.on("window-close", (_, win) => remove(win.document)));
  host.register(() => sheets.forEach((_, doc) => remove(doc)));
  return (value: boolean) => {
    enabled = value;
    if (!enabled) return sheets.forEach((_, doc) => remove(doc));
    apply(document);
    workspace.iterateAllLeaves(leaf => apply(leaf.getContainer().win.document));
  };
}
