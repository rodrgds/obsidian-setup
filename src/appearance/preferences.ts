// Adapted from Minimal Theme Settings 9.0.0. See licenses/minimal-settings.md.
export type Values = Record<string, unknown>;
type Choice = Record<string, string>;
type Flag = [key: string, label: string, cssClass: string, enabled: boolean, invert?: boolean];
type Range = [key: string, label: string, variable: string, unit: string, value: number, min: number, max: number, step: number];
type Select = [key: string, label: string, choices: Choice, value: string];

function schemes(mode: "dark" | "light"): Choice {
  const names = ["Default", "Atom", "Ayu", "Catppuccin", "Eink", "Everforest", "Flexoki", "Gruvbox",
    "macOS", "Nord", "Notion", "Rose Pine", "Solarized", "Things"];
  if (mode === "dark") names.push("Dracula");
  const choices: Choice = {};
  for (const name of names) choices[`minimal-${name.toLowerCase().replace(" ", "-")}-${mode}`] = name;
  return choices;
}

function width(kind: string, label: string): Select {
  const normal = `${kind}-default-width`;
  return [`${kind}Width`, label, {
    [normal]: "Default", [`${kind}-wide`]: "Wide", [`${kind}-max`]: "Maximum", [`${kind}-100`]: "Full",
  }, normal];
}

export const colors: Select[] = [
  ["lightScheme", "Light palette", schemes("light"), "minimal-flexoki-light"],
  ["darkScheme", "Dark palette", schemes("dark"), "minimal-flexoki-dark"],
  ["lightStyle", "Light contrast", {
    "minimal-light": "Default", "minimal-light-tonal": "Low", "minimal-light-contrast": "Dark sidebar",
    "minimal-light-white": "White",
  }, "minimal-light"],
  ["darkStyle", "Dark contrast", {
    "minimal-dark": "Default", "minimal-dark-tonal": "Low", "minimal-dark-black": "Black",
  }, "minimal-dark"],
];
export const widths = [
  width("img", "Images"), width("table", "Tables"), width("iframe", "Embeds"),
  width("map", "Maps"), width("chart", "Charts"),
];
export const typography: Range[] = [
  ["lineHeight", "Line height", "--line-height", "", 1.65, 1, 2.5, 0.05],
  ["lineWidth", "Line width", "--line-width", "rem", 44, 20, 100, 1],
  ["lineWidthWide", "Wide line width", "--line-width-wide", "rem", 50, 20, 120, 1],
  ["maxWidth", "Maximum width", "--max-width", "%", 88, 40, 100, 1],
  ["textSmall", "Small interface text", "--font-ui-small", "px", 13, 9, 24, 1],
];
export const accents: Flag[] = [
  ["colorfulHeadings", "Color headings", "colorful-headings", false],
  ["colorfulFrame", "Color the window frame", "colorful-frame", false],
  ["colorfulActiveStates", "Color active items", "colorful-active", false],
  ["bordersToggle", "Show borders", "borders-none", true, true],
  ["trimNames", "Truncate file names", "full-file-names", true, true],
  ["labeledNav", "Label navigation icons", "labeled-nav", false],
  ["focusMode", "Focus mode", "minimal-focus-mode", false],
  ["underlineInternal", "Underline internal links", "links-int-on", true],
  ["underlineExternal", "Underline external links", "links-ext-on", true],
];
export const workspaceControls: Flag[] = [
  ["showStatusBar", "Show status bar", "setup-hide-status", false, true],
  ["minimalStatus", "Compact status bar", "minimal-status-off", true, true],
  ["showVaultProfile", "Show vault profile", "setup-hide-profile", false, true],
  ["showScrollbars", "Show scrollbars", "setup-hide-scrollbars", false, true],
  ["showPromptHints", "Show prompt hints", "setup-hide-hints", false, true],
];
export const media: Flag[] = [
  ["imgGrid", "Arrange images in a grid", "img-grid", false],
  ["fullWidthMedia", "Expand media to fit", "full-width-media", false],
];
const editor: Flag[] = [
  ["folding", "Fold headings", "minimal-folding", true],
  ["lineNumbers", "Line numbers", "minimal-line-nums", false],
  ["readableLineLength", "Readable lines", "minimal-readable", true],
  ["readableLineLength", "Full lines", "minimal-readable-off", true, true],
];

