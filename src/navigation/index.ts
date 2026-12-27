import type { Plugin } from "obsidian";
import { SectionedSidebar } from "./sidebar";

export interface NavigationOptions {
  load(): Promise<any>;
  save(data: any): Promise<void>;
  settings(render: (container: HTMLElement) => void): void;
  showSettings(): void;
  openQuarter(date: Date): void;
  openPlanner(): void;
}

export async function installNavigation(host: Plugin, options: NavigationOptions) {
  const sidebar = new SectionedSidebar(host, options);
  await sidebar.install();
  return sidebar;
}
