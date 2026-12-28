import { applyPreferenceChanges } from "./preferenceChanges";
import { offerUndo } from "./ui/undo";
import { taskMarkers } from "./storage/taskMarkers";
import { installMobileCapture } from "./views/mobileCapture";
import { openMobileTaskSheet } from "./views/MobileTaskSheet";
import { installNavigation } from "./navigation";
import { installAppearance } from "./appearance";
import { standaloneEnabled } from "./startup/pluginOwnership";
import { installSync } from "./sync";
import { installSite } from "./site";
import { setupTheme } from "./theme";
import { APP_ICON, APP_ICON_SVG } from "./ui/appIcon";
import { isValidRepository } from "./githubIssues";
import { QuarterGoals } from "./views/QuarterGoals";
import { addIcon, Notice, Platform, Plugin, removeIcon, setIcon, TAbstractFile, TFile, WorkspaceLeaf } from "obsidian";
import type { MarkdownPostProcessorContext } from "obsidian";
import { dailyNoteDateFromPath, normalizeDailyNoteDateFormat } from "./dailyNotes";
import { BelkiSettingTab } from "./BelkiSettingTab";
import {
  BelkiSettings,
  DEFAULT_SETTINGS,
  normalizeDefaultProject,
  normalizeDataFolderPath,
  normalizeFontOption,
  normalizeLabelColorMap,
  normalizeLabelRegistry,
  normalizeCalendarSettings,
  normalizeOverdueRange,
  normalizeSortMode,
  normalizeProjectRegistry
} from "./settings";
import { dedupeLabels, normalizeLabelName } from "./labels";
import { TaskStore } from "./taskStore";
import { TaskBoardView, VIEW_TYPE_BELKI } from "./views/TaskBoardView";
import { cleanProjectName, normalizeTaskProject, uniqueRealProjects } from "./projects";
import { QuickAddModal } from "./views/QuickAddModal";
import { DailyNoteCompletedBlock } from "./views/DailyNoteCompletedBlock";
import { CalendarService } from "./calendar/CalendarService";
import { IcalCalendarProvider } from "./calendar/IcalCalendarProvider";
import { InitializationGate } from "./startup/initializationGate";
import {
  QUICK_ADD_TASK_HOTKEYS,
  QUICK_ADD_TASK_COMMAND_ID,
  QUICK_ADD_TASK_COMMAND_NAME,
  resolveQuickAddCommandTarget
} from "./quickAddCommand";

const BELKI_COMPLETED_CODE_BLOCK = "```belki-completed\n```";
const BELKI_COMPLETED_CODE_BLOCK_RE = /```belki-completed\b[\s\S]*?```/i;

export default class BelkiPlugin extends Plugin {
  settings: BelkiSettings;
  readonly moduleSettings = new Map<string, (container: HTMLElement) => void>();
  private modules: ModuleData = {};
  private lastLoaded: BelkiPluginData;
  private appearance?: ReturnType<typeof installAppearance>;
  private navigation?: Awaited<ReturnType<typeof installNavigation>>;
  private saving = Promise.resolve();
  store: TaskStore;
  calendarService: CalendarService;
  private calendarRead = 0;
  private reloadDebounceTimer: number | null = null;
  private storeInitializationGate = new InitializationGate();
  private storeInitializationError: string | null = null;
  private globalSheet?: ReturnType<typeof openMobileTaskSheet>;
  private layoutReady = false;
  private storeInitialized = false;
  private unloaded = false;

