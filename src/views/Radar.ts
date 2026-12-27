import { App, Modal, Notice, requestUrl, setIcon } from "obsidian";
import { todayIso } from "../dateUtils";
import { parseRadarFeed, radarConfig, RadarConfig, RadarFeed, radarSnoozes } from "../radar";

const CONFIG = "belki:radar";
const SNOOZES = "belki:radar-snoozes";
const REFRESH_MS = 5 * 60_000;

export class Radar {
  private config: RadarConfig | null = null;
  private button?: HTMLButtonElement;
  private modal?: Modal;
  private timer?: number;
  private feed?: RadarFeed;
  private error = "";
  private loading = false;
  private nextCheck = 0;
  private observer = new IntersectionObserver(([entry]) => {
    if (entry.target !== this.button) return;
    window.clearInterval(this.timer);
    if (entry.isIntersecting) {
      this.timer = window.setInterval(this.check, REFRESH_MS);
      this.check();
    } else {
      this.timer = undefined;
    }
  });

  constructor(private app: App, private onChange: () => void = () => {}) {}

  destroy(): void {
    this.observer.disconnect();
    window.clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.check);
    this.modal?.close();
    this.config = null;
  }

  render(container: HTMLElement): void {
    this.observer.disconnect();
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.button?.remove();
    const config = radarConfig(this.app.loadLocalStorage?.(CONFIG));
    if (config?.url !== this.config?.url || config?.token !== this.config?.token) {
      this.config = config;
      this.nextCheck = 0;
      this.loading = false;
      this.feed = undefined;
      this.error = "";
      this.modal?.close();
    }
    document.removeEventListener("visibilitychange", this.check);
    if (!config) return;

    this.button = container.createEl("button", { cls: "belki-radar", attr: { type: "button" } });
    this.button.onclick = () => {
      const modal = this.modal = new Modal(this.app);
      modal.modalEl.addClass("setup-task-dialog");
      modal.setTitle("Radar");
      modal.contentEl.addClass("belki-radar-content");
      modal.onClose = () => { this.modal = undefined; };
      this.draw();
      modal.open();
    };
    this.draw();
    document.addEventListener("visibilitychange", this.check);
    this.observer.observe(this.button);
  }

  private check = (): void => {
    if (this.timer !== undefined && !document.hidden && this.button?.isConnected && this.button.getClientRects().length) {
      if (Date.now() >= this.nextCheck) void this.refresh();
      else this.draw();
    }
  };

  private async refresh(): Promise<void> {
    const config = this.config;
    if (!config || this.loading) return;
    this.nextCheck = Date.now() + REFRESH_MS;
    this.loading = true;
    this.draw();
    const headers: Record<string, string> = { Accept: "application/json" };
    if (config.token) headers.Authorization = "Bearer " + config.token;
    try {
      const response = await requestUrl({ url: config.url, headers, throw: false });
      if (this.config !== config) return;
      if (response.status < 200 || response.status >= 300) {
        this.error = "HTTP " + response.status;
      } else {
        const feed = parseRadarFeed(response.json, Date.now());
        if (feed) this.feed = feed;
        this.error = feed ? "" : "Invalid feed";
      }
    } catch (error) {
      if (this.config === config) this.error = error instanceof SyntaxError ? "Invalid feed" : "Feed unavailable";
    } finally {
      if (this.config === config) {
        this.loading = false;
        this.draw();
      }
    }
  }

  private draw(): void {
    if (!this.button) return;
    const snoozed = radarSnoozes(this.app.loadLocalStorage(SNOOZES), todayIso());
    const items = (this.feed?.items ?? []).filter(item => !snoozed.has(item.id));
    const stale = this.feed && Date.now() - this.feed.updated > 30 * 60_000;
    const status = this.error ? "Error" : stale ? "Stale" : this.feed ? String(items.length) : "…";
    this.button.empty();
    this.button.dataset.level = items[0]?.severity === "critical" ? "critical"
      : this.error || stale ? "warning" : items[0]?.severity ?? "info";
    setIcon(this.button.createSpan(), "radar");
    this.button.setAttribute("aria-label", "Radar · " + status);
    this.button.createSpan({ cls: "belki-radar-name", text: "Radar ·" });
    this.button.createSpan({ text: status });
    const body = this.modal?.contentEl;
    if (!body) return;

    body.empty();
    const controls = body.createDiv({ cls: "belki-radar-controls" });
    const updated = this.feed ? new Date(this.feed.updated).toLocaleString() : "";
    const message = [this.error, updated && (stale ? "Stale · " : "Updated ") + updated].filter(Boolean).join(" · ");
    controls.createSpan({ text: message, attr: { role: "status" } });
    const refresh = controls.createEl("button", { text: this.loading ? "Refreshing…" : "Refresh" });
    refresh.disabled = this.loading;
    refresh.onclick = () => void this.refresh();

    if (this.feed && !items.length && !this.error && !stale) {
      body.createEl("p", { text: snoozed.size ? "Nothing else today." : "All quiet." });
    }
    for (const item of items) {
      const row = body.createDiv({ cls: "belki-radar-row" });
      row.dataset.level = item.severity;
      const main = row.createDiv();
      main.createSpan({ text: item.severity, cls: "belki-radar-level" });
      main.createEl(item.url ? "a" : "span", {
        text: item.title,
        attr: item.url ? { href: item.url, target: "_blank", rel: "noopener noreferrer" } : undefined
      });
      if (item.detail) main.createDiv({ text: item.detail, cls: "belki-radar-detail" });
      const snooze = row.createEl("button", { attr: { "aria-label": "Snooze until tomorrow" } });
      setIcon(snooze, "alarm-clock-off");
      snooze.onclick = () => {
        this.app.saveLocalStorage(SNOOZES, { day: todayIso(), ids: [...snoozed, item.id] });
        this.draw();
      };
    }
    if (snoozed.size) {
      body.createEl("button", { text: "Restore snoozed" }).onclick = () => {
        this.app.saveLocalStorage(SNOOZES, null);
        this.draw();
      };
    }
  }

  openSettings(): void {
    if (!this.app.saveLocalStorage) {
      new Notice("Radar requires Obsidian 1.8.7 or later.");
      return;
    }
    const modal = new Modal(this.app);
    modal.modalEl.addClass("setup-task-dialog");
    modal.setTitle("Radar");
    const previous = radarConfig(this.app.loadLocalStorage(CONFIG));
    const form = modal.contentEl.createEl("form", { cls: "belki-radar-settings" });
    const url = form.createEl("label", { text: "Feed URL" }).createEl("input", {
      attr: { type: "url", placeholder: "https://example.org/radar.json", autocomplete: "off" }
    });
    const token = form.createEl("label", { text: "Bearer token (optional)" }).createEl("input", {
      attr: { type: "password", autocomplete: "off" }
    });
    url.value = previous?.url ?? "";
    token.value = previous?.token ?? "";
    if (previous?.token) url.addEventListener("input", () => { token.value = ""; }, { once: true });
    form.createEl("p", {
      text: "Saved on this device only. Tokens require HTTPS or a Tailscale IP (100.64.0.0/10). " +
        "Only use HTTP over an active Tailscale connection. Clear the URL to turn Radar off."
    });
    form.createEl("button", { text: "Save", cls: "mod-cta", attr: { type: "submit" } });
    form.onsubmit = (event) => {
      event.preventDefault();
      const config = radarConfig({ url: url.value, token: token.value });
      if (url.value.trim() && !config) {
        new Notice("Check the feed URL. Tokens require HTTPS or a Tailscale IP and cannot contain spaces.");
        return;
      }
      this.app.saveLocalStorage(CONFIG, config);
      if (previous?.url !== config?.url) this.app.saveLocalStorage(SNOOZES, null);
      modal.close();
      this.onChange();
    };
    modal.open();
  }
}
