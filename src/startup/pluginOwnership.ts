import type { App } from "obsidian";

// During startup a standalone plugin can be enabled before its instance exists.
// Registering the same view twice aborts Setup before Obsidian loads its CSS.
export function standaloneEnabled(app: App, id: string): boolean {
  const { plugins } = app as App & {
    plugins?: { enabledPlugins?: Set<string>; plugins?: Record<string, unknown> };
  };
  return plugins?.enabledPlugins?.has(id) === true || !!plugins?.plugins?.[id];
}