  async onload(): Promise<void> {
    addIcon(APP_ICON, APP_ICON_SVG);
    this.register(() => removeIcon(APP_ICON));
    await this.loadSettings();

    await installSync(this, this.modules.sync?.enabled === true);

    this.store = new TaskStore(this.app, this.settings, offerUndo);
    this.registerEditorExtension(taskMarkers(path => this.store.isTaskStorageFile(path)));
    this.calendarService = new CalendarService({
      settings: this.settings,
      provider: new IcalCalendarProvider(),
      saveSettings: () => this.saveSettings(),
      onChanged: () => {}
    });

    this.registerView(
      VIEW_TYPE_BELKI,
      (leaf: WorkspaceLeaf) =>
        new TaskBoardView(
          leaf,
          this.store,
          this.settings,
          () => this.saveSettings(),
          this.calendarService,
          {
            getError: () => this.storeInitializationError,
            retry: () => {
              void this.initializeStore().catch(() => {});
            }
          }
        )
    );

    if (this.settings.plannerShortcut) {
      this.registerExtensions(["planner"], VIEW_TYPE_BELKI);
    }
    this.addCommand({
      id: "quarterly-goals",
      name: "Quarterly goals",
      callback: () => new QuarterGoals(this.app).open()
    });

    this.addRibbonIcon(APP_ICON, "Open Tasks & Goals", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open",
      name: "Open Tasks & Goals",
      callback: () => {
        void this.activateView();
      }
    });

    this.addCommand({
      id: QUICK_ADD_TASK_COMMAND_ID,
      name: QUICK_ADD_TASK_COMMAND_NAME,
      hotkeys: QUICK_ADD_TASK_HOTKEYS,
      callback: () => {
        this.handleQuickAddTaskCommand();
      }
    });

    this.addCommand({
      id: "show-active-daily-note-completed-tasks",
      name: "Show Completed Tasks for Active Daily Note",
      callback: () => {
        void this.openActiveDailyNoteCompletedTasks();
      }
    });

    this.addCommand({
      id: "insert-active-daily-note-completed-block",
      name: "Insert Completed Tasks Block in Active Daily Note",
      callback: () => {
        void this.insertActiveDailyNoteCompletedBlock();
      }
    });

    this.addCommand({
      id: "normalize-labels",
      name: "Normalize Labels",
      callback: async () => {
        await this.store.normalizeLabels();
        this.settings.labelColors = normalizeLabelColorMap(this.settings.labelColors);
        this.settings.labelRegistry = normalizeLabelRegistry([
          ...this.settings.labelRegistry,
          ...Object.keys(this.settings.labelColors)
        ]);
        await this.saveSettings();
        new Notice("Labels normalized.");
      }
    });

    this.addCommand({
      id: "migrate-old-task-file",
      name: "Migrate old task file",
      callback: async () => {
        const migratedCount = await this.store.migrateOldTaskFile();
        if (migratedCount === 0) {
          new Notice("No old tasks to migrate.");
          return;
        }

        new Notice(`Migrated ${migratedCount} task${migratedCount === 1 ? "" : "s"}.`);
      }
    });

