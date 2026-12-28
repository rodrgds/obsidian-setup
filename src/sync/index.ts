import { App, Notice, Plugin, Setting } from "obsidian";
import { standaloneEnabled } from "../startup/pluginOwnership";
import { embeddedSync, readLiveSync, syncState } from "../site/livesync";
import { loadEngine, syncCSS, syncManifest } from "./engine";

const DEVICE = "obsidian-setup:sync-enabled";
const ID = syncManifest.id;
type Host = Plugin & { moduleSettings: Map<string, (el: HTMLElement) => void> };
type Runtime = App & {
  commands: { executeCommandById(id: string): boolean };
  setting: { open(): void; openTabById(id: string): void };
};

export async function installSync(host: Host, shared: boolean) {
  const app = host.app as Runtime;
  const dir = app.vault.configDir + "/plugins/" + ID;
  const adapter = app.vault.adapter;
  const standalone = () => standaloneEnabled(app, ID);
  const advanced = () => {
    app.setting.open();
    app.setting.openTabById(ID);
  };
  let failure = false;

  async function start() {
    if (standalone() || embeddedSync.has(app)) return;
    if (!await adapter.exists(dir)) await adapter.mkdir(dir);
    if (standalone() || embeddedSync.has(app)) return;
    const Engine = loadEngine();
    const engine = new Engine(app, { ...syncManifest, dir });
    // Preserve LiveSync's private directory, command IDs, vault identity and
    // replication checkpoints. Never put its credentials in Setup's data.json.
    const style = document.head.createEl("style", { text: syncCSS });
    host.register(() => {
      style.remove();
      embeddedSync.delete(app);
    });
    embeddedSync.set(app, engine);
    host.addChild(engine);
  }

  const syncNow = () => {
    if (!app.commands.executeCommandById(ID + ":livesync-replicate")) {
      new Notice("Sync is not ready. Check Obsidian Setup → Sync.");
    }
  };

  host.moduleSettings.set("Sync", el => {
    const separate = standalone();
    const running = embeddedSync.has(app);
    const header = new Setting(el).setName("Vault sync");
    if (failure) {
      header.setDesc("Sync could not start. Check the local LiveSync configuration and restart Obsidian.");
      return;
    }
    if (!separate && !running) {
      header.setDesc("Connect this device to a LiveSync server. Use only one sync service for this vault.")
        .addButton(button => button.setButtonText("Set up sync").setCta().onClick(async () => {
          button.setDisabled(true);
          try {
            await start();
            app.saveLocalStorage(DEVICE, true);
            el.empty();
            host.moduleSettings.get("Sync")?.(el);
          } catch {
            button.setDisabled(false);
            new Notice("Could not start LiveSync. Check this device’s plugin folder.");
          }
        }));
      return;
    }
    header.addButton(button => button.setButtonText("Sync now").setCta().onClick(syncNow));
    const refresh = () => {
      const snapshot = readLiveSync(app);
      const state = snapshot && syncState(snapshot, 0, navigator.onLine);
      const labels = { offline: "Offline", error: "Connection error", syncing: "Syncing", pending: "Pending", synced: "Up to date", waiting: "Connecting" };
      header.setDesc((state ? labels[state.kind] : "Starting") + (snapshot?.queued ? " · " + snapshot.queued + " queued" : ""));
    };
    refresh();
    const timer = window.setInterval(() => {
      if (!el.isConnected) window.clearInterval(timer);
      else refresh();
    }, 2000);
    new Setting(el).setName(separate ? "Standalone LiveSync" : "Built-in LiveSync")
      .setDesc(separate ? "The standalone plugin is handling sync. Setup will leave it in control." :
        "Version " + syncManifest.version + " · Connection settings stay on this device.")
      .addButton(button => button.setButtonText("Advanced").onClick(advanced));
  });

  // The standalone plugin may still be starting. Check the enabled list as
  // well as the live instances so startup order cannot create two writers.
  if (standalone()) return;
  const enabled = app.loadLocalStorage(DEVICE);
  if (enabled === false || (!shared && enabled !== true)) return;
  try {
    if (enabled !== true) {
      const path = dir + "/data.json";
      if (!await adapter.exists(path) || JSON.parse(await adapter.read(path))?.isConfigured !== true) return;
    }
    await start();
  } catch {
    failure = true;
    new Notice("Built-in sync could not start. Your local settings were kept.");
  }
}
