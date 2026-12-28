import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const legacy = {
  minimal: "obsidian-minimal-settings",
  animations: "enchanted-animations",
  navigation: "sectioned-sidebar"
};

export function install(vault, { takeOverSync = false } = {}) {
  const config = join(resolve(vault), ".obsidian");
  if (!existsSync(config)) throw new Error("Expected an existing vault with an .obsidian folder");
  const read = (file, fallback) => existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
  const { id } = read(join(root, "manifest.json"));
  const dir = join(config, "plugins", id);
  const registry = join(config, "community-plugins.json");
  const appearance = join(config, "appearance.json");
  const settings = join(dir, "data.json");
  const retired = new Set([...Object.values(legacy), "paper-planner", "rgo-site"]);
  if (takeOverSync) {
    const sync = read(join(config, "plugins/obsidian-livesync/data.json"), {});
    if (sync?.isConfigured !== true) throw new Error("LiveSync must already be configured on this device");
    retired.add("obsidian-livesync");
  }
  const enabled = read(registry, []).filter(name => !retired.has(name));
  if (!enabled.includes(id)) enabled.push(id);
  const theme = read(appearance, {});
  if (theme.cssTheme === "Minimal") theme.cssTheme = "";
  if (theme.enabledCssSnippets) theme.enabledCssSnippets = theme.enabledCssSnippets.filter(s => s !== "rgo");
  const old = read(settings, {});
  const data = old.settings ? old : { settings: old };
  data.modules ??= {};
  if (takeOverSync) data.modules.sync = { enabled: true };
  for (const [key, plugin] of Object.entries(legacy)) {
    const file = join(config, "plugins", plugin, "data.json");
    if (existsSync(file)) data.modules[key] ??= read(file);
  }
  // Check all inputs before changing an existing installation. Leave old plugins intact.
  const files = ["main.js", "styles.css", "manifest.json"].map(name =>
    [join(dir, name), readFileSync(join(root, name))]);
  if (takeOverSync && !files[0][1].includes("function __setupRequireLiveSync(")) {
    throw new Error("Build Setup with the bundled sync engine before switching");
  }
  const json = value => JSON.stringify(value, null, 2) + "\n";
  files.push([settings, json(data)], [appearance, json(theme)], [registry, json(enabled)]);
  mkdirSync(dir, { recursive: true });
  for (const [path, content] of files) {
    if (existsSync(path) && readFileSync(path).equals(Buffer.from(content))) continue;
    const tmp = path + ".tmp-" + process.pid;
    writeFileSync(tmp, content, { flag: "wx", mode: 0o600 });
    renameSync(tmp, path);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [, , vault, option, ...extra] = process.argv;
  if (!vault || vault.startsWith("--") || (option && option !== "--take-over-sync") || extra.length) {
    throw new Error("Usage: node scripts/install.mjs /path/to/closed/vault [--take-over-sync]");
  }
  install(vault, { takeOverSync: option === "--take-over-sync" });
}
