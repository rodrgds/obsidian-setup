import type { Plugin } from "obsidian";
import type { NavigationOptions } from "./index";

export class SectionedSidebar {
  constructor(host: Plugin, options: NavigationOptions);
  install(): Promise<void>;
  onExternalSettingsChange(): Promise<void>;
}
