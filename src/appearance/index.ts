import { Plugin, Setting } from "obsidian";
import {
  accents, appearance, choice, colors, easing, flag, interfaceMotion, media, noteMotion,
  numeric, timings, typography, Values, widths, workspaceControls,
} from "./preferences";

type Section = "minimal" | "animations";
type Preferences = Partial<Record<Section, Values | null>>;
interface Options extends Preferences {
  save: (kind: Section, value: Values) => Promise<void>;
  settings: (kind: Section, render: (container: HTMLElement) => void) => void;
  theme: (enabled: boolean) => void;
}

// Keep track of what this instance changed, including in detached windows.
function styleDocument(doc: Document, { classes, styles }: ReturnType<typeof appearance>) {
  const { body } = doc;
  const added = [...classes].filter(name => !body.classList.contains(name));
  const initial = new Map<string, string>();
  body.classList.add(...added);
  for (const [key, value] of Object.entries(styles)) {
    initial.set(key, body.style.getPropertyValue(key));
    body.style.setProperty(key, value);
  }

  const darkPanels: Element[] = [];
  if (classes.has("minimal-light-contrast") && body.classList.contains("theme-light")) {
    body.querySelectorAll(".mod-left-split, .side-dock-ribbon").forEach(panel => {
      if (!panel.classList.contains("theme-dark")) {
        panel.classList.add("theme-dark");
        darkPanels.push(panel);
      }
    });
  }

  return () => {
    body.classList.remove(...added);
    darkPanels.forEach(panel => panel.classList.remove("theme-dark"));
    initial.forEach((value, key) => {
      if (body.style.getPropertyValue(key) === styles[key]) body.style.setProperty(key, value);
    });
  };
}

export function installAppearance(host: Plugin, options: Options) {
  const { vault, workspace } = host.app;
  const data = { minimal: { ...options.minimal }, animations: { ...options.animations } };
  const cleanups = new Map<Document, () => void>();
  let openPage: { kind: Section; container: WeakRef<HTMLElement> } | undefined;

  function refresh() {
    // These are editor preferences. Read them without writing to the vault's app settings.
    const get = (vault as typeof vault & { getConfig?: (key: string) => unknown }).getConfig?.bind(vault);
    const minimal = {
      ...data.minimal,
      folding: get?.("foldHeading") ?? data.minimal.folding,
      lineNumbers: get?.("showLineNumber") ?? data.minimal.lineNumbers,
      readableLineLength: get?.("readableLineLength") ?? data.minimal.readableLineLength,
    };
    const rules = appearance(minimal, data.animations);
    for (const [doc, cleanup] of cleanups) {
      cleanup();
      cleanups.set(doc, styleDocument(doc, rules));
    }
  }

  function attach(doc: Document) {
    if (!cleanups.has(doc)) cleanups.set(doc, () => {});
  }

  attach(document);
  workspace.iterateAllLeaves(leaf => attach(leaf.getContainer().win.document));
  host.registerEvent(workspace.on("window-open", (_, win) => {
    attach(win.document);
    refresh();
  }));
  host.registerEvent(workspace.on("window-close", (_, win) => {
    cleanups.get(win.document)?.();
    cleanups.delete(win.document);
  }));
  host.registerEvent(workspace.on("css-change", refresh));
  // Obsidian emits this event when its native editor preferences change.
  host.registerEvent((vault as typeof vault & {
    on(event: "config-changed", fn: () => void): ReturnType<typeof workspace.on>;
  }).on("config-changed", refresh));
  host.register(() => {
    cleanups.forEach(cleanup => cleanup());
    cleanups.clear();
  });
  options.theme(data.minimal.enabled !== false);
  refresh();
  workspace.onLayoutReady(refresh);

  async function change(kind: Section, key: string, value: boolean | number | string) {
    data[kind][key] = value;
    if (kind === "minimal" && key === "enabled") options.theme(value === true);
    refresh();
    await options.save(kind, { ...data[kind] });
  }

  function page(kind: Section, container: HTMLElement) {
    openPage = { kind, container: new WeakRef(container) };
    const values = data[kind];
    const heading = (name: string) => new Setting(container).setName(name).setHeading();
    const item = (name: string) => new Setting(container).setName(name);
    function flags(list: typeof accents) {
      for (const option of list) {
        const [key, name] = option;
        const themed = data.minimal.enabled !== false;
        if ((key === "minimalStatus" || key === "enableStatusBarHover") && themed && !data.minimal.showStatusBar) continue;
        if (key === "autoHideScrollbars" && themed && !data.minimal.showScrollbars) continue;
        item(name).addToggle(toggle => toggle.setValue(flag(values, option))
          .onChange(async value => {
            await change(kind, key, value);
            if (key === "showStatusBar") {
              container.empty();
              page(kind, container);
            }
          }));
      }
    }
    function selects(list: typeof colors) {
      for (const option of list) {
        item(option[1]).addDropdown(dropdown => dropdown.addOptions(option[2]).setValue(choice(values, option))
          .onChange(value => change(kind, option[0], value)));
      }
    }
    function ranges(list: typeof timings) {
      for (const option of list) {
        const [key, name, , unit, , min, max, step] = option;
        const current = numeric(values, option);
        const row = item(name).setDesc(current + unit);
        row.addSlider(slider => slider.setLimits(min, max, step).setValue(current).setDynamicTooltip()
          .onChange(value => {
            row.setDesc(value + unit);
            return change(kind, key, value);
          }));
      }
    }

    const enabled = values.enabled !== false;
    item(kind === "minimal" ? "Use Minimal" : "Enable animations")
      .setDesc(kind === "minimal" ? "Use the bundled theme and its appearance settings." : "Follows your system’s reduced motion preference.")
      .addToggle(toggle => toggle.setValue(enabled).onChange(async value => {
        await change(kind, "enabled", value);
        container.empty();
        page(kind, container);
      }));
    if (!enabled) return;
    if (kind === "minimal") {
      heading("Color");
      selects(colors);
      heading("Typography");
      ranges(typography);
      heading("Interface");
      flags(accents);
      flags(workspaceControls);
      heading("Media");
      flags(media);
      selects(widths);
    } else {
      ranges(timings);
      selects([easing]);
      heading("Interface");
      flags(interfaceMotion);
      heading("Notes");
      flags(noteMotion);
    }
  }

  options.settings("minimal", el => page("minimal", el.createDiv()));
  options.settings("animations", el => page("animations", el.createDiv()));
  host.addCommand({
    id: "toggle-focus-mode", name: "Toggle focus mode",
    checkCallback(checking) {
      if (data.minimal.enabled === false) return false;
      if (!checking) void change("minimal", "focusMode", !data.minimal.focusMode);
      return true;
    },
  });

  return {
    onExternalSettingsChange(next: Preferences) {
      const wasEnabled = data.minimal.enabled !== false;
      const minimal = { ...next.minimal };
      const animations = { ...next.animations };
      if (JSON.stringify(minimal) === JSON.stringify(data.minimal) &&
          JSON.stringify(animations) === JSON.stringify(data.animations)) return;
      data.minimal = minimal;
      data.animations = animations;
      const enabled = minimal.enabled !== false;
      if (wasEnabled !== enabled) options.theme(enabled);
      refresh();
      const container = openPage?.container.deref();
      if (openPage && container?.isConnected) {
        container.empty();
        page(openPage.kind, container);
      }
    },
  };
}
