import { expect, mock, test } from "bun:test";

import { MediaIndex } from "../../src/site/media";
import type { Vault } from "../../src/site/render";

import type { Command, Plugin } from "obsidian";

// Exercise the command on the same host as every other module, with a pending
// editor save. No real vault, publication or network is involved.
const noop = () => {};
class MarkdownView {
  constructor(
    readonly file: object,
    readonly save: () => void,
  ) {}
}
const showIssues = mock(noop);
mock.module("obsidian", () => ({
  MarkdownView,
  MarkdownRenderChild: class {},
  EditorSuggest: class {},
  SuggestModal: class {},
  Modal: class {
    open = showIssues;
  },
  ItemView: class {},
  Setting: class {},
  requestUrl: noop,
  Editor: class {},
  App: class {},
  Notice: class {},
  TFile: class {},
  debounce: (fn: () => void) => Object.assign(fn, { cancel: noop }),
  editorInfoField: {},
  editorLivePreviewField: {},
  setIcon: noop,
  setTooltip: noop,
}));
const { LogoWidget } = await import("../../src/site/editor");

// media.json is read on first use, so an open note first draws its logos
// with no media ("?"). CodeMirror keeps a widget's old DOM whenever the new
// widget is `eq` to it, so a logo must compare unequal once media has loaded.
test("a logo drawn before media.json loaded is redrawn once it has", () => {
  const loaded = MediaIndex.parse(
    JSON.stringify({
      version: 1,
      files: [{ id: 1, file: "a.png", mimeType: "image/png", alt: "a" }],
    }),
  );
  expect(loaded.get("a.png")).toBeDefined();
  let media = new MediaIndex();
  const vault: Vault = { media: () => media, resource: () => undefined };

  const before = new LogoWidget("a.png", vault);
  media = loaded;
  const after = new LogoWidget("a.png", vault);

  expect(after.eq(before)).toBe(false);
  expect(new LogoWidget("a.png", vault).eq(after)).toBe(true);
});

const { installSite } = await import("../../src/site");

test("Publish validates the current editor contents before writing a snapshot", async () => {
  const cleanups: (() => void)[] = [];
  const commands = new Map<string, Command>();
  const file = {
    path: "site/posts/example.md",
    basename: "example",
    stat: { mtime: 1, size: 10 },
  };
  const valid =
    "---\ntitle: Post\nslug: post\ndescription: Intro\npublishedAt: 2026-03-01\n---\n";
  let disk = valid;
  let draft = "---\ntitle: Post\n---\n";
  const editor = new MarkdownView(file, () => {
    disk = draft;
  });
  const snapshot = mock((_path: string, _text: string) => {});
  const stamp = mock(noop);
  const registerLink = mock(noop);
  const host = {
    app: {
      workspace: {
        on: noop,
        onLayoutReady: noop,
        getActiveFile: () => file,
        getLeavesOfType: () =>
          snapshot.mock.calls.length ? [] : [{ view: editor }],
      },
      vault: {
        on: noop,
        getFileByPath: () => null,
        getMarkdownFiles: () => [file],
        cachedRead: () => disk,
        read: () => disk,
        create: snapshot,
      },
      fileManager: { processFrontMatter: stamp },
      metadataCache: { on: noop },
    },
    register: (fn: () => void) => cleanups.push(fn),
    registerEvent: noop,
    registerView: noop,
    registerDomEvent: noop,
    registerEditorExtension: noop,
    registerEditorSuggest: noop,
    registerMarkdownPostProcessor: noop,
    registerMarkdownCodeBlockProcessor: noop,
    registerObsidianProtocolHandler: registerLink,
    addCommand: (cmd: Command) => commands.set(cmd.id, cmd),
  };
  const globals = {
    window: { setTimeout: noop, clearTimeout: noop },
    document: {},
    IntersectionObserver: class {
      disconnect() {}
    },
  };
  Object.assign(globalThis, globals);
  try {
    installSite(host as unknown as Plugin, {
      load: () => ({}),
      save: async () => {},
    });
    expect(registerLink).toHaveBeenCalledWith("rgo-site", expect.any(Function));
    expect(commands.get("publish")?.checkCallback?.(false)).toBe(true);
    await Bun.sleep(0);
    expect(snapshot).not.toHaveBeenCalled();
    expect(stamp).not.toHaveBeenCalled();
    expect(showIssues).toHaveBeenCalled();

    // A corrected draft should be accepted immediately, even when the file
    // metadata has not updated and the previous check is cached.
    draft = valid + "New paragraph.";
    expect(commands.get("publish")?.checkCallback?.(false)).toBe(true);
    await Bun.sleep(0);
    expect(stamp).toHaveBeenCalledTimes(1);
    expect(snapshot).toHaveBeenCalledTimes(1);
    const [path, body] = snapshot.mock.calls[0]!;
    expect(path).toBe("site/posts/example.published.json");
    expect(JSON.parse(body).text).toBe(draft);
  } finally {
    for (const dispose of cleanups) dispose();
    for (const key of Object.keys(globals))
      Reflect.deleteProperty(globalThis, key);
  }
});
