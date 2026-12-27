import { App, Keymap, Modal, moment, normalizePath, Notice, Platform, setIcon, Setting, TFile } from "obsidian";
import { calendarDays, isoWeek, pageDate } from "./dates";
import type { NavigationOptions } from "./index";

interface DailyOptions {
  folder?: string;
  format?: string;
  template?: string;
}

function dailySettings(app: App) {
  // Obsidian doesn't expose core plugin settings in the public API.
  const plugins = (app as App & {
    internalPlugins?: { getPluginById?(id: string): { instance?: { options?: DailyOptions } } | undefined };
  }).internalPlugins;
  const settings = plugins?.getPluginById?.("daily-notes")?.instance?.options;
  return {
    folder: (settings?.folder ?? "daily").replace(/^\/+|\/+$/g, ""),
    format: settings?.format?.trim() || "YYYY-MM-DD",
    template: settings?.template?.trim() || ""
  };
}

type DailySettings = ReturnType<typeof dailySettings>;

function dailyPath(date: Date, settings: DailySettings) {
  const name = moment(date).format(settings.format);
  return normalizePath([settings.folder, name + ".md"].filter(Boolean).join("/"));
}

function activeDate(path: string, settings: DailySettings) {
  const prefix = settings.folder ? settings.folder + "/" : "";
  if (!path.startsWith(prefix) || !path.endsWith(".md")) return null;
  const date = moment(path.slice(prefix.length, -3), settings.format, true);
  return date.isValid() && dailyPath(date.toDate(), settings) === path ? date.toDate() : null;
}

async function createNote(app: App, date: Date, path: string, settings: DailySettings) {
  const existing = app.vault.getFileByPath(path);
  if (existing) return existing;
  let contents = "";
  if (settings.template) {
    const template = app.metadataCache.getFirstLinkpathDest(settings.template, "");
    if (!template || template.extension !== "md") throw new Error("Daily note template not found.");
    const source = await app.vault.read(template);
    const now = moment();
    contents = source.replace(/{{(date|time|title)(?::([^}]+))?}}/gi, (_, key: string, format?: string) => {
      switch (key.toLowerCase()) {
        case "title": return path.slice(path.lastIndexOf("/") + 1, -3);
        case "time": return now.format(format || "HH:mm");
        default: return moment(date).format(format || "YYYY-MM-DD");
      }
    });
  }
  const folder = path.substring(0, path.lastIndexOf("/"));
  if (folder && !app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
  return app.vault.create(path, contents);
}

class CreateDayModal extends Modal {
  constructor(app: App, private path: string, private create: () => Promise<void>) {
    super(app);
  }

  onOpen() {
    this.setTitle("Create daily note?");
    this.contentEl.createEl("p", { text: this.path });
    new Setting(this.contentEl)
      .addButton(button => button.setButtonText("Cancel").onClick(() => this.close()))
      .addButton(button => button.setButtonText("Create").setCta().onClick(async () => {
        button.setDisabled(true);
        try {
          await this.create();
          this.close();
        } catch (error) {
          new Notice("Could not create daily note. " + String(error));
          button.setDisabled(false);
        }
      }));
  }
}

function button(parent: HTMLElement, label: string, text: string, click: (event: MouseEvent) => void) {
  const el = parent.createEl("button", { text, attr: { type: "button", "aria-label": label } });
  el.addEventListener("click", click);
  return el;
}

export class SidebarCalendar {
  private root?: HTMLElement;
  private expanded = false;
  private anchor = new Date();
  private activePath = "";
  private today = new Date();

  constructor(private app: App, private actions: NavigationOptions) {}

  mount(parent: HTMLElement) {
    this.root = parent.createDiv({ cls: "setup-calendar", attr: { role: "region", "aria-label": "Daily notes" } });
    this.updateActive(true);
  }

  updateActive(force = false) {
    const path = this.app.workspace.getActiveFile()?.path || "";
    if (!force && path === this.activePath) return;
    if (path !== this.activePath) this.anchor = activeDate(path, dailySettings(this.app)) ?? this.anchor;
    this.activePath = path;
    this.render();
  }

  checkDay() {
    if (moment(this.today).isSame(moment(), "day")) return;
    if (moment(this.anchor).isSame(this.today, "day")) this.anchor = new Date();
    this.render();
  }

