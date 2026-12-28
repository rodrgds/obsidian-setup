import type { App, Plugin, PluginManifest } from "obsidian";

export const syncCSS: string;
export const syncManifest: PluginManifest;
export function loadEngine(): new (app: App, manifest: PluginManifest) => Plugin;