export const timings: Range[] = [
  ["speed", "Duration", "--setup-duration", "s", 0.18, 0.05, 0.6, 0.01],
  ["progressBarAnimationSpeed", "Progress cycle", "--setup-progress", "s", 2, 0.5, 5, 0.1],
];
const standard = "cubic-bezier(0.2, 0, 0, 1)";
export const easing: Select = ["easing", "Easing", {
  [standard]: "Smooth", "ease": "Ease", "ease-out": "Ease out", "ease-in-out": "Ease in and out", "linear": "Linear",
}, standard];
export const interfaceMotion: Flag[] = [
  ["enableLayoutAnimations", "Sidebars and panels", "setup-layout", true],
  ["enableModalAnimations", "Dialogs", "setup-dialogs", true],
  ["enableCustomDropdowns", "Dropdowns and suggestions", "setup-dropdowns", true],
  ["enableNativeAnimations", "Menus and notices", "setup-popovers", true],
  ["enableTooltipAnimations", "Tooltips", "setup-tooltips", true],
  ["enableButtonAnimations", "Buttons", "setup-buttons", true],
  ["enableTabAnimations", "Tabs", "setup-tabs", true],
  ["enableVerticalTabAnimations", "Settings tabs", "setup-vertical-tabs", true],
  ["enableFoldHover", "Fold indicators", "setup-folds", true],
  ["enableCardHover", "Cards", "setup-cards", true],
  ["enableStatusBarHover", "Status bar", "setup-status", false],
  ["enableRibbonAnimations", "Ribbon icons", "setup-ribbon", false],
  ["autoHideScrollbars", "Fade scrollbars", "setup-scrollbars", false],
];
export const noteMotion: Flag[] = [
  ["animateNoteOpen", "Opening notes", "setup-notes", false],
  ["enableHeaderAnimations", "Headings", "setup-headings", false],
  ["enableFormattingAnimations", "Formatting", "setup-formatting", false],
  ["enableCheckboxAnimations", "Checkboxes", "setup-checks", true],
  ["enableLinkAnimations", "Links", "setup-links", true],
  ["enableTagAnimations", "Tags", "setup-tags", true],
  ["enableImageAnimations", "Images", "setup-images", true],
  ["enableBlockquoteAnimations", "Quotes", "setup-quotes", true],
  ["enableAnimatedCallouts", "Callouts", "setup-callouts", true],
];

export function flag(data: Values, [key, , , fallback]: Flag): boolean {
  const value = data[key];
  return typeof value === "boolean" ? value : fallback;
}

export function numeric(data: Values, [key, , , , fallback, min, max]: Range): number {
  const value = data[key];
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function choice(data: Values, [key, , choices, fallback]: Select): string {
  const value = data[key];
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(choices, value) ? value : fallback;
}

// Only known class names and values from these controls may reach the document.
export function appearance(minimal: Values, animations: Values) {
  const classes = new Set<string>();
  const styles: Record<string, string> = {};
  function flags(data: Values, options: Flag[]) {
    for (const option of options) {
      if (flag(data, option) !== !!option[4]) classes.add(option[2]);
    }
  }
  function variables(data: Values, options: Range[]) {
    for (const option of options) styles[option[2]] = numeric(data, option) + option[3];
  }
  if (minimal.enabled !== false) {
    classes.add("minimal-theme");
    for (const option of [...colors, ...widths]) classes.add(choice(minimal, option));
    flags(minimal, [...accents, ...workspaceControls, ...media, ...editor]);
    variables(minimal, typography);
  }
  if (animations.enabled !== false) {
    classes.add("setup-motion");
    flags(animations, [...interfaceMotion, ...noteMotion]);
    variables(animations, timings);
    styles["--setup-easing"] = choice(animations, easing);
  }
  return { classes, styles };
}