  private render(focus?: string) {
    const root = this.root;
    if (!root) return;
    root.empty();
    this.today = new Date();
    const settings = dailySettings(this.app);
    const header = root.createDiv({ cls: "setup-calendar-heading" });
    const month = moment(this.anchor).format("MMMM YYYY");
    const toggle = button(header, month + (this.expanded ? ", show two weeks" : ", show full month"), month, () => {
      this.expanded = !this.expanded;
      this.render("month");
    });
    toggle.dataset.control = "month";
    toggle.setAttribute("aria-expanded", String(this.expanded));
    toggle.setAttribute("aria-live", "polite");
    const quarter = "Q" + moment(this.anchor).quarter();
    button(header, "Open goals for " + quarter + " " + this.anchor.getFullYear(), "(" + quarter + ")", () => {
      if (Platform.isMobile) this.app.workspace.leftSplit.collapse();
      this.actions.openQuarter(new Date(this.anchor));
    }).addClass("setup-calendar-quarter");

    const arrows = header.createDiv({ cls: "setup-calendar-paging" });
    const arrow = (direction: -1 | 1) => {
      const key = direction === -1 ? "previous" : "next";
      const label = (direction === -1 ? "Previous" : "Next") + (this.expanded ? " month" : " two weeks");
      const control = button(arrows, label, "", () => {
        this.anchor = pageDate(this.anchor, direction, this.expanded);
        this.render(key);
      });
      setIcon(control, direction === -1 ? "chevron-left" : "chevron-right");
      control.dataset.control = key;
    };
    arrow(-1);
    button(arrows, "Go to today", "Today", () => {
      this.anchor = new Date();
      this.render("today");
    }).dataset.control = "today";
    arrow(1);

    const grid = root.createDiv({ cls: "setup-calendar-grid" });
    const days = calendarDays(this.anchor, this.expanded);
    grid.createSpan({ attr: { "aria-hidden": "true" } });
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: "narrow" });
    for (const date of days.slice(0, 7)) {
      grid.createSpan({ text: weekday.format(date), attr: { "aria-hidden": "true" } });
    }
    const paths = days.map(date => dailyPath(date, settings));
    const selected = paths.indexOf(this.activePath);
    const today = days.findIndex(date => moment(date).isSame(this.today, "day"));
    const focusIndex = focus ? days.findIndex(day => moment(day).format("YYYY-MM-DD") === focus) : -1;
    const tabStop = [focusIndex, selected, today, 0].find(index => index >= 0);
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    days.forEach((date, index) => {
      if (index % 7 === 0) {
        const week = String(isoWeek(date));
        grid.createSpan({ cls: "setup-calendar-week", text: week, attr: { "aria-label": "Week " + week } });
      }
      const path = paths[index];
      const exists = !!this.app.vault.getFileByPath(path);
      const label = moment(date).format("dddd, LL") + (exists ? ", open daily note" : ", create daily note");
      const day = button(grid, label, String(date.getDate()), event => {
        void this.choose(date, path, settings, event);
      });
      day.dataset.control = moment(date).format("YYYY-MM-DD");
      day.tabIndex = tabStop === index ? 0 : -1;
      day.toggleClass("has-note", exists);
      day.toggleClass("is-other-month", date.getMonth() !== this.anchor.getMonth());
      day.toggleClass("is-weekend", index % 7 >= 5);
      if (index === today) day.setAttribute("aria-current", "date");
      if (index === selected) {
        day.addClass("is-active");
        day.setAttribute("aria-label", label + ", active");
      }
      day.addEventListener("keydown", event => {
        const offset = step[event.key];
        if (!offset) return;
        event.preventDefault();
        const next = grid.querySelectorAll("button")[index + offset];
        if (next) {
          day.tabIndex = -1;
          next.tabIndex = 0;
          next.focus();
        } else {
          this.anchor = moment(date).add(offset, "days").toDate();
          this.render(moment(this.anchor).format("YYYY-MM-DD"));
        }
      });
    });
    if (focus) root.querySelector<HTMLElement>('[data-control="' + focus + '"]')?.focus();
  }

  private async choose(date: Date, path: string, settings: DailySettings, event: MouseEvent) {
    const target = Keymap.isModEvent(event);
    const open = async (file: TFile) => {
      if (Platform.isMobile) this.app.workspace.leftSplit.collapse();
      await this.app.workspace.getLeaf(target).openFile(file);
    };
    const file = this.app.vault.getFileByPath(path);
    if (!file) {
      new CreateDayModal(this.app, path, async () => open(await createNote(this.app, date, path, settings))).open();
      return;
    }
    try {
      await open(file);
    } catch (error) {
      new Notice("Could not open daily note. " + String(error));
    }
  }
}