    const tab = new BelkiSettingTab(this.app, this);
    this.addSettingTab(tab);
    this.appearance = installAppearance(this, {
      minimal: this.modules.minimal,
      animations: this.modules.animations,
      save: (kind, data) => this.saveModule(kind, data),
      settings: (kind, render) => this.moduleSettings.set(kind === "minimal" ? "Theme" : "Motion", render),
      theme: setupTheme(this)
    });
    if (!standaloneEnabled(this.app, "sectioned-sidebar")) {
      this.navigation = await installNavigation(this, {
        load: async () => this.modules.navigation,
        save: data => this.saveModule("navigation", data),
        settings: render => this.moduleSettings.set("Navigation", render),
        showSettings: () => tab.selectNavigation(),
        openQuarter: date => new QuarterGoals(this.app, date).open(),
        openPlanner: () => { void this.activateView(); }
      });
    }
    if (!standaloneEnabled(this.app, "rgo-site")) {
      installSite(this, {
        load: () => this.modules.site ?? {},
        save: data => this.saveModule("site", data)
      });
    }

    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        void this.refreshIfTaskFile(file);
      })
    );

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        void this.refreshIfTaskFile(file);
      })
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (file.path === this.calendarPath || oldPath === this.calendarPath) void this.loadVaultCalendar();
        if (
          this.store.isTaskStorageFile(oldPath) ||
          this.store.isTaskStorageFile(file.path)
        ) {
          this.scheduleReload();
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (file.path === this.calendarPath) void this.loadVaultCalendar();
        if (this.store.isTaskStorageFile(file.path)) {
          this.scheduleReload();
        }
      })
    );

    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        void this.handleDailyNoteFileOpen(file);
      })
    );

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.calendarService.requestStaleRefresh();
      })
    );

    this.registerDomEvent(window, "focus", () => {
      this.calendarService.requestStaleRefresh();
    });

    this.registerDomEvent(activeDocument, "visibilitychange", () => {
      if (activeDocument.visibilityState === "visible") {
        this.calendarService.requestStaleRefresh();
      }
    });

    this.registerMarkdownCodeBlockProcessor("belki-completed", (source, el, ctx) => {
      this.renderCompletedTasksCodeBlock(source, el, ctx);
    });

    this.register(() => {
      this.unloaded = true;
    });

    this.registerEvent(this.app.workspace.on("layout-change", () => this.updateNewTabs()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.updateNewTabs()));
    this.app.workspace.onLayoutReady(() => {
      if (this.unloaded) {
        return;
      }

      this.layoutReady = true;
      if (Platform.isMobile) {
        installMobileCapture(this, () => this.handleQuickAddTaskCommand(), () => this.settings.hideMobileRightSidebar);
        this.register(() => this.globalSheet?.close());
      }
      this.updateNewTabs();
      void this.initializeStore().catch(() => {});
    });
  }

  private updateNewTabs(): void {
    if (!this.layoutReady || this.unloaded) return;
    for (const leaf of this.app.workspace.getLeavesOfType("empty")) {
      const list = leaf.view.containerEl.querySelector<HTMLElement>(".empty-state-action-list");
      if (!list || list.querySelector(".belki-open-planner")) continue;
      const label = "Open Tasks & Goals";
      const button = list.createDiv({
        cls: "text-icon-button tappable mod-pill empty-state-action belki-open-planner",
        attr: { role: "button", tabindex: "0", "aria-label": label }
      });
      setIcon(button.createSpan({ cls: "text-button-icon" }), APP_ICON);
      button.createSpan({ cls: "text-button-label", text: label });
      button.onclick = () => void this.activateView(leaf);
      button.onkeydown = event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        button.click();
      };
    }
  }

  onunload(): void {
    for (const leaf of this.app.workspace.getLeavesOfType("empty")) {
      leaf.view.containerEl.querySelector(".belki-open-planner")?.remove();
    }
    this.unloaded = true;
    if (this.reloadDebounceTimer !== null) {
      window.clearTimeout(this.reloadDebounceTimer);
    }
    this.calendarService?.dispose();
  }

  async loadSettings(): Promise<void> {
    const data = toPluginData(await this.loadData());
    this.modules = data.modules;
    this.settings = this.taskSettings(data.settings);
    this.lastLoaded = structuredClone({ settings: this.settings, modules: this.modules });
    // The legacy storage path is migrated only after the task store loads.
    if (data.settings.dataFolderPath === "_belki_files") {
      this.lastLoaded.settings.dataFolderPath = data.settings.dataFolderPath;
    }
  }

  private taskSettings(saved: Partial<BelkiSettings>): BelkiSettings {
    const project = typeof saved.github?.project === "string" ? normalizeTaskProject(saved.github.project) : undefined;
    const github = project && saved.github && isValidRepository(saved.github.repo)
      ? { project, repo: saved.github.repo } : undefined;
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      github,
      dataFolderPath: normalizeDataFolderPath(saved?.dataFolderPath),
      defaultProject: normalizeDefaultProject(saved?.defaultProject),
      icons: {
        ...DEFAULT_SETTINGS.icons,
        ...saved?.icons
      },
      projectColors: {
        ...DEFAULT_SETTINGS.projectColors,
        ...saved?.projectColors
      },
      labelColors: normalizeLabelColorMap({
        ...DEFAULT_SETTINGS.labelColors,
        ...saved?.labelColors
      }),
      labelRegistry: normalizeLabelRegistry([
        ...DEFAULT_SETTINGS.labelRegistry,
        ...(saved?.labelRegistry || []),
        ...Object.keys(saved?.labelColors || {})
      ]),
      projectRegistry: normalizeProjectRegistry([
        ...(saved?.projectRegistry || []),
        ...(github ? [github.project] : []),
        ...Object.keys(saved?.projectColors || {})
      ]),
      sortMode: normalizeSortMode(saved?.sortMode),
      defaultOverdueRange: normalizeOverdueRange(saved?.defaultOverdueRange),
      uiFont: normalizeFontOption(saved?.uiFont),
      taskTitleFont: normalizeFontOption(saved?.taskTitleFont),
      taskDescriptionFont: normalizeFontOption(saved?.taskDescriptionFont),
      labelFont: normalizeFontOption(saved?.labelFont),
      sidebarCollapsed: saved?.sidebarCollapsed ?? DEFAULT_SETTINGS.sidebarCollapsed,
      dailyNotesIntegrationEnabled:
        saved?.dailyNotesIntegrationEnabled ?? DEFAULT_SETTINGS.dailyNotesIntegrationEnabled,
      dailyNotesAutoInsertCompletedBlock:
        saved?.dailyNotesAutoInsertCompletedBlock ??
        DEFAULT_SETTINGS.dailyNotesAutoInsertCompletedBlock,
      dailyNoteDateFormat: normalizeDailyNoteDateFormat(saved?.dailyNoteDateFormat),
      ...normalizeCalendarSettings(saved)
    };
  }

  async saveSettings(): Promise<void> {
    await this.savePluginData();
  }

  async reloadTasks(): Promise<void> {
    try {
      if (!this.layoutReady) {
        return;
      }
      if (!this.storeInitialized) {
        await this.initializeStore();
        return;
      }

      await this.store.reloadFromDisk();
    } catch (error) {
      new Notice("Could not reload task data.");
      console.error(error);
    }
  }

  refreshBelkiViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_BELKI)) {
      const view = leaf.view;
      if (view instanceof TaskBoardView) {
        view.refresh();
      }
    }
  }

  getProjectNames(): string[] {
    return uniqueRealProjects([
      cleanProjectName(this.settings.defaultProject),
      ...this.store.getProjects().map(cleanProjectName),
      ...Object.keys(this.settings.projectColors).map(cleanProjectName),
      ...this.settings.projectRegistry.map(cleanProjectName)
    ]);
  }

  getLabelNames(): string[] {
    const taskLabels: string[] = [];
    for (const task of this.store.getTasks()) {
      taskLabels.push(...task.labels);
    }

    return dedupeLabels([
      ...this.settings.labelRegistry,
      ...Object.keys(this.settings.labelColors),
      ...taskLabels
    ]).sort((a, b) => a.localeCompare(b));
  }

  getLabelTaskCount(label: string): number {
    const normalized = normalizeLabelName(label);
    if (!normalized) {
      return 0;
    }

    return this.store
      .getTasks()
      .filter((task) => task.labels.some((candidate) => normalizeLabelName(candidate) === normalized))
      .length;
  }

  async renameLabel(oldLabel: string, newLabel: string): Promise<void> {
    const oldNormalized = normalizeLabelName(oldLabel);
    const newNormalized = normalizeLabelName(newLabel);
    if (!oldNormalized || !newNormalized || oldNormalized === newNormalized) {
      return;
    }

    await this.store.renameLabel(oldNormalized, newNormalized);

    const preservedColor = this.settings.labelColors[oldNormalized];
    if (preservedColor) {
      this.settings.labelColors[newNormalized] = preservedColor;
    }
    delete this.settings.labelColors[oldNormalized];
    this.settings.labelRegistry = dedupeLabels([
      ...this.settings.labelRegistry.filter(
        (label) => normalizeLabelName(label) !== oldNormalized
      ),
      newNormalized
    ]);
    await this.saveSettings();
    this.refreshBelkiViews();
  }

  async deleteLabel(label: string): Promise<void> {
    const normalized = normalizeLabelName(label);
    if (!normalized) {
      return;
    }

    await this.store.deleteLabel(normalized);
    delete this.settings.labelColors[normalized];
    this.settings.labelRegistry = this.settings.labelRegistry.filter(
      (candidate) => normalizeLabelName(candidate) !== normalized
    );
    await this.saveSettings();
    this.refreshBelkiViews();
  }

  private async activateView(source?: WorkspaceLeaf): Promise<void> {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_BELKI);
    if (leaves.length > 0) {
      const view = leaves[0].view;
      if (view instanceof TaskBoardView) {
        view.openUpcoming();
      }
      this.app.workspace.setActiveLeaf(leaves[0], { focus: true });
      if (source?.view.getViewType() === "empty") source.detach();
      return;
    }

    const leaf = source?.view.getViewType() === "empty" ? source : this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: VIEW_TYPE_BELKI, active: true });
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
  }

  private async activateDailyNoteView(date: string, sourcePath: string): Promise<void> {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_BELKI);
    if (leaves.length > 0) {
      const view = leaves[0].view;
      if (view instanceof TaskBoardView) {
        view.openDailyNote(date, sourcePath);
      }
      this.app.workspace.setActiveLeaf(leaves[0], { focus: true });
      return;
    }

    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: VIEW_TYPE_BELKI, active: true });
    const view = leaf.view;
    if (view instanceof TaskBoardView) {
      view.openDailyNote(date, sourcePath);
    }
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
  }

  private async openActiveDailyNoteCompletedTasks(): Promise<void> {
    if (!this.settings.dailyNotesIntegrationEnabled) {
      new Notice("Enable Daily Notes in Tasks & Goals settings.");
      return;
    }

    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice("Open a daily note first.");
      return;
    }

    const date = this.dateFromDailyNoteFile(file);
    if (!date) {
      new Notice("Could not detect a date from the active note.");
      return;
    }

    await this.activateDailyNoteView(date, file.path);
  }

  private handleQuickAddTaskCommand(): void {
    const activeLeaf = Platform.isMobile ? this.app.workspace.activeLeaf : this.app.workspace.getMostRecentLeaf();
    const target = resolveQuickAddCommandTarget({
      activeView: activeLeaf?.view,
      isMobile: Platform.isMobile,
      isTaskBoardView: (view) => view instanceof TaskBoardView
    });

    if (target === "contextual-composer" && activeLeaf?.view instanceof TaskBoardView) {
      activeLeaf.view.openContextualTaskComposer();
      return;
    }

    if (target === "mobile-sheet") {
      if (this.globalSheet) return this.globalSheet.focus();
      this.globalSheet = openMobileTaskSheet(this.app, {
        defaultDue: this.store.dateForNote(this.app.workspace.getActiveFile()?.path ?? ""),
        projects: this.getProjectNames().filter(p => !this.settings.archivedProjects.includes(p)),
        labels: this.getLabelNames(),
        labelColors: this.settings.labelColors,
        projectColors: this.settings.projectColors,
        projectIcons: this.settings.projectIcons,
        onEnsureLabel: label => {
          if (this.settings.labelRegistry.includes(label)) return;
          this.settings.labelRegistry = dedupeLabels([...this.settings.labelRegistry, label]);
          void this.saveSettings();
        },
        onSubmit: async input => {
          if (!this.storeInitialized) await this.initializeStore();
          await this.store.createTask(input);
        },
        onClose: () => { this.globalSheet = undefined; }
      });
      return;
    }
    this.openQuickAddModal();
  }

  private openQuickAddModal(): void {
    const projects = this.getProjectNames().filter(name => !this.settings.archivedProjects.includes(name));
    new QuickAddModal(this.app, this.getLabelNames(), projects, this.settings, async input => {
      await this.store.createTask(input);
    }, this.store.dateForNote(this.app.workspace.getActiveFile()?.path ?? "")).open();
  }

  private async insertActiveDailyNoteCompletedBlock(): Promise<void> {
    if (!this.settings.dailyNotesIntegrationEnabled) {
      new Notice("Enable Daily Notes in Tasks & Goals settings.");
      return;
    }

    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice("Open a daily note first.");
      return;
    }

    if (!this.dateFromDailyNoteFile(file)) {
      new Notice("Could not detect a date from the active note.");
      return;
    }

    const result = await this.ensureDailyNoteCompletedBlock(file);
    if (result === "inserted") {
      new Notice("Completed tasks block added.");
    } else if (result === "exists") {
      new Notice("This note already has a completed tasks block.");
    }
  }

  private async handleDailyNoteFileOpen(file: TFile | null): Promise<void> {
    this.refreshDailyNoteViews(file);

    if (!this.settings.dailyNotesAutoInsertCompletedBlock || !file) {
      return;
    }

    const date = this.dateFromDailyNoteFile(file);
    if (!date) {
      return;
    }

    await this.ensureDailyNoteCompletedBlock(file);
  }

  private refreshDailyNoteViews(file: TFile | null): void {
    if (!this.settings.dailyNotesIntegrationEnabled || !file) {
      return;
    }

    const date = this.dateFromDailyNoteFile(file);
    if (!date) {
      return;
    }

    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_BELKI)) {
      const view = leaf.view;
      if (view instanceof TaskBoardView) {
        view.openDailyNote(date, file.path);
      }
    }
  }

  private async ensureDailyNoteCompletedBlock(file: TFile): Promise<"inserted" | "exists" | "skipped"> {
    if (!this.settings.dailyNotesIntegrationEnabled || !file.path.toLowerCase().endsWith(".md")) {
      return "skipped";
    }

    const content = await this.app.vault.read(file);
    if (BELKI_COMPLETED_CODE_BLOCK_RE.test(content)) {
      return "exists";
    }

    const separator = content.trim().length > 0
      ? content.endsWith("\n") ? "\n" : "\n\n"
      : "";
    await this.app.vault.modify(file, `${content}${separator}${BELKI_COMPLETED_CODE_BLOCK}\n`);
    return "inserted";
  }

  private renderCompletedTasksCodeBlock(
    source: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
  ): void {
    ctx.addChild(new DailyNoteCompletedBlock({
      app: this.app,
      containerEl: el,
      source,
      sourcePath: ctx.sourcePath,
      store: this.store,
      settings: this.settings,
      openDailyNote: (date, sourcePath) => {
        void this.activateDailyNoteView(date, sourcePath);
      }
    }));
  }

  private dateFromDailyNoteFile(file: TFile): string | null {
    return dailyNoteDateFromPath(file.path, this.settings.dailyNoteDateFormat);
  }

  private scheduleReload(): void {
    if (this.reloadDebounceTimer !== null) {
      window.clearTimeout(this.reloadDebounceTimer);
    }
    this.reloadDebounceTimer = window.setTimeout(() => {
      this.reloadDebounceTimer = null;
      void this.reloadTasks();
    }, 300);
  }

  private get calendarPath(): string {
    return this.settings.dataFolderPath + "/Calendar/events.json";
  }

  private async loadVaultCalendar(): Promise<void> {
    const version = ++this.calendarRead;
    const file = this.app.vault.getFileByPath(this.calendarPath);
    try {
      if (file && file.stat.size > 2_000_000) throw new Error("Oversized calendar");
      const contents = file ? await this.app.vault.read(file) : null;
      if (version === this.calendarRead) this.calendarService.updateSnapshot(contents);
    } catch {
      if (version === this.calendarRead) new Notice("Couldn’t load the synced calendar. Keeping the last available events.");
    }
  }

  private refreshIfTaskFile(file: TAbstractFile): void {
    if (file.path === this.calendarPath && this.storeInitialized) void this.loadVaultCalendar();
    if (!this.store.isTaskStorageFile(file.path)) return;
    if (this.store.isCurrentlyWriting(file.path)) return;
    this.scheduleReload();
  }

  private async initializeStore(): Promise<void> {
    return this.storeInitializationGate.run(async () => {
      this.storeInitializationError = null;
      this.refreshBelkiViews();

      try {
        await this.store.load();
        this.storeInitialized = true;
        if (toPluginData(await this.loadData()).settings.dataFolderPath === "_belki_files") {
          await this.saveSettings();
        }
        void this.loadVaultCalendar();
        void this.calendarService.refreshStartup();
      } catch (error) {
        this.storeInitializationError = "Could not initialize task storage.";
        new Notice("Could not initialize task storage. Open the developer console for details.");
        console.error("[belki] Failed to initialize task storage.", error, {
          dataFolderPath: this.settings.dataFolderPath,
          tasksFilePath: this.settings.tasksFilePath
        });
        this.refreshBelkiViews();
        throw error;
      }
    });
  }

  async onExternalSettingsChange(): Promise<void> {
    await this.saving;
    const data = toPluginData(await this.loadData());
    // Store, calendar and open views all retain the original settings reference.
    Object.assign(this.settings, this.taskSettings(data.settings));
    this.modules = data.modules;
    this.lastLoaded = structuredClone({ settings: this.settings, modules: this.modules });
    this.appearance?.onExternalSettingsChange({ minimal: data.modules.minimal, animations: data.modules.animations });
    await this.navigation?.onExternalSettingsChange();
    this.refreshBelkiViews();
  }

  private saveModule(key: keyof ModuleData, value: Record<string, unknown>): Promise<void> {
    this.modules[key] = value;
    return this.savePluginData(key);
  }

  private savePluginData(changed?: keyof ModuleData): Promise<void> {
    const edited = structuredClone(changed ? this.modules[changed] ?? {} : { ...this.settings });
    const write = this.saving.then(async () => {
      const base = changed ? this.lastLoaded.modules[changed] ?? {} : this.lastLoaded.settings;
      if (JSON.stringify(base) === JSON.stringify(edited)) return;
      const current = toPluginData(await this.loadData());
      const disk = changed ? current.modules[changed] ?? {} : current.settings;
      const merged = applyPreferenceChanges(base, edited, disk);
      if (JSON.stringify(merged) !== JSON.stringify(disk)) {
        if (changed) current.modules[changed] = merged;
        else current.settings = merged;
        await this.saveData(current);
      }
      // Track the local snapshot only after success, so failed writes can retry.
      if (changed) this.lastLoaded.modules[changed] = edited;
      else this.lastLoaded.settings = edited;
    });
    this.saving = write.catch(() => {});
    return write;
  }
}

function toSettingsData(value: unknown): Partial<BelkiSettings> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value;
}

type ModuleData = Partial<Record<"minimal" | "animations" | "navigation" | "site" | "sync", Record<string, unknown>>>;

interface BelkiPluginData {
  modules: ModuleData;
  settings: Partial<BelkiSettings>;
}

function toPluginData(value: unknown): BelkiPluginData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { settings: {}, modules: {} };
  }

  const record = value as Record<string, unknown>;
  const settings = toSettingsData(record.settings || value);
  return {
    settings,
    modules: (record.modules && typeof record.modules === "object" ? record.modules : {}) as ModuleData
  };
}
