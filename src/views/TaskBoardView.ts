import { APP_ICON } from "../ui/appIcon";
import { GitHubProject } from "./GitHubProject";
import { bindTaskTouch, type TouchDrag } from "./tasks/taskTouch";
import { taskContextMenu } from "./tasks/taskContext";
import { beginSubtaskDrag } from "./tasks/subtaskDrag";
import { orderDayTasks } from "../taskOrdering";
import { getRepeatChipLabel } from "../repeatUtils";
import { startTaskDrag } from "./tasks/taskDrag";
import { QuarterGoals, quarterPath, showProgress } from "./QuarterGoals";
import { Radar } from "./Radar";
import { App, ItemView, Menu, Modal, Notice, Platform, WorkspaceLeaf } from "obsidian";
import {
  ActivityData,
  buildActivityData,
  formatActivityDate,
  formatActivityDayHeading,
  getActivityDataSignature
} from "../activityData";
import { getLabelColor, getProjectColor } from "../colors";
import {
  compareIsoDates,
  daysBetweenIsoDates,
  isBeforeToday,
  addDaysIso,
  todayIso,
  yesterdayIso
} from "../dateUtils";
import {
  applyBelkiFontSettings,
  BelkiIconSettings,
  BelkiSettings,
  normalizeOverdueRange,
  overdueRangeLabel
} from "../settings";
import { TaskStore } from "../taskStore";
import { BelkiSortMode, BelkiTask, BoardViewMode, CreateTaskInput, OVERDUE_RANGES, Priority } from "../types";
import { AddTaskComposer } from "./AddTaskComposer";
import { renderDesktopFloatingTaskComposer } from "./composer/DesktopFloatingTaskComposer";
import {
  AddTaskComposerContext,
  AddTaskComposerContextOverride,
  getBaseAddTaskComposerContext,
  resolveAddTaskComposerContext,
  shouldUseDesktopFloatingTaskComposer
} from "./composer/composerContext";
import { dedupeLabels, displayLabel, normalizeLabelName } from "../labels";
import { TaskDetailModal } from "./TaskDetailModal";
import { DeleteLabelModal, RenameLabelModal } from "./LabelManagementModals";
import {
  getPriorityClass,
  getPriorityColor,
  getPriorityDisplayLabel,
  getPriorityLabel,
  hasVisiblePriority,
  isDefaultPriority
} from "../priority";
import {
  normalizeTaskProject,
  projectDisplayName,
  uniqueRealProjects
} from "../projects";
import { createBelkiIcon } from "../ui/components/BelkiIcon";
import { renderLinkedText, stripInlineMarkdownPreservingLinks } from "./linkedText";
import { compareTasksByMode } from "../taskSorting";
import { CreateProjectModal, DeleteProjectModal, RenameProjectModal } from "./projects/ProjectModals";
import { renderProjectActionsMenu } from "./projects/projectActions";
import { openLabelActionsMenu as openLabelActionsMenuElement } from "./labels/labelActions";
import { renderFiltersAndLabelsView } from "./filters/FiltersAndLabelsView";
import type { FilterDefinition } from "./filters/FiltersAndLabelsView";
import { DeleteTaskConfirmationModal } from "./tasks/DeleteTaskConfirmationModal";
import { DuplicateTaskModal } from "./tasks/DuplicateTaskModal";
import { getDirectSubTaskCount } from "./tasks/duplicateTaskText";
import { positionTaskActionMenu, renderTaskActionMenu, renderTaskActions } from "./tasks/taskActions";
import { renderBulkReschedulePopover } from "./tasks/BulkReschedulePopover";
import type { CalendarFetchRange } from "../calendar/calendarTypes";
import { CalendarService } from "../calendar/CalendarService";
import { collectUpcomingSectionDates } from "../calendar/calendarGrouping";
import { renderCalendarEventStrip } from "./calendar/CalendarEventStrip";
import { getVisibleOverdueTasksForBulkReschedule } from "../taskBulkActions";
import { getQuickAddTaskHotkeyHint } from "../quickAddCommand";

export const VIEW_TYPE_BELKI = "belki-task-board";

interface StorageInitializationControls {
  getError(): string | null;
  retry(): void;
}

function markdownPreviewText(text: string): string {
  return text
    .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, "$1")
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s{0,3}#{1,6}\s+/, "")
        .replace(/^\s{0,3}>\s?/, "")
        .replace(/^\s*(?:[-*+]|\d+\.)\s+/, "")
        .trim()
    )
    .filter(Boolean)
    .join(" ")
    .replace(/^(.*)$/s, (_, value: string) => stripInlineMarkdownPreservingLinks(value))
    .replace(/\s+/g, " ")
    .trim();
}

const SORT_OPTIONS: Array<{ mode: BelkiSortMode; label: string }> = [
  { mode: "smart", label: "Smart" },
  { mode: "due", label: "Due date" },
  { mode: "priority", label: "Priority" },
  { mode: "deadline", label: "Deadline" },
  { mode: "created", label: "Created date" },
  { mode: "project", label: "Project" },
  { mode: "alphabetical", label: "Alphabetical" }
];

export class TaskBoardView extends ItemView {
  private radar: Radar;
  private github?: GitHubProject;
  private progress?: HTMLButtonElement;
  private mode: BoardViewMode = "upcoming";
  private selectedProject: string | null = null;
  private unsubscribe?: () => void;
  private unsubscribeCalendar?: () => void;
  private searchQuery = "";
  private searchOpen = false;
  private composerOpen = false;
  private composerContext: AddTaskComposerContext | null = null;
  private mobileComposerOpen = false;
  private highlightedTaskId: string | null = null;
  private activeFilter: string | null = null;
  private activeLabel: string | null = null;
  private dailyNoteDate: string | null = null;
  private dailyNoteSourcePath: string | null = null;
  private activitySelectedDate: string | null = null;
  private activityCache: { signature: string; data: ActivityData } | null = null;
  private taskMenu?: Menu;
  private cancelDrag?: () => void;
  private sortPopoverOpen = false;
  private projectActionsOpen: string | null = null;
  private labelActionsOpen: string | null = null;
  private taskActionsOpenId: string | null = null;
  private expandedSubtaskPreviewIds = new Set<string>();
  private expandedCalendarEventDates = new Set<string>();
  private suppressNextStoreRender = false;
  private projectMenuEl: HTMLElement | null = null;
  private labelMenuEl: HTMLElement | null = null;
  private taskActionMenuEl: HTMLElement | null = null;
  private projectMenuCleanup: (() => void) | null = null;
  private taskActionMenuCleanup: (() => void) | null = null;
  private sidebarScrollLeft = 0;
  private pendingScrollSnapshot: { top: number; left: number } | null = null;
  private mobileComposerReturnScroll: { top: number; left: number } | null = null;
  private composerCleanup: (() => void) | null = null;
  private bulkRescheduleCleanup: (() => void) | null = null;
  private renderScheduled = false;
  private calendarRangeRequestKey: string | null = null;
  private handleRootClick = (event: MouseEvent): void => {
    const target = event.target;
    if (
      this.taskActionsOpenId &&
      target instanceof HTMLElement &&
      target.closest(".belki-task-actions, .belki-task-action-menu, .belki-task-date")
    ) {
      return;
    }

    if (this.taskActionsOpenId) {
      this.removeTaskActionMenu();
    }

    if (
      this.labelActionsOpen &&
      target instanceof HTMLElement &&
      target.closest(".belki-label-actions-button, .belki-label-menu")
    ) {
      return;
    }

    if (this.labelActionsOpen) {
      this.closeLabelActionsMenu();
    }
  };
  private handleRootKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") {
      return;
    }

    if (this.taskActionsOpenId !== null) {
      this.stopEscape(event);
      this.removeTaskActionMenu();
      return;
    }

    if (this.projectActionsOpen !== null) {
      this.stopEscape(event);
      this.closeProjectActionsMenu();
      this.render();
      return;
    }

    if (this.labelActionsOpen !== null) {
      this.stopEscape(event);
      this.closeLabelActionsMenu();
      return;
    }

    const openProjectInput = this.containerEl.querySelector<HTMLElement>(
      ".belki-custom-project-wrap:not(.is-hidden)"
    );
    if (openProjectInput) {
      this.stopEscape(event);
      openProjectInput.addClass("is-hidden");
      return;
    }

    const openPopover = this.containerEl.querySelector<HTMLElement>(
      ".belki-composer-popover:not(.is-hidden)"
    );
    if (openPopover) {
      this.stopEscape(event);
      openPopover.addClass("is-hidden");
      return;
    }

    const openMenu = this.containerEl.querySelector<HTMLElement>(
      ".belki-composer-menu:not(.is-hidden)"
    );
    if (openMenu) {
      this.stopEscape(event);
      openMenu.addClass("is-hidden");
      return;
    }

    if (this.composerOpen) {
      this.stopEscape(event);
      this.closeDesktopComposer();
      return;
    }

    if (this.mobileComposerOpen) {
      this.stopEscape(event);
      this.closeMobileComposer();
      return;
    }

    if (this.sortPopoverOpen) {
      this.stopEscape(event);
      this.sortPopoverOpen = false;
      this.render();
      return;
    }

    if (this.searchOpen) {
      this.stopEscape(event);
      this.searchOpen = false;
      this.searchQuery = "";
      this.render();
      return;
    }

    this.stopEscape(event);
  };

  constructor(
    leaf: WorkspaceLeaf,
    private store: TaskStore,
    private settings: BelkiSettings,
    private saveSettings: () => Promise<void>,
    private calendarService: CalendarService,
    private storageInitialization?: StorageInitializationControls
  ) {
    super(leaf);
    this.radar = new Radar(this.app);
  }

  getViewType(): string {
    return VIEW_TYPE_BELKI;
  }

  getDisplayText(): string {
    return "Tasks & Goals";
  }

  getIcon(): string {
    return APP_ICON;
  }

  async onOpen(): Promise<void> {
    const updateGoals = (file: { path: string }, oldPath?: string) => {
      if (this.progress?.isConnected && (file.path === quarterPath() || oldPath === quarterPath())) {
        void showProgress(this.app, this.progress);
      }
    };
    const { vault } = this.app;
    this.registerEvent(vault.on("modify", updateGoals));
    this.registerEvent(vault.on("create", updateGoals));
    this.registerEvent(vault.on("delete", updateGoals));
    this.registerEvent(vault.on("rename", updateGoals));
    let date = todayIso();
    const updateDay = () => {
      if (date !== todayIso() && !this.composerOpen && !this.mobileComposerOpen) {
        date = todayIso();
        this.renderPreservingMainScroll();
      }
    };
    this.registerInterval(window.setInterval(updateDay, 60_000));
    this.registerDomEvent(document, "visibilitychange", updateDay);
    this.unsubscribe = this.store.subscribe(() => {
      if (this.suppressNextStoreRender) {
        this.suppressNextStoreRender = false;
        return;
      }
      this.renderPreservingMainScroll();
    });
    this.unsubscribeCalendar = this.calendarService.subscribe(() => {
      // A background sync must not replace an in-progress draft.
      if (this.mode === "upcoming" && !this.composerOpen && !this.mobileComposerOpen && !this.searchOpen) {
        this.renderPreservingMainScroll();
      }
    });
    const ownerWindow = this.containerEl.ownerDocument.defaultView || window;
    this.registerDomEvent(ownerWindow, "focus", () => this.refreshSidebarAddTaskShortcut());
    const observer = new ResizeObserver(this.updateSidebarLayout);
    observer.observe(this.containerEl);
    this.register(() => observer.disconnect());
    this.registerDomEvent(ownerWindow, "resize", () => {
      this.updateSidebarLayout();
      this.refreshSidebarAddTaskShortcut();
    });
    this.registerDomEvent(this.containerEl, "focusin", () => this.refreshSidebarAddTaskShortcut());
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf?.view === this) {
          this.refreshSidebarAddTaskShortcut();
        }
      })
    );
    this.render();
  }

  async onClose(): Promise<void> {
    this.taskMenu?.hide();
    this.cancelDrag?.();
    this.radar.destroy();
    this.github?.unmount();
    this.composerCleanup?.();
    this.composerCleanup = null;
    this.removeProjectMenu();
    this.removeLabelMenu();
    this.removeTaskActionMenu();
    this.containerEl.removeEventListener("keydown", this.handleRootKeyDown, true);
    this.containerEl.removeEventListener("click", this.handleRootClick, true);
    this.unsubscribe?.();
    this.unsubscribeCalendar?.();
  }

  private removeProjectMenu(): void {
    if (this.projectMenuCleanup) {
      this.projectMenuCleanup();
      this.projectMenuCleanup = null;
    } else {
      this.projectMenuEl?.remove();
    }
    this.projectMenuEl = null;
  }

  private removeLabelMenu(): void {
    this.labelMenuEl?.remove();
    this.labelMenuEl = null;
  }

  private removeTaskActionMenu(): void {
    this.taskActionMenuCleanup?.();
    this.taskActionMenuCleanup = null;
    this.taskActionMenuEl?.remove();
    this.taskActionMenuEl = null;
    this.taskActionsOpenId = null;
  }

  private closeProjectActionsMenu(): void {
    this.projectActionsOpen = null;
    this.removeProjectMenu();
  }

  private closeLabelActionsMenu(): void {
    this.labelActionsOpen = null;
    this.removeLabelMenu();
  }

  refresh(): void {
    this.render();
  }

  openUpcoming(): void {
    this.mode = "upcoming";
    this.selectedProject = null;
    this.activeFilter = null;
    this.activeLabel = null;
    this.dailyNoteDate = null;
    this.dailyNoteSourcePath = null;
    this.searchOpen = false;
    this.searchQuery = "";
    this.composerOpen = false;
    this.mobileComposerOpen = false;
    this.mobileComposerReturnScroll = null;
    this.sortPopoverOpen = false;
    this.projectActionsOpen = null;
    this.labelActionsOpen = null;
    this.calendarRangeRequestKey = null;
    this.render();
  }

  openDailyNote(date: string, sourcePath: string): void {
    this.mode = "daily-note";
    this.dailyNoteDate = date;
    this.dailyNoteSourcePath = sourcePath;
    this.selectedProject = null;
    this.activeFilter = null;
    this.activeLabel = null;
    this.searchOpen = false;
    this.searchQuery = "";
    this.composerOpen = false;
    this.mobileComposerOpen = false;
    this.mobileComposerReturnScroll = null;
    this.sortPopoverOpen = false;
    this.projectActionsOpen = null;
    this.labelActionsOpen = null;
    this.render();
  }

  isDailyNoteView(): boolean {
    return this.mode === "daily-note";
  }

  private render(): void {
    this.github?.unmount();
    if (this.github?.repo !== this.settings.github?.repo) this.github = undefined;
    this.taskMenu?.hide();
    this.cancelDrag?.();
    this.composerCleanup?.();
    this.composerCleanup = null;
    this.bulkRescheduleCleanup?.();
    this.bulkRescheduleCleanup = null;
    this.removeProjectMenu();
    this.removeLabelMenu();
    this.removeTaskActionMenu();
    const { containerEl } = this;
    const sidebarScrollLeft =
      containerEl.querySelector<HTMLElement>(".belki-sidebar")?.scrollLeft ??
      this.sidebarScrollLeft;
    containerEl.empty();
    containerEl.addClass("belki-root");
    containerEl.addClass("belki-view");
    containerEl.toggleClass("is-mobile", Platform.isMobile);
    this.updateSidebarLayout();
    applyBelkiFontSettings(containerEl, this.settings);
    containerEl.addEventListener("keydown", this.handleRootKeyDown, true);
    containerEl.addEventListener("click", this.handleRootClick, true);

    const shell = containerEl.createDiv({ cls: "belki-shell" });
    this.renderSidebar(shell);
    this.renderMain(shell);

    if (this.searchOpen) {
      this.renderSearchOverlay(containerEl);
    }
    this.renderMobileQuickAdd(containerEl);
    this.renderDesktopFloatingComposer(containerEl);

    this.restoreSidebarScroll(sidebarScrollLeft);
  }

  private getMainScrollSnapshot(): { top: number; left: number } | null {
    const main = this.containerEl.querySelector<HTMLElement>(".belki-main");
    if (!main) {
      return null;
    }

    return {
      top: main.scrollTop,
      left: main.scrollLeft
    };
  }

  private renderPreservingMainScroll(): void {
    if (!this.pendingScrollSnapshot) {
      this.pendingScrollSnapshot = this.getMainScrollSnapshot();
    }
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    window.requestAnimationFrame(() => {
      this.renderScheduled = false;
      const snapshot = this.pendingScrollSnapshot;
      this.pendingScrollSnapshot = null;
      this.render();
      if (!snapshot) return;
      this.restoreMainScrollSnapshot(snapshot);
    });
  }

  private restoreMainScrollSnapshot(snapshot: { top: number; left: number }): void {
    const ownerWindow = this.containerEl.ownerDocument.defaultView || window;
    const restore = () => {
      const main = this.containerEl.querySelector<HTMLElement>(".belki-main");
      if (main) {
        main.scrollTop = snapshot.top;
        main.scrollLeft = snapshot.left;
      }
    };

    ownerWindow.requestAnimationFrame(() => {
      restore();
      ownerWindow.requestAnimationFrame(restore);
    });
  }

  private restoreSidebarScroll(scrollLeft: number): void {
    window.requestAnimationFrame(() => {
      const sidebar = this.containerEl.querySelector<HTMLElement>(".belki-sidebar");
      if (!sidebar) {
        return;
      }

      sidebar.scrollLeft = scrollLeft;
      this.sidebarScrollLeft = sidebar.scrollLeft;
    });
  }

  private updateSidebarLayout = () => {
    const { containerEl } = this;
    const ownerWindow = containerEl.ownerDocument.defaultView || window;
    const stacked = Platform.isMobile || ownerWindow.innerWidth <= 700;
    const compact = !stacked && containerEl.clientWidth < 680;
    containerEl.toggleClass("belki-compact", compact);
    containerEl.toggleClass("is-sidebar-collapsed", !stacked && (compact || this.settings.sidebarCollapsed));
  };

  private renderSidebar(parent: HTMLElement): void {
    const sidebar = parent.createEl("aside", { cls: "belki-sidebar" });
    sidebar.scrollLeft = this.sidebarScrollLeft;
    sidebar.addEventListener("scroll", () => {
      this.sidebarScrollLeft = sidebar.scrollLeft;
    });

    this.renderSidebarHeader(sidebar);

    if (!Platform.isMobile && this.shouldShowContextualAddTask()) {
      const shortcutHint = this.getQuickAddShortcutHint();
      const accessibleLabel = this.getSidebarAddTaskAccessibleLabel(shortcutHint);
      const sidebarAdd = sidebar.createEl("button", {
        cls: "belki-add-sidebar",
        attr: {
          type: "button",
          title: accessibleLabel,
          "aria-label": accessibleLabel,
          "data-sidebar-label": accessibleLabel
        }
      });
      const sidebarAddMain = sidebarAdd.createSpan({ cls: "belki-add-sidebar-main" });
      createBelkiIcon(sidebarAddMain, "add", { className: "belki-add-plus", size: 18 });
      sidebarAddMain.createSpan({ cls: "belki-add-text", text: "Add task" });
      if (shortcutHint) {
        sidebarAdd.createSpan({
          cls: "belki-add-shortcut",
          text: shortcutHint,
          attr: { "aria-hidden": "true" }
        });
      }
      sidebarAdd.addEventListener("click", () => {
        this.openContextualTaskComposer();
      });
    }

    const tasks = this.store.getTasks();
    const activeTopLevel = this.getActiveTopLevelTasks(tasks);
    const nav = sidebar.createDiv({ cls: "belki-nav" });

    this.renderNavButton(nav, "Search", "search", undefined, "search");
    this.renderNavButton(nav, "Inbox", "inbox", this.getInboxTasks(activeTopLevel).length, "inbox");
    this.renderNavButton(nav, "Upcoming", "upcoming", this.getUpcomingTasks(activeTopLevel).length, "upcoming");
    this.renderNavButton(nav, "Filters & Labels", "filters", undefined, "filters");
    this.renderNavButton(nav, "Projects", "projects", undefined, "projects");
    this.renderNavButton(nav, "Activity", "activity", undefined, "activity");

    const projectsSection = sidebar.createDiv({ cls: "belki-sidebar-section" });
    const projectsHeadingRow = projectsSection.createDiv({ cls: "belki-sidebar-heading-row" });
    projectsHeadingRow.createDiv({ cls: "belki-sidebar-heading", text: "Projects" });
    const addProjectBtn = projectsHeadingRow.createEl("button", {
      cls: "belki-sidebar-add-project",
      attr: {
        type: "button",
        title: "New project",
        "aria-label": "New project",
        "data-sidebar-label": "New project"
      }
    });
    createBelkiIcon(addProjectBtn, "add");
    addProjectBtn.createSpan({ cls: "belki-sidebar-add-project-label", text: "Project" });
    addProjectBtn.addEventListener("click", () => {
      new CreateProjectModal(this.app, this.getKnownProjects(), (project) => {
        this.ensureProjectInRegistry(project.name);
        if (project.colorOverride) {
          this.settings.projectColors[project.name] = project.colorOverride;
        } else {
          delete this.settings.projectColors[project.name];
        }
        void this.saveSettings().then(() => this.render());
      }).open();
    });

    for (const cleanProject of this.getActiveProjects()) {
      const count = activeTopLevel.filter((task) => normalizeTaskProject(task.project) === cleanProject).length;
      const linked = this.settings.github?.project === cleanProject;
      const label = linked ? cleanProject + " · GitHub issues and private tasks" : `${cleanProject} (${count})`;
      const button = projectsSection.createEl("button", {
        cls: "belki-project-button",
        attr: {
          type: "button",
          title: label,
          "aria-label": label,
          "data-sidebar-label": label
        }
      });
      button.toggleClass(
        "is-active",
        this.mode === "projects" && this.selectedProject === cleanProject
      );
      const color = getProjectColor(cleanProject, this.settings.projectColors);
      button.setCssProps({
        "--belki-project-bg": color.light,
        "--belki-project-color": color.regular
      });
      button
        .createSpan({ cls: "belki-project-dot" })
        .setCssStyles({ backgroundColor: color.regular });
      button.createSpan({ cls: "belki-nav-label", text: cleanProject });
      if (!linked) button.createSpan({ cls: "belki-count", text: String(count) });
      this.enableProjectDrop(button, cleanProject);
      button.addEventListener("click", () => {
        this.mode = "projects";
        this.selectedProject = cleanProject;
        this.dailyNoteDate = null;
        this.dailyNoteSourcePath = null;
        this.composerOpen = false;
        this.mobileComposerOpen = false;
        this.mobileComposerReturnScroll = null;
        this.render();
      });
    }

    if (this.settings.archivedProjects.length > 0) {
      const archiveButton = projectsSection.createEl("button", {
        cls: "belki-project-button belki-archived-button",
        attr: {
          type: "button",
          title: `Archived (${this.settings.archivedProjects.length})`,
          "aria-label": `Archived (${this.settings.archivedProjects.length})`,
          "data-sidebar-label": `Archived (${this.settings.archivedProjects.length})`
        }
      });
      archiveButton.toggleClass("is-active", this.mode === "archived");
      createBelkiIcon(archiveButton, "archive", { className: "belki-nav-icon", size: 18 });
      archiveButton.createSpan({ cls: "belki-nav-label", text: "Archived" });
      archiveButton.createSpan({ cls: "belki-count", text: String(this.settings.archivedProjects.length) });
      archiveButton.addEventListener("click", () => {
        this.mode = "archived";
        this.selectedProject = null;
        this.dailyNoteDate = null;
        this.dailyNoteSourcePath = null;
        this.composerOpen = false;
        this.mobileComposerOpen = false;
        this.mobileComposerReturnScroll = null;
        this.render();
      });
    }

    this.renderNavButton(
      nav,
      "Completed",
      "completed",
      this.getCompletedDisplayTasks(tasks).length,
      "completed"
    );
  }

  private getQuickAddShortcutHint(): string | undefined {
    return getQuickAddTaskHotkeyHint(this.app, Platform.isMacOS);
  }

  private getSidebarAddTaskAccessibleLabel(shortcutHint: string | undefined): string {
    return shortcutHint ? `Add task (${shortcutHint})` : "Add task";
  }

  private refreshSidebarAddTaskShortcut(): void {
    const sidebarAdd = this.containerEl.querySelector<HTMLButtonElement>(".belki-add-sidebar");
    if (!sidebarAdd) {
      return;
    }

    const shortcutHint = this.getQuickAddShortcutHint();
    const accessibleLabel = this.getSidebarAddTaskAccessibleLabel(shortcutHint);
    sidebarAdd.setAttr("title", accessibleLabel);
    sidebarAdd.setAttr("aria-label", accessibleLabel);
    sidebarAdd.setAttr("data-sidebar-label", accessibleLabel);

    const existingShortcut = sidebarAdd.querySelector<HTMLElement>(".belki-add-shortcut");
    if (!shortcutHint) {
      existingShortcut?.remove();
      return;
    }

    if (existingShortcut) {
      existingShortcut.setText(shortcutHint);
      existingShortcut.setAttr("aria-hidden", "true");
      return;
    }

    sidebarAdd.createSpan({
      cls: "belki-add-shortcut",
      text: shortcutHint,
      attr: { "aria-hidden": "true" }
    });
  }

  private renderSidebarHeader(parent: HTMLElement): void {
    const header = parent.createDiv({ cls: "belki-sidebar-top" });
    const toggle = header.createEl("button", {
      cls: "belki-sidebar-collapse-button",
      attr: {
        type: "button",
        title: this.settings.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar",
        "aria-label": this.settings.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar",
        "aria-pressed": String(this.settings.sidebarCollapsed),
        "data-sidebar-label": this.settings.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
      }
    });
    createBelkiIcon(toggle, this.settings.sidebarCollapsed ? "panel-left-open" : "panel-left-close", {
      className: "belki-sidebar-collapse-icon",
      size: 18
    });
    toggle.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void this.toggleSidebarCollapsed();
    });
  }

  private renderNavButton(
    parent: HTMLElement,
    label: string,
    mode: BoardViewMode,
    count?: number,
    iconKey?: keyof BelkiIconSettings
  ): void {
    const tooltipLabel = count !== undefined ? `${label} (${count})` : label;
    const button = parent.createEl("button", {
      cls: "belki-nav-button",
      attr: {
        type: "button",
        title: tooltipLabel,
        "aria-label": tooltipLabel,
        "data-sidebar-label": tooltipLabel
      }
    });
    const active =
      label === "Search"
        ? false
        : label === "Projects"
          ? this.mode === "projects" && this.selectedProject === null
          : this.mode === mode;
    button.toggleClass("is-active", active);
    const iconEl = button.createSpan({ cls: "belki-nav-icon" });
    if (iconKey) {
      createBelkiIcon(iconEl, iconKey, { size: 18 });
    }
    if (!Platform.isMobile || mode !== "search") button.createSpan({ cls: "belki-nav-label", text: label });

    if (!Platform.isMobile && count !== undefined) {
      button.createSpan({ cls: "belki-count", text: String(count) });
    }

    button.addEventListener("click", () => {
      if (label === "Search") {
        this.searchOpen = true;
        this.searchQuery = "";
        this.sortPopoverOpen = false;
        this.render();
        return;
      }

      this.mode = mode;
      this.selectedProject = null;
      this.activeFilter = null;
      this.activeLabel = null;
      this.dailyNoteDate = null;
      this.dailyNoteSourcePath = null;
      this.composerOpen = false;
      this.mobileComposerOpen = false;
      this.mobileComposerReturnScroll = null;
      this.searchOpen = false;
      this.sortPopoverOpen = false;
      this.calendarRangeRequestKey = null;
      this.render();
    });
  }

  private async toggleSidebarCollapsed(): Promise<void> {
    this.settings.sidebarCollapsed = !this.settings.sidebarCollapsed;
    await this.saveSettings();
    this.render();
  }

  private renderMain(parent: HTMLElement): void {
    const main = parent.createEl("main", { cls: "belki-main" });
    const tasks = this.store.getTasks();
    const visible = this.getVisibleTasks(tasks);
    const activityData = this.mode === "activity" ? this.getActivityData(tasks) : null;

    const header = main.createDiv({ cls: "belki-main-header" });
    const titleWrap = header.createDiv();
    titleWrap.createEl("h1", { text: this.getTitle() });
    const linkedProjects = this.mode === "projects" && this.settings.github &&
      (!this.selectedProject || this.selectedProject === this.settings.github.project);
    if (this.mode !== "upcoming" && !linkedProjects) titleWrap.createDiv({
      cls: "belki-subtitle",
      text: activityData
        ? `${activityData.allTimeCount} completed task${activityData.allTimeCount === 1 ? "" : "s"}`
        : `${visible.length} task${visible.length === 1 ? "" : "s"}`
    });
    if (this.mode === "upcoming") {
      this.progress = header.createEl("button", { cls: "belki-progress", text: "Quarterly goals" });
      this.progress.onclick = () => new QuarterGoals(this.app).open();
      void showProgress(this.app, this.progress);
      const strip = main.createDiv({ cls: "belki-upcoming-tools" });
      this.radar.render(strip);
      const synced = this.calendarService.syncedCalendar;
      if (synced && synced.day < yesterdayIso()) {
        strip.createSpan({ cls: "belki-calendar-stale", text: "Calendar last synced " + formatShortDate(synced.day) });
      }
    } else if (this.mode !== "activity" && this.mode !== "daily-note") {
      this.renderSortingControl(header);
    }

    const storageError = this.storageInitialization?.getError();
    if (storageError) {
      this.renderStorageInitializationError(main, storageError);
      return;
    }

    const sections = main.createDiv({ cls: "belki-sections" });

    this.renderTaskSections(sections, tasks);

    if (!this.shouldShowContextualAddTask() ||
        (this.mode === "projects" && this.selectedProject === this.settings.github?.project)) {
      return;
    }

    const addArea = main.createDiv({ cls: "belki-add-area" });
    const inlineAdd = addArea.createEl("button", { cls: "belki-add-inline" });
    inlineAdd.toggleClass("is-active", this.composerOpen && !Platform.isMobile);
    createBelkiIcon(inlineAdd, "add", { className: "belki-add-plus", size: 18 });
    inlineAdd.createSpan({ cls: "belki-add-text", text: "Add task" });
    inlineAdd.addEventListener("click", () => {
      this.openContextualTaskComposer();
    });

    if (tasks.length === 0) {
      main.createDiv({
        cls: "belki-empty",
        text: "No tasks yet."
      });
    }
  }

  private renderStorageInitializationError(parent: HTMLElement, message: string): void {
    const error = parent.createDiv({ cls: "belki-empty belki-storage-error" });
    error.createDiv({
      cls: "belki-storage-error-title",
      text: "Task storage could not be initialized."
    });
    error.createDiv({ cls: "belki-storage-error-message", text: message });
    const retry = error.createEl("button", {
      cls: "belki-storage-error-retry",
      text: "Retry",
      attr: { type: "button" }
    });
    retry.addEventListener("click", () => {
      this.storageInitialization?.retry();
    });
  }

  openContextualTaskComposer(contextOverride: AddTaskComposerContextOverride = {}): void {
    const activeComposerOpen = Platform.isMobile
      ? this.mobileComposerOpen
      : this.composerOpen;
    if (activeComposerOpen) {
      this.focusOpenComposerTitle();
      return;
    }

    this.openAddComposer(contextOverride);
  }

  private openAddComposer(contextOverride: AddTaskComposerContextOverride = {}): void {
    if (!this.shouldShowContextualAddTask()) {
      return;
    }

    this.sortPopoverOpen = false;
    this.projectActionsOpen = null;
    this.searchOpen = false;
    this.searchQuery = "";
    this.composerContext = this.resolveComposerContext(contextOverride);

    if (Platform.isMobile) {
      this.mobileComposerReturnScroll = this.getMainScrollSnapshot();
      this.mobileComposerOpen = true;
      this.composerOpen = false;
      this.render();
    } else {
      this.composerOpen = true;
      this.mobileComposerOpen = false;
      this.mobileComposerReturnScroll = null;
      this.renderPreservingMainScroll();
    }
  }

  private focusOpenComposerTitle(): void {
    const input = this.containerEl.querySelector<HTMLTextAreaElement>(".belki-composer-title");
    if (!input) {
      return;
    }

    const ownerWindow = input.ownerDocument.defaultView || window;
    ownerWindow.requestAnimationFrame(() => {
      input.focus({ preventScroll: !Platform.isMobile });
    });
  }

  private closeDesktopComposer(): void {
    this.composerOpen = false;
    this.composerContext = null;
    this.renderPreservingMainScroll();
  }

  private closeMobileComposer(): void {
    const snapshot = this.mobileComposerReturnScroll;
    this.mobileComposerReturnScroll = null;
    this.mobileComposerOpen = false;
    this.composerContext = null;
    this.render();
    if (snapshot) {
      this.restoreMainScrollSnapshot(snapshot);
    }
  }

  private renderDesktopFloatingComposer(parent: HTMLElement): void {
    if (!this.composerOpen || !shouldUseDesktopFloatingTaskComposer(Platform.isMobile)) {
      return;
    }

    const floatingCleanup = renderDesktopFloatingTaskComposer(parent, {
      onClose: () => this.closeDesktopComposer(),
      renderComposer: (body) => {
        this.renderAddTaskComposer(
          body,
          () => this.closeDesktopComposer(),
          "floating",
          this.getCurrentComposerContext()
        );
      }
    });
    const composerCleanup = this.composerCleanup;
    this.composerCleanup = () => {
      composerCleanup?.();
      floatingCleanup();
    };
  }

  private renderAddTaskComposer(
    parent: HTMLElement,
    onClose: () => void,
    presentation: "default" | "floating" | "mobile-screen" = Platform.isMobile ? "mobile-screen" : "default",
    context: AddTaskComposerContext = this.getCurrentComposerContext()
  ): void {
    const composer = new AddTaskComposer();
    this.composerCleanup = composer.render(parent, {
      app: this.app,
      projects: this.getActiveProjects(),
      labels: this.getAllLabels(),
      labelColors: this.settings.labelColors,
      projectColors: this.settings.projectColors,
      defaultProject: context.defaultProject,
      defaultDue: context.defaultDue,
      onCancel: onClose,
      onEnsureLabel: (label) => {
        this.ensureLabelColor(label);
      },
      onSubmit: async (input) => {
        await this.createTaskFromComposer(input);
        onClose();
      },
      presentation
    });

    const ownerWindow = parent.ownerDocument.defaultView || window;
    ownerWindow.requestAnimationFrame(() => {
      if (Platform.isMobile) {
        composer.focusTitleForMobileCapture();
      } else {
        composer.focus({ preventScroll: true });
      }
    });
  }

  private async createTaskFromComposer(input: CreateTaskInput): Promise<void> {
    await this.store.createTask(input);
    if (input.project) {
      this.ensureProjectInRegistry(input.project);
      await this.saveSettings();
    }
  }

  private renderMobileQuickAdd(parent: HTMLElement): void {
    if (this.searchOpen || !this.shouldShowContextualAddTask()) {
      return;
    }

    if (this.mobileComposerOpen) {
      const screen = parent.createDiv({ cls: "belki-mobile-quick-add-screen" });
      const header = screen.createDiv({ cls: "belki-mobile-quick-add-screen-header" });
      const backButton = header.createEl("button", {
        cls: "belki-mobile-quick-add-back",
        attr: { type: "button", "aria-label": "Back to tasks" }
      });
      createBelkiIcon(backButton, "back");
      backButton.addEventListener("click", () => this.closeMobileComposer());
      header.createDiv({ cls: "belki-mobile-quick-add-title", text: "Add task" });
      const closeButton = header.createEl("button", {
        cls: "belki-mobile-quick-add-close",
        attr: { type: "button", "aria-label": "Close add task" }
      });
      createBelkiIcon(closeButton, "close");
      closeButton.addEventListener("click", () => this.closeMobileComposer());

      const body = screen.createDiv({ cls: "belki-mobile-quick-add-body" });
      this.renderAddTaskComposer(body, () => {
        this.closeMobileComposer();
      });
    }
  }

  private shouldShowContextualAddTask(): boolean {
    if (this.mode === "projects") {
      return Boolean(this.selectedProject);
    }

    return this.mode === "inbox" || this.mode === "upcoming";
  }

  private getBaseComposerContext(): AddTaskComposerContext {
    return getBaseAddTaskComposerContext({
      mode: this.mode,
      selectedProject: this.selectedProject,
      today: todayIso()
    });
  }

  private getCurrentComposerContext(): AddTaskComposerContext {
    return this.composerContext || this.getBaseComposerContext();
  }

  private resolveComposerContext(
    override: AddTaskComposerContextOverride = {}
  ): AddTaskComposerContext {
    return resolveAddTaskComposerContext(this.getBaseComposerContext(), override);
  }

  private groupTasks(tasks: BelkiTask[]): Map<string, BelkiTask[]> {
    const result = new Map<string, BelkiTask[]>();

    if (this.settings.groupBy === "label") {
      const noLabel: BelkiTask[] = [];
      for (const task of tasks) {
        if (task.labels.length === 0) {
          noLabel.push(task);
        } else {
          const key = task.labels[0];
          if (!result.has(key)) result.set(key, []);
          result.get(key)!.push(task);
        }
      }
      if (noLabel.length > 0) result.set("No label", noLabel);
    } else if (this.settings.groupBy === "priority") {
      const order: Priority[] = ["P1", "P2", "P3", "P4"];
      const buckets = new Map<Priority, BelkiTask[]>();
      for (const task of tasks) {
        const p = isDefaultPriority(task.priority) ? "P4" : task.priority;
        if (!buckets.has(p)) buckets.set(p, []);
        buckets.get(p)!.push(task);
      }
      for (const p of order) {
        if (buckets.has(p) && buckets.get(p)!.length > 0) {
          const label = p === "P4" ? "Priority" : getPriorityLabel(p);
          result.set(label, buckets.get(p)!);
        }
      }
    }

    return result;
  }

  private renderSortingControl(parent: HTMLElement): void {
    const wrapper = parent.createDiv({ cls: "belki-sorting" });
    const button = wrapper.createEl("button", {
      cls: "belki-sorting-button",
      attr: {
        type: "button",
        "aria-haspopup": "menu",
        "aria-expanded": String(this.sortPopoverOpen)
      }
    });
    createBelkiIcon(button, "sorting", { className: "belki-sorting-icon" });
    button.createSpan({ text: "Sorting" });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.sortPopoverOpen = !this.sortPopoverOpen;
      this.render();
    });

    if (!this.sortPopoverOpen) {
      return;
    }

    const popover = wrapper.createDiv({ cls: "belki-sorting-popover" });
    popover.createDiv({ cls: "belki-sorting-title", text: "Sort by" });
    for (const option of SORT_OPTIONS) {
      const item = popover.createEl("button", {
        cls: "belki-sorting-option",
        attr: {
          type: "button",
          role: "menuitemradio",
          "aria-checked": String(this.settings.sortMode === option.mode)
        }
      });
      item.toggleClass("is-active", this.settings.sortMode === option.mode);
      item.createSpan({
        cls: "belki-sorting-check",
        text: this.settings.sortMode === option.mode ? "✓" : ""
      });
      item.createSpan({ text: option.label });
      item.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.settings.sortMode = option.mode;
        this.sortPopoverOpen = false;
        void (async () => {
          await this.saveSettings();
          this.render();
        })();
      });
    }

    if (this.mode === "projects") {
      popover.createDiv({ cls: "belki-sorting-divider" });
      popover.createDiv({ cls: "belki-sorting-title", text: "Group by" });
      const GROUP_OPTIONS: { label: string; value: "none" | "label" | "priority" }[] = [
        { label: "None", value: "none" },
        { label: "Label", value: "label" },
        { label: "Priority", value: "priority" }
      ];
      for (const opt of GROUP_OPTIONS) {
        const item = popover.createEl("button", {
          cls: "belki-sorting-option",
          attr: { type: "button", role: "menuitemradio", "aria-checked": String(this.settings.groupBy === opt.value) }
        });
        item.toggleClass("is-active", this.settings.groupBy === opt.value);
        item.createSpan({ cls: "belki-sorting-check", text: this.settings.groupBy === opt.value ? "✓" : "" });
        item.createSpan({ text: opt.label });
        item.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.settings.groupBy = opt.value;
          this.sortPopoverOpen = false;
          void (async () => {
            await this.saveSettings();
            this.render();
          })();
        });
      }
    }
  }

  private renderTaskSections(parent: HTMLElement, allTasks: BelkiTask[]): void {
    parent.empty();

    const active = this.getActiveTopLevelTasks(allTasks);

    if (this.mode === "upcoming") {
      const today = todayIso();
      const range = this.calendarService.getTaskViewCalendarRange(today);
      this.ensureCalendarRangeLoaded(range);
      if (active.some(task => isBeforeToday(task.due))) {
        const overdue = this.sortTasks(this.getOverdueTasks(active));
        const section = this.createSection(parent, "Overdue", overdue.length, header => {
          this.renderOverdueRangeSelect(header);
          this.renderBulkRescheduleAction(header, overdue);
        });
        if (overdue.length) this.renderTaskList(section, overdue);
      }

      const groups = new Map(groupByDueDate(active.filter(task => task.due && task.due >= today)));
      const dates = collectUpcomingSectionDates(
        [today, addDaysIso(1), ...groups.keys()],
        this.calendarService.getEventDatesInRange(range)
      );
      for (const date of dates) {
        const tasks = this.sortTasks(groups.get(date) || []);
        const title = formatGroupHeader(date);
        const section = this.createSection(parent, title, null, header => {
          const add = header.createEl("button", {
            cls: "belki-day-add", attr: { "aria-label": "Add task for " + title, type: "button" }
          });
          createBelkiIcon(add, "add", { size: 18 });
          add.onclick = () => this.openContextualTaskComposer({ defaultDue: date });
        });
        section.dataset.due = date;
        this.renderCalendarEventsForDate(section, date);
        if (tasks.length) {
          this.renderTaskList(section, this.settings.sortMode === "smart" ? orderDayTasks(tasks) : tasks);
        }
      }
      return;
    }

    if (this.mode === "projects") {
      const projects = this.selectedProject
        ? [this.selectedProject]
        : this.getActiveProjects();

      if (projects.length === 0) {
        this.renderEmptySection(parent, "No projects yet.");
        return;
      }

      for (const project of projects) {
        const projectTasks = this.sortTasks(
          active.filter((task) => normalizeTaskProject(task.project) === project)
        );

        const linked = this.settings.github?.project === project ? this.settings.github : undefined;
        const heading = linked && this.selectedProject ? "Private tasks" : project;
        const projectSection = this.createSection(parent, heading, linked && !this.selectedProject ? null : projectTasks.length, header => {
          this.renderProjectActionsButton(header, project);
        });
        this.enableProjectDrop(projectSection, project);
        if (linked && !this.selectedProject && projectTasks.length) {
          projectSection.createDiv({ cls: "belki-issue-status", text: "Private tasks" });
        }
        if (this.settings.groupBy === "none") {
          if (!linked || projectTasks.length) this.renderTaskList(projectSection, projectTasks);
        } else {
          const groups = this.groupTasks(projectTasks);
          for (const [groupName, groupTasks] of groups) {
            const sub = projectSection.createDiv({ cls: "belki-task-group" });
            sub.createDiv({ cls: "belki-task-group-label", text: groupName });
            this.renderTaskList(sub, groupTasks);
          }
        }
        if (linked) {
          const add = projectSection.createEl("button", { cls: "belki-add-inline" });
          createBelkiIcon(add, "add", { className: "belki-add-plus", size: 18 });
          add.createSpan({ cls: "belki-add-text", text: "Add private task" });
          add.onclick = () => {
            this.selectedProject = project;
            this.openContextualTaskComposer();
          };
          this.github ??= new GitHubProject(this.app, linked.repo);
          this.github.render(projectSection);
        }
      }
      return;
    }

    if (this.mode === "archived") {
      this.renderArchivedProjectsView(parent, allTasks);
      return;
    }

    if (this.mode === "filters") {
      this.renderFiltersAndLabels(parent, allTasks);
      return;
    }

    if (this.mode === "activity") {
      this.renderActivityView(parent, allTasks);
      return;
    }

    if (this.mode === "daily-note") {
      this.renderDailyNoteView(parent);
      return;
    }

    if (this.mode === "completed") {
      this.renderCompletedView(parent, allTasks);
      return;
    }

    const visible = this.getVisibleTasks(allTasks);
    const section = this.createSection(parent, this.getTitle(), visible.length);
    this.renderTaskList(section, visible);
  }

  private renderCompletedView(parent: HTMLElement, allTasks: BelkiTask[]): void {
    const completed = this.getCompletedDisplayTasks(allTasks);

    if (completed.length === 0) {
      this.renderEmptySection(parent, "No completed tasks yet.");
      return;
    }

    const groups = new Map<string, BelkiTask[]>();
    const noDate: BelkiTask[] = [];

    for (const task of completed) {
      const date = task.completedDate;
      if (date) {
        if (!groups.has(date)) groups.set(date, []);
        groups.get(date)!.push(task);
      } else {
        noDate.push(task);
      }
    }

    const sortedDates = [...groups.keys()].sort((a, b) => b.localeCompare(a));

    for (const date of sortedDates) {
      const tasks = groups.get(date)!;
      const section = this.createSection(parent, formatCompletedHeader(date), tasks.length);
      this.renderTaskList(section, tasks);
    }

    if (noDate.length > 0) {
      const section = this.createSection(parent, "Earlier", noDate.length);
      this.renderTaskList(section, noDate);
    }
  }

  private renderActivityView(parent: HTMLElement, allTasks: BelkiTask[]): void {
    const data = this.getActivityData(allTasks);
    const selectedDate = this.activitySelectedDate || data.defaultSelectedDate || todayIso();
    const selectedTasks = data.byDate.get(selectedDate) || [];

    const activity = parent.createDiv({ cls: "belki-activity" });

    if (data.allTimeCount === 0) {
      activity.createDiv({
        cls: "belki-activity-empty",
        text: "No completed tasks yet. Complete a task and your activity will appear here."
      });
      return;
    }

    const dashboard = activity.createDiv({ cls: "belki-activity-dashboard" });
    const dashboardTop = dashboard.createDiv({ cls: "belki-activity-dashboard-top" });
    dashboardTop.createSpan({ cls: "belki-activity-tab is-active", text: "Overview" });

    const summary = dashboard.createDiv({ cls: "belki-activity-summary" });
    this.renderActivitySummaryCard(summary, "Today", data.todayCount);
    this.renderActivitySummaryCard(summary, "Yesterday", data.yesterdayCount);
    this.renderActivitySummaryCard(summary, "This week", data.weekCount);
    this.renderActivitySummaryCard(summary, "This month", data.monthCount);
    this.renderActivitySummaryCard(summary, "All time", data.allTimeCount);
    this.renderActivitySummaryCard(summary, "Current streak", `${data.currentStreak}d`);

    const heatmapSection = dashboard.createDiv({ cls: "belki-activity-panel" });
    const heatmapHeader = heatmapSection.createDiv({ cls: "belki-activity-panel-header" });
    heatmapHeader.createEl("h2", { text: "Completed tasks" });
    heatmapHeader.createSpan({ text: "Last 26 weeks" });

    const heatmapScroller = heatmapSection.createDiv({ cls: "belki-activity-heatmap-scroll" });
    const heatmap = heatmapScroller.createDiv({ cls: "belki-activity-heatmap" });
    for (const day of data.heatmapDays) {
      const cell = heatmap.createEl("button", {
        cls: `belki-activity-day level-${day.level}`,
        attr: {
          type: "button",
          title: `${formatActivityDate(day.date)} · ${day.count} completed`,
          "aria-label": `${formatActivityDate(day.date)}: ${day.count} completed tasks`
        }
      });
      cell.toggleClass("is-selected", day.date === selectedDate);
      cell.addEventListener("click", () => {
        this.activitySelectedDate = day.date;
        this.renderPreservingMainScroll();
      });
    }

    const feed = activity.createDiv({ cls: "belki-activity-feed" });
    const feedHeader = feed.createDiv({ cls: "belki-activity-feed-header" });
    feedHeader.createEl("h2", {
      text: formatActivityDayHeading(selectedDate, selectedTasks.length)
    });

    if (selectedTasks.length === 0) {
      feed.createDiv({
        cls: "belki-empty belki-empty-small",
        text: "No tasks completed on this day."
      });
      return;
    }

    const list = feed.createDiv({ cls: "belki-activity-list" });
    for (const task of selectedTasks) {
      this.renderActivityFeedRow(list, task);
    }
  }

  private renderDailyNoteView(parent: HTMLElement): void {
    const date = this.dailyNoteDate;
    const daily = parent.createDiv({ cls: "belki-daily-note" });

    if (!date) {
      daily.createDiv({
        cls: "belki-empty belki-empty-small",
        text: "Open a daily note and run the Tasks & Goals command for completed tasks to see completed tasks."
      });
      return;
    }

    const tasks = this.store.getCompletedTasksForDate(date);
    const panel = daily.createDiv({ cls: "belki-daily-note-panel" });
    const header = panel.createDiv({ cls: "belki-daily-note-header" });
    header.createEl("h2", {
      text: formatActivityDayHeading(date, tasks.length)
    });
    header.createSpan({
      text: tasks.length === 1 ? "1 completed task" : `${tasks.length} completed tasks`
    });

    if (this.dailyNoteSourcePath) {
      panel.createDiv({
        cls: "belki-daily-note-source",
        text: this.dailyNoteSourcePath
      });
    }

    if (tasks.length === 0) {
      panel.createDiv({
        cls: "belki-empty belki-empty-small",
        text: "No tasks completed on this daily note date."
      });
      return;
    }

    const list = panel.createDiv({ cls: "belki-activity-list" });
    for (const task of tasks) {
      this.renderActivityFeedRow(list, task);
    }
  }

  private renderActivitySummaryCard(
    parent: HTMLElement,
    label: string,
    value: number | string
  ): void {
    const card = parent.createDiv({ cls: "belki-activity-card" });
    card.createDiv({ cls: "belki-activity-card-count", text: String(value) });
    card.createDiv({
      cls: "belki-activity-card-label",
      text: label
    });
  }

  private renderActivityFeedRow(parent: HTMLElement, task: BelkiTask): void {
    const row = parent.createDiv({ cls: "belki-activity-row" });
    row.setAttr("role", "button");
    row.setAttr("tabindex", "0");
    row.addEventListener("click", (event) => {
      if (event.target instanceof HTMLElement && event.target.closest("a")) {
        return;
      }
      this.openTaskDetail(task);
    });
    row.addEventListener("keydown", (event) => {
      if (event.target !== row) {
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this.openTaskDetail(task);
      }
    });

    const title = row.createDiv({ cls: "belki-activity-row-title" });
    title.createSpan({ text: "You completed " });
    renderLinkedText(task.title, title.createSpan({ cls: "belki-activity-task-title" }), {
      app: this.app,
      sourcePath: task.sourcePath
    });

    const meta = row.createDiv({ cls: "belki-activity-row-meta" });
    const project = normalizeTaskProject(task.project);
    if (project) {
      const projectColor = getProjectColor(project, this.settings.projectColors);
      const projectChip = meta.createSpan({ cls: "belki-activity-project-chip" });
      projectChip.setCssStyles({ backgroundColor: projectColor.light });
      projectChip
        .createSpan({ cls: "belki-project-dot" })
        .setCssStyles({ backgroundColor: projectColor.regular });
      projectChip.createSpan({ text: project });
    }

    if (hasVisiblePriority(task.priority)) {
      meta.createSpan({
        cls: `belki-activity-priority ${getPriorityClass(task.priority)}`,
        text: getPriorityDisplayLabel(task.priority)
      });
    }

    for (const label of task.labels) {
      const chip = meta.createSpan({ cls: "belki-activity-label", text: displayLabel(label) });
      const labelColor = getLabelColor(label, this.settings.labelColors);
      chip.setCssStyles({
        borderColor: labelColor.light,
        backgroundColor: labelColor.light
      });
    }

    if (meta.childElementCount === 0) {
      meta.createSpan({ text: "Completed" });
    }
  }

  private getActivityData(allTasks: BelkiTask[]): ActivityData {
    const signature = getActivityDataSignature(allTasks);
    if (this.activityCache?.signature === signature) {
      return this.activityCache.data;
    }

    const data = buildActivityData(allTasks);
    this.activityCache = { signature, data };
    return data;
  }

  private renderFiltersAndLabels(parent: HTMLElement, allTasks: BelkiTask[]): void {
    renderFiltersAndLabelsView({
      parent,
      activeFilter: this.activeFilter,
      activeLabel: this.activeLabel,
      filterDefinitions: this.getFilterDefinitions(allTasks),
      activeFilterTasks: this.getActiveFilterTasks(allTasks),
      labels: this.getAllLabels(),
      labelColors: this.settings.labelColors,
      labelActionsOpen: this.labelActionsOpen,
      hasLabelMenu: Boolean(this.labelMenuEl),
      sortTasks: (tasks) => this.sortTasks(tasks),
      createSection: (sectionParent, title, count) =>
        this.createSection(sectionParent, title, count),
      renderTaskList: (section, tasks) => this.renderTaskList(section, tasks),
      onBackToFilters: () => {
        this.activeFilter = null;
        this.activeLabel = null;
        this.render();
      },
      onSelectFilter: (filterId) => {
        this.activeFilter = filterId;
        this.activeLabel = null;
        this.render();
      },
      onSelectLabel: (label) => {
        this.activeLabel = label;
        this.activeFilter = null;
        this.closeLabelActionsMenu();
        this.render();
      },
      onCreateLabel: () => this.createLabelFromPrompt(),
      onOpenLabelActions: (button, label, taskCount) => {
        this.openLabelActionsMenu(button, label, taskCount);
      },
      onCloseLabelActions: () => this.closeLabelActionsMenu(),
      onRenameLabel: (label) => this.openRenameLabelModal(label),
      onDeleteLabel: (label, taskCount) => this.openDeleteLabelModal(label, taskCount)
    });
  }

  private openLabelActionsMenu(button: HTMLElement, label: string, taskCount: number): void {
    this.removeLabelMenu();
    this.labelActionsOpen = label;
    openLabelActionsMenuElement({
      button,
      label,
      onMenuCreated: (menu) => {
        this.labelMenuEl = menu;
      },
      onRename: () => this.openRenameLabelModal(label),
      onDelete: () => this.openDeleteLabelModal(label, taskCount)
    });
  }

  private openRenameLabelModal(label: string): void {
    this.closeLabelActionsMenu();
    new RenameLabelModal(this.app, label, this.getAllLabels(), async (newLabel) => {
      await this.renameLabel(label, newLabel);
    }).open();
  }

  private openDeleteLabelModal(label: string, taskCount: number): void {
    this.closeLabelActionsMenu();
    new DeleteLabelModal(this.app, label, taskCount, async () => {
      await this.deleteLabel(label);
    }).open();
  }

  private createSection(
    parent: HTMLElement,
    title: string,
    count: number | null,
    renderHeaderAction?: (header: HTMLElement) => void
  ): HTMLElement {
    const section = parent.createDiv({ cls: "belki-section" });
    const header = section.createDiv({ cls: "belki-section-header" });
    header.createEl("h2", { text: title });
    if (count !== null) header.createSpan({ cls: "belki-section-count", text: String(count) });
    renderHeaderAction?.(header);
    return section;
  }

  private renderCalendarEventsForDate(section: HTMLElement, date: string): void {
    const events = this.calendarService.getEventsForDate(date);
    renderCalendarEventStrip(section, {
      date,
      events,
      feedById: new Map(this.calendarService.getFeeds().map((feed) => [feed.id, feed])),
      expanded: this.expandedCalendarEventDates.has(date),
      onToggle: (targetDate) => {
        if (this.expandedCalendarEventDates.has(targetDate)) {
          this.expandedCalendarEventDates.delete(targetDate);
        } else {
          this.expandedCalendarEventDates.add(targetDate);
        }
        this.renderPreservingMainScroll();
      }
    });
  }

  private ensureCalendarRangeLoaded(range: CalendarFetchRange): void {
    if (!this.calendarService.shouldShowEvents()) {
      this.calendarRangeRequestKey = null;
      return;
    }

    const key = [
      range.startDate,
      range.endDate,
      this.settings.icalCalendarFeeds
        .map((feed) => `${feed.id}:${feed.enabled}:${feed.lastSuccessfulRefreshAt || ""}`)
        .join(","),
      this.calendarService.getDataVersion()
    ].join("|");

    if (this.calendarRangeRequestKey === key) {
      return;
    }

    this.calendarRangeRequestKey = key;
    void this.calendarService.refresh(range);
  }

  private getActiveProjects(): string[] {
    const archivedSet = new Set(this.settings.archivedProjects);
    return this.getKnownProjects().filter((p) => !archivedSet.has(p));
  }

  private getKnownProjects(): string[] {
    return uniqueRealProjects([
      this.settings.defaultProject,
      ...this.store.getProjects(),
      ...Object.keys(this.settings.projectColors),
      ...this.settings.projectRegistry
    ]);
  }

  private ensureProjectInRegistry(project: string | undefined): void {
    const normalized = normalizeTaskProject(project);
    if (!normalized) return;
    if (this.settings.projectRegistry.includes(normalized)) return;
    this.settings.projectRegistry = [...this.settings.projectRegistry, normalized]
      .sort((a, b) => a.localeCompare(b));
  }

  private renderProjectActionsButton(header: HTMLElement, project: string): void {
    const cleanup = renderProjectActionsMenu({
      header,
      isOpen: this.projectActionsOpen === project,
      onToggle: () => {
        this.projectActionsOpen = this.projectActionsOpen === project ? null : project;
        this.render();
      },
      onClose: () => {
        this.closeProjectActionsMenu();
      },
      onMenuCreated: (menu) => {
        this.projectMenuEl = menu;
      },
      onRename: () => {
        this.closeProjectActionsMenu();
        new RenameProjectModal(this.app, project, this.getActiveProjects(), async (newName) => {
          await this.store.renameProject(project, newName);
          if (this.selectedProject === project) this.selectedProject = newName;
          if (this.settings.github?.project === project) this.settings.github.project = newName;
          const preservedColor = this.settings.projectColors[project];
          if (preservedColor) {
            this.settings.projectColors[newName] = preservedColor;
            delete this.settings.projectColors[project];
          }
          this.settings.projectRegistry = this.settings.projectRegistry.map((p) =>
            p === project ? newName : p
          );
          await this.saveSettings();
          this.render();
        }).open();
      },
      onArchive: () => {
        this.closeProjectActionsMenu();
        this.settings.archivedProjects = [...this.settings.archivedProjects, project];
        if (this.selectedProject === project) {
          this.selectedProject = null;
          this.mode = "projects";
        }
        void this.saveSettings().then(() => this.render());
      },
      onDelete: () => {
        this.closeProjectActionsMenu();
        const taskCount = this.store.getTasks().filter(
          (task) => normalizeTaskProject(task.project) === project
        ).length;
        new DeleteProjectModal(this.app, project, taskCount, async () => {
          await this.store.deleteProject(project);
          if (this.settings.github?.project === project) delete this.settings.github;
          delete this.settings.projectColors[project];
          this.settings.projectRegistry = this.settings.projectRegistry.filter((p) => p !== project);
          if (this.selectedProject === project) {
            this.selectedProject = null;
            this.mode = "projects";
          }
          await this.saveSettings();
          this.render();
        }).open();
      }
    });
    if (cleanup) {
      this.projectMenuCleanup = cleanup;
    }
  }

  private renderArchivedProjectsView(parent: HTMLElement, allTasks: BelkiTask[]): void {
    const archivedProjects = this.settings.archivedProjects;

    if (archivedProjects.length === 0) {
      this.renderEmptySection(parent, "No archived projects.");
      return;
    }

    for (const project of archivedProjects) {
      const projectTasks = allTasks.filter(
        (task) => normalizeTaskProject(task.project) === project
      );
      const section = this.createSection(parent, project, projectTasks.length, (header) => {
        const badge = header.createSpan({ cls: "belki-archived-badge", text: "Archived" });
        badge.setCssStyles({ marginLeft: "auto" });
        const restoreBtn = header.createEl("button", {
          cls: "belki-button belki-restore-button",
          text: "Restore",
          attr: { type: "button" }
        });
        restoreBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          this.settings.archivedProjects = this.settings.archivedProjects.filter((p) => p !== project);
          void this.saveSettings().then(() => this.render());
        });
      });
      this.renderTaskList(section, this.sortTasks(projectTasks));
    }
  }

  private renderOverdueRangeSelect(parent: HTMLElement): void {
    const select = parent.createEl("select", {
      cls: "belki-overdue-range-select",
      attr: {
        "aria-label": "Overdue range"
      }
    });

    for (const range of OVERDUE_RANGES) {
      select.createEl("option", {
        text: overdueRangeLabel(range),
        value: range
      });
    }

    select.value = this.settings.defaultOverdueRange;
    select.addEventListener("click", (event) => event.stopPropagation());
    select.addEventListener("change", () => {
      this.settings.defaultOverdueRange = normalizeOverdueRange(select.value);
      void (async () => {
        await this.saveSettings();
        this.renderPreservingMainScroll();
      })();
    });
  }

  private renderBulkRescheduleAction(parent: HTMLElement, visibleOverdueTasks: BelkiTask[]): void {
    if (visibleOverdueTasks.length === 0) {
      return;
    }

    this.bulkRescheduleCleanup = renderBulkReschedulePopover({
      parent,
      count: visibleOverdueTasks.length,
      onSelectDue: (due, label) => {
        void this.bulkRescheduleVisibleOverdueTasks(visibleOverdueTasks, due, label);
      }
    });
  }

  private async bulkRescheduleVisibleOverdueTasks(
    visibleOverdueTasks: BelkiTask[],
    due: string,
    label: string
  ): Promise<void> {
    const taskIds = visibleOverdueTasks.map((task) => task.id);
    if (taskIds.length === 0) {
      this.renderPreservingMainScroll();
      return;
    }

    try {
      await this.store.updateTaskDueDates(taskIds, due);
      new Notice(`${taskIds.length} task${taskIds.length === 1 ? "" : "s"} rescheduled to ${label}.`);
      this.renderPreservingMainScroll();
    } catch (error) {
      console.warn("[belki] Failed to bulk reschedule overdue tasks.", error);
      new Notice("Could not reschedule those tasks. Please try again.");
    }
  }

  private enableProjectDrop(target: HTMLElement, project: string): void {
    target.addClass("belki-project-drop-zone");
    target.dataset.project = project;
  }

  private renderEmptySection(parent: HTMLElement, text: string): void {
    const section = parent.createDiv({ cls: "belki-section" });
    section.createDiv({ cls: "belki-empty", text });
  }

  private renderTaskList(parent: HTMLElement, tasks: BelkiTask[]): void {
    const list = parent.createDiv({ cls: "belki-task-list" });

    if (tasks.length === 0) {
      list.createDiv({ cls: "belki-empty belki-empty-small", text: "Nothing here." });
      return;
    }

    const subTasksByParent = new Map<string, BelkiTask[]>();
    for (const task of this.store.getTasks()) {
      if (!task.parentId) continue;
      const subTasks = subTasksByParent.get(task.parentId) || [];
      subTasks.push(task);
      subTasksByParent.set(task.parentId, subTasks);
    }

    for (const task of tasks) {
      const subTasks = (subTasksByParent.get(task.id) || []).sort(byOrder);
      this.renderTaskItem(list, task, subTasks);
    }
  }

  private renderTaskItem(parent: HTMLElement, task: BelkiTask, subTasks: BelkiTask[]): void {
    const item = parent.createDiv({ cls: "belki-task-item" });
    item.toggleClass("has-subtasks", subTasks.length > 0);
    item.toggleClass("is-subtasks-expanded", this.expandedSubtaskPreviewIds.has(task.id));
    this.renderTaskRow(item, task, subTasks);

    if (subTasks.length > 0 && this.expandedSubtaskPreviewIds.has(task.id)) {
      this.renderSubtaskPreview(item, subTasks);
    }
  }

  private renderTaskRow(parent: HTMLElement, task: BelkiTask, subTasks: BelkiTask[] = []): void {
    const row = parent.createDiv({ cls: "belki-task-row" });
    row.dataset.taskId = task.id;
    row.toggleClass("is-completed", task.completed);
    row.toggleClass("is-highlighted", this.highlightedTaskId === task.id);
    row.toggleClass("has-subtasks", subTasks.length > 0);
    row.addEventListener("click", (event) => {
      if (event.target instanceof HTMLElement && event.target.closest("a")) {
        return;
      }
      this.openTaskDetail(task);
    });

    this.bindTaskInteractions(row, task, task.completed ? undefined : () => this.beginDrag(null, row, task));
    if (!Platform.isMobile) {
      const dragHandle = row.createEl("button", {
        cls: "belki-task-drag-handle",
        attr: {
          type: "button",
          "aria-label": `Drag ${task.title}`
        }
      });
      createBelkiIcon(dragHandle, "dragHandle");
      if (task.completed) {
        dragHandle.addClass("is-disabled");
        dragHandle.disabled = true;
      } else {
        dragHandle.onclick = event => {
          event.stopPropagation();
          if (event.detail === 0) this.openTaskMenu(task, dragHandle);
        };
        dragHandle.title = "Drag to move or reorder";
        row.onpointerdown = event => {
          if (!event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey) return;
          const origin = event.target as Element;
          // Leave touch scrolling native and keep the row's controls independently clickable.
          if (!dragHandle.contains(origin)) {
            if (event.pointerType !== "mouse" || origin.closest(
              "a, button, input, textarea, select, [role=button], [contenteditable=true], .belki-task-label, .belki-task-date, .belki-task-deadline, .belki-task-project"
            )) return;
            event.preventDefault();
          }
          this.beginDrag(event, row, task);
        };
      }
    }

    const checkbox = row.createEl("button", {
      cls: `belki-task-checkbox ${getPriorityClass(task.priority)}`,
      attr: {
        type: "button",
        "aria-label": task.completed ? "Mark task incomplete" : "Complete task"
      }
    });
    const checkboxPriorityColor = getPriorityColor(task.priority);
    checkbox.setCssProps({
      "--belki-priority-text": checkboxPriorityColor.color,
      "--belki-priority-bg": checkboxPriorityColor.light
    });
    checkbox.toggleClass("is-checked", task.completed);
    checkbox.addEventListener("click", (event) => {
      event.stopPropagation();
      void this.store.toggleComplete(task.id);
    });

    const content = row.createDiv({ cls: "belki-task-content" });
    renderLinkedText(task.title, content.createDiv({ cls: "belki-task-title" }), {
      app: this.app,
      sourcePath: task.sourcePath
    });

    if (task.description) {
      renderLinkedText(
        markdownPreviewText(task.description),
        content.createDiv({ cls: "belki-task-description" }),
        {
          app: this.app,
          sourcePath: task.sourcePath
        }
      );
    }

    const meta = content.createDiv({ cls: "belki-task-meta" });
    const inDay = this.mode === "upcoming" && !isBeforeToday(task.due);
    if (task.due) {
      const date = formatDueChip(task.due);
      const full = formatGroupHeader(task.due);
      const cls = "belki-task-date" + (isBeforeToday(task.due) ? " is-overdue" : "");
      if (task.completed) {
        meta.createSpan({ cls, text: date });
      } else {
        const button = meta.createEl("button", {
          cls, text: date,
          attr: { type: "button", title: full + " · Change date", "aria-label": "Change due date, " + full }
        });
        button.onclick = event => {
          event.stopPropagation();
          this.toggleTaskDateMenu(task, button);
        };
      }
      if (task.repeat) {
        const repeat = meta.createSpan({ cls: "belki-repeat-summary" });
        createBelkiIcon(repeat, "recurring", { className: "belki-task-repeat-icon" });
        repeat.createSpan({ text: getRepeatChipLabel(task.repeat) });
      }
    }
    if (task.deadline) {
      meta.createSpan({
        cls: `belki-task-deadline${isBeforeToday(task.deadline) ? " is-overdue" : ""}`,
        text: `Deadline ${formatShortDate(task.deadline)}`
      });
    }
    for (const label of task.labels) this.renderTaskLabel(meta, label);
    if (task.attachments.length > 0) {
      const attachmentEl = meta.createSpan({ cls: "belki-task-attachments" });
      createBelkiIcon(attachmentEl, "attachment", { className: "belki-chip-icon" });
      attachmentEl.createSpan({ text: String(task.attachments.length) });
    }
    if (subTasks.length > 0) {
      const isExpanded = this.expandedSubtaskPreviewIds.has(task.id);
      const done = subTasks.filter((t) => t.completed).length;
      const counterEl = meta.createEl("button", {
        cls: "belki-task-subtask-counter",
        attr: {
          type: "button",
          "aria-label": isExpanded ? "Collapse sub-tasks" : "Expand sub-tasks",
          "aria-expanded": String(isExpanded)
        }
      });
      counterEl.toggleClass("is-expanded", isExpanded);
      createBelkiIcon(counterEl, "subtasks", { className: "belki-chip-icon" });
      counterEl.createSpan({ text: `${done}/${subTasks.length}` });
      counterEl.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.toggleSubtaskPreview(task.id, parent, subTasks);
      });
    }

    if (!inDay && !task.completed && task.completedOccurrences && task.completedOccurrences.length > 0) {
      const last = task.completedOccurrences[task.completedOccurrences.length - 1];
      const lastSpan = meta.createSpan({ cls: "belki-task-last-completed" });
      createBelkiIcon(lastSpan, "completed", { className: "belki-chip-icon" });
      lastSpan.createSpan({ text: formatDueChip(last) });
    }

    const project = normalizeTaskProject(task.project);
    if (project) {
      const projectColor = getProjectColor(project, this.settings.projectColors);
      const projectChip = row.createEl("button", {
        cls: "belki-task-project", attr: { type: "button", title: "Open " + project }
      });
      projectChip.onclick = event => {
        event.stopPropagation();
        this.mode = "projects";
        this.selectedProject = project;
        this.activeFilter = this.activeLabel = null;
        this.render();
      };
      projectChip.setCssStyles({ backgroundColor: projectColor.light });
      projectChip
        .createSpan({ cls: "belki-project-dot" })
        .setCssStyles({ backgroundColor: projectColor.regular });
      projectChip.createSpan({ text: project });
    }

    if (!Platform.isMobile) renderTaskActions({
      row,
      task,
      onOpenMenu: (button) => {
        this.openTaskMenu(task, button);
      }
    });
  }

  private toggleSubtaskPreview(taskId: string, item?: HTMLElement, subTasks?: BelkiTask[]): void {
    const willExpand = !this.expandedSubtaskPreviewIds.has(taskId);
    if (willExpand) {
      this.expandedSubtaskPreviewIds.add(taskId);
    } else {
      this.expandedSubtaskPreviewIds.delete(taskId);
    }

    if (item && subTasks) {
      item.toggleClass("is-subtasks-expanded", willExpand);
      item.querySelector(":scope > .belki-task-subtask-preview")?.remove();

      const expandButton = item.querySelector<HTMLElement>(".belki-task-expand-toggle");
      if (expandButton) {
        expandButton.empty();
        expandButton.setAttr("aria-label", willExpand ? "Collapse sub-tasks" : "Expand sub-tasks");
        expandButton.setAttr("aria-expanded", String(willExpand));
        createBelkiIcon(expandButton, willExpand ? "expand" : "collapse");
      }

      const counterEl = item.querySelector<HTMLElement>(".belki-task-subtask-counter");
      if (counterEl) {
        counterEl.toggleClass("is-expanded", willExpand);
        counterEl.setAttr("aria-label", willExpand ? "Collapse sub-tasks" : "Expand sub-tasks");
        counterEl.setAttr("aria-expanded", String(willExpand));
      }

      if (willExpand) {
        this.renderSubtaskPreview(item, subTasks);
      }
      return;
    }

    this.renderPreservingMainScroll();
  }

  private renderSubtaskPreview(parent: HTMLElement, subTasks: BelkiTask[]): void {
    const preview = parent.createDiv({ cls: "belki-task-subtask-preview" });

    for (const subTask of subTasks) {
      const row = preview.createDiv({ cls: "belki-task-subtask-preview-row" });
      row.dataset.taskId = subTask.id;
      this.bindTaskInteractions(row, subTask, subTasks.length > 1 ? () =>
        beginSubtaskDrag(row, (id, placement) => {
          void this.store.reorderSubTask(subTask.id, id, placement)
            .catch(() => new Notice("Couldn’t reorder sub-tasks."));
        }) : undefined);
      row.toggleClass("is-completed", subTask.completed);
      row.addEventListener("click", (event) => {
        if (event.target instanceof HTMLElement && event.target.closest("a")) {
          return;
        }
        event.stopPropagation();
        this.openTaskDetail(subTask);
      });

      const checkbox = row.createEl("button", {
        cls: `belki-task-checkbox belki-subtask-preview-checkbox ${getPriorityClass(subTask.priority)}`,
        attr: {
          type: "button",
          "aria-label": subTask.completed ? "Mark sub-task incomplete" : "Complete sub-task"
        }
      });
      const checkboxPriorityColor = getPriorityColor(subTask.priority);
      checkbox.setCssProps({
        "--belki-priority-text": checkboxPriorityColor.color,
        "--belki-priority-bg": checkboxPriorityColor.light
      });
      checkbox.toggleClass("is-checked", subTask.completed);
      checkbox.addEventListener("click", (event) => {
        event.stopPropagation();
        const nextCompleted = !subTask.completed;
        subTask.completed = nextCompleted;
        row.toggleClass("is-completed", nextCompleted);
        checkbox.toggleClass("is-checked", nextCompleted);
        this.updateSubtaskPreviewCounter(parent);
        this.suppressNextStoreRender = true;
        void this.store.toggleComplete(subTask.id).catch((error) => {
          console.error("[belki] Failed to toggle sub-task completion.", error);
          this.suppressNextStoreRender = false;
          this.renderPreservingMainScroll();
        });
      });

      const content = row.createDiv({ cls: "belki-subtask-preview-content" });
      renderLinkedText(subTask.title, content.createDiv({ cls: "belki-subtask-preview-title" }), {
        app: this.app,
        sourcePath: subTask.sourcePath
      });

      const meta = content.createDiv({ cls: "belki-subtask-preview-meta" });
      if (subTask.due) {
        meta.createSpan({
          cls: `belki-task-date${isBeforeToday(subTask.due) ? " is-overdue" : ""}`,
          text: formatDueChip(subTask.due)
        });
      }
      for (const label of subTask.labels.slice(0, 3)) this.renderTaskLabel(meta, label);
    }
  }

  private renderTaskLabel(parent: HTMLElement, label: string): void {
    const chip = parent.createEl("button", {
      cls: "belki-task-label", text: displayLabel(label),
      attr: { type: "button", title: "Show tasks with " + displayLabel(label) }
    });
    const color = getLabelColor(label, this.settings.labelColors);
    chip.setCssStyles({ borderColor: color.light, backgroundColor: color.light });
    chip.onclick = event => {
      event.stopPropagation();
      this.mode = "filters";
      this.activeLabel = label;
      this.activeFilter = null;
      this.selectedProject = null;
      this.render();
    };
  }

  private updateSubtaskPreviewCounter(item: HTMLElement): void {
    const counterEl = item.querySelector<HTMLElement>(".belki-task-subtask-counter");
    if (!counterEl) return;

    const total = item.querySelectorAll(".belki-task-subtask-preview-row").length;
    const done = item.querySelectorAll(".belki-task-subtask-preview-row.is-completed").length;
    const textEl = counterEl.querySelector<HTMLElement>("span:last-child");
    if (textEl) {
      textEl.textContent = `${done}/${total}`;
    }
  }

  private beginDrag(event: PointerEvent | null, row: HTMLElement, task: BelkiTask): TouchDrag {
    this.cancelDrag?.();
    const drag = startTaskDrag(event, this.containerEl, row, task, async target => {
      try {
        if ("project" in target) {
          await this.store.updateTask(task.id, { project: target.project });
        } else if ("orderedIds" in target) {
          if (this.settings.sortMode !== "smart" && target.orderedIds.length) {
            this.settings.sortMode = "smart";
            await this.saveSettings();
            new Notice("Switched to Smart sorting to keep your order.");
          }
          await this.store.moveTask(task.id, target.due, target.orderedIds, target.beforeId);
        } else {
          await this.store.updateTask(task.id, { due: target.due });
        }
      } catch {
        new Notice("Couldn’t move the task. Please try again.");
      }
    });
    this.cancelDrag = drag.cancel;
    return drag;
  }

  private bindTaskInteractions(row: HTMLElement, task: BelkiTask, begin?: () => TouchDrag): void {
    row.tabIndex = 0;
    row.setAttribute("aria-label", task.title);
    row.setAttribute("aria-haspopup", "menu");
    bindTaskTouch(row, () => this.openTaskMenu(task, row), begin);
    row.addEventListener("contextmenu", event => {
      if (event.defaultPrevented || (event.target as Element).closest("a")) return;
      event.preventDefault();
      event.stopPropagation();
      this.openTaskMenu(task, row, event);
    });
    row.addEventListener("keydown", event => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        this.openTaskMenu(task, row);
      } else if (event.target !== row || event.repeat || row.matches("button")) return;
      else if (event.key === "Enter") this.openTaskDetail(task);
      else if (event.key === "Delete") this.openDeleteTaskConfirmation(task);
      else if (event.key === " ") void this.store.toggleComplete(task.id);
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
  }

  private openTaskMenu(task: BelkiTask, trigger: HTMLElement, event?: MouseEvent): void {
    this.taskMenu?.hide();
    this.removeTaskActionMenu();
    const menu = taskContextMenu(this.app, task, {
      edit: () => this.openTaskDetail(task),
      complete: () => { void this.store.toggleComplete(task.id); },
      schedule: () => this.toggleTaskDateMenu(task, trigger),
      duplicate: () => this.openDuplicateTaskFlow(task),
      remove: () => this.openDeleteTaskConfirmation(task),
      projects: () => this.getActiveProjects(),
      labels: () => this.getAllLabels(),
      update: patch => {
        void this.store.updateTask(task.id, patch).catch(() => new Notice("Couldn’t update the task."));
      }
    });
    this.taskMenu = menu;
    menu.onHide(() => {
      if (this.taskMenu === menu) this.taskMenu = undefined;
    });
    if (event) menu.showAtMouseEvent(event);
    else {
      const rect = trigger.getBoundingClientRect();
      menu.showAtPosition({ x: rect.left, y: rect.bottom }, trigger.ownerDocument);
    }
  }

  private toggleTaskDateMenu(task: BelkiTask, trigger: HTMLElement): void {
    const wasOpen = this.taskActionsOpenId === task.id;
    this.removeTaskActionMenu();
    if (wasOpen) {
      return;
    }

    this.taskActionsOpenId = task.id;
    const ownerDocument = trigger.ownerDocument;
    const ownerWindow = ownerDocument.defaultView || window;
    this.taskActionMenuEl = renderTaskActionMenu({
      // Appended to body so Obsidian panel transforms don't trap the fixed menu.
      container: ownerDocument.body,
      task,
      trigger,
      onMoveDue: due => this.moveTaskDue(task, due)
    });

    const menu = this.taskActionMenuEl;
    if (!Platform.isMobile) menu.querySelector("input")?.focus({ preventScroll: true });
    const onDocumentClick = (event: MouseEvent): void => {
      const target = event.target;
      if (!(target instanceof ownerWindow.Node)) return;
      if (trigger.contains(target) || menu.contains(target)) return;
      this.removeTaskActionMenu();
    };
    const onDocumentKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      this.stopEscape(event);
      this.removeTaskActionMenu();
      trigger.focus();
    };
    const reposition = () => positionTaskActionMenu(menu, trigger);
    ownerWindow.visualViewport?.addEventListener("resize", reposition);
    ownerWindow.visualViewport?.addEventListener("scroll", reposition);
    ownerDocument.addEventListener("click", onDocumentClick, true);
    ownerDocument.addEventListener("keydown", onDocumentKeyDown, true);
    this.taskActionMenuCleanup = () => {
      ownerWindow.visualViewport?.removeEventListener("resize", reposition);
      ownerWindow.visualViewport?.removeEventListener("scroll", reposition);
      ownerDocument.removeEventListener("click", onDocumentClick, true);
      ownerDocument.removeEventListener("keydown", onDocumentKeyDown, true);
    };
  }

  private openDuplicateTaskFlow(task: BelkiTask): void {
    const tasks = this.store.getTasks();
    const subTaskCount = getDirectSubTaskCount(task, tasks);
    if (subTaskCount === 0) {
      void this.duplicateTask(task, false);
      return;
    }

    new DuplicateTaskModal(this.app, {
      task,
      tasks,
      onDuplicateTaskOnly: () => this.duplicateTask(task, false),
      onDuplicateWithSubtasks: () => this.duplicateTask(task, true)
    }).open();
  }

  private async duplicateTask(task: BelkiTask, includeSubtasks: boolean): Promise<void> {
    try {
      const duplicated = await this.store.duplicateTask(task.id, { includeSubtasks });
      if (!duplicated) {
        new Notice("Could not duplicate task");
        return;
      }

      new Notice(includeSubtasks ? "Task and sub-tasks duplicated" : "Task duplicated");
    } catch (error) {
      console.error("[belki] Failed to duplicate task.", error, {
        taskId: task.id,
        includeSubtasks
      });
      new Notice("Could not duplicate task");
    }
  }

  private openDeleteTaskConfirmation(task: BelkiTask): void {
    new DeleteTaskConfirmationModal(this.app, {
      task,
      tasks: this.store.getTasks(),
      onDeleteTaskOnly: () => this.store.deleteTask(task.id),
      onDeleteWithSubtasks: () => this.store.deleteTask(task.id, { includeSubtasks: true })
    }).open();
  }

  private moveTaskDue(task: BelkiTask, due: string | undefined): void {
    if (task.completed || task.due === due) {
      this.removeTaskActionMenu();
      return;
    }

    this.removeTaskActionMenu();
    void this.store.updateTask(task.id, { due }).catch(() => new Notice("Couldn’t change the due date."));
  }

  private openTaskDetail(task: BelkiTask): void {
    new TaskDetailModal(this.app, {
      task,
      projects: this.getActiveProjects(),
      labels: this.getAllLabels(),
      settings: this.settings,
      store: this.store,
      onChange: () => this.renderPreservingMainScroll(),
      onProjectUsed: (project) => {
        this.ensureProjectInRegistry(project);
        void this.saveSettings();
      }
    }).open();
  }

  private getVisibleTasks(tasks: BelkiTask[]): BelkiTask[] {
    const active = this.getActiveTopLevelTasks(tasks);

    if (this.mode === "inbox") {
      return this.getInboxTasks(active);
    }

    if (this.mode === "upcoming") {
      return this.getUpcomingTasks(active);
    }

    if (this.mode === "completed") {
      return this.getCompletedDisplayTasks(tasks);
    }

    if (this.mode === "activity") {
      return [];
    }

    if (this.mode === "daily-note") {
      return this.dailyNoteDate
        ? this.store.getCompletedTasksForDate(this.dailyNoteDate)
        : [];
    }

    if (this.mode === "projects") {
      return this.sortTasks(this.selectedProject
        ? active.filter((task) => normalizeTaskProject(task.project) === this.selectedProject)
        : active.filter((task) => Boolean(normalizeTaskProject(task.project)))
      );
    }

    if (this.mode === "archived") {
      return [];
    }

    if (this.mode === "filters") {
      if (this.activeFilter) {
        const definition = this.getFilterDefinitions(tasks).find(
          (filter) => filter.id === this.activeFilter
        );
        return definition ? definition.tasks : [];
      }

      if (this.activeLabel) {
        return this.sortTasks(
          this.getActiveFilterTasks(tasks).filter((task) => task.labels.includes(this.activeLabel || ""))
        );
      }

      return [];
    }

    if (this.mode === "search") {
      const query = this.searchQuery.trim().toLowerCase();
      if (!query) {
        return [];
      }

      return tasks
        .filter((task) => searchableText(task).includes(query))
        .sort((a, b) => this.compareTasks(a, b));
    }

    return this.sortTasks(active);
  }

  private getInboxTasks(tasks: BelkiTask[]): BelkiTask[] {
    return this.sortTasks(
      tasks.filter((task) => !normalizeTaskProject(task.project))
    );
  }

  private getActiveTopLevelTasks(tasks: BelkiTask[]): BelkiTask[] {
    return this.getActiveFilterTasks(tasks).filter((task) => !task.parentId);
  }

  private getActiveFilterTasks(tasks: BelkiTask[]): BelkiTask[] {
    const archivedSet = new Set(this.settings.archivedProjects);
    return tasks.filter((task) =>
      !task.completed &&
      !archivedSet.has(normalizeTaskProject(task.project) || "")
    );
  }

  private getCompletedDisplayTasks(tasks: BelkiTask[]): BelkiTask[] {
    const archivedSet = new Set(this.settings.archivedProjects);
    return this.sortTasks(tasks.filter((task) =>
      task.completed &&
      !archivedSet.has(normalizeTaskProject(task.project) || "")
    ));
  }

  private getOverdueTasks(tasks: BelkiTask[]): BelkiTask[] {
    return getVisibleOverdueTasksForBulkReschedule(
      tasks,
      this.settings.defaultOverdueRange
    );
  }

  private isInSelectedOverdueRange(task: BelkiTask): boolean {
    if (task.completed || !task.due || task.due >= todayIso()) {
      return false;
    }

    if (this.settings.defaultOverdueRange === "yesterday") {
      return task.due === yesterdayIso();
    }

    if (this.settings.defaultOverdueRange === "last7") {
      return task.due >= addDaysIso(-7);
    }

    if (this.settings.defaultOverdueRange === "last30") {
      return task.due >= addDaysIso(-30);
    }

    return task.due < addDaysIso(-30);
  }

  private getUpcomingTasks(tasks: BelkiTask[]): BelkiTask[] {
    const today = todayIso();
    return [...this.getOverdueTasks(tasks), ...tasks.filter(task => task.due && task.due >= today)];
  }

  private sortTasks(tasks: BelkiTask[]): BelkiTask[] {
    return [...tasks].sort((a, b) => this.compareTasks(a, b));
  }

  private compareTasks(a: BelkiTask, b: BelkiTask): number {
    return compareTasksByMode(a, b, this.settings.sortMode);
  }

  private getTitle(): string {
    if (this.mode === "inbox") {
      return "Inbox";
    }
    if (this.mode === "upcoming") {
      return "Upcoming";
    }
    if (this.mode === "projects") {
      return this.selectedProject || "Projects";
    }
    if (this.mode === "completed") {
      return "Completed";
    }
    if (this.mode === "activity") {
      return "Activity";
    }
    if (this.mode === "daily-note") {
      return "Daily Note";
    }
    if (this.mode === "archived") {
      return "Archived projects";
    }
    if (this.mode === "filters") {
      if (this.activeFilter) {
        return this.getFilterDefinitions(this.store.getTasks()).find(
          (filter) => filter.id === this.activeFilter
        )?.name || "Filters & Labels";
      }
      if (this.activeLabel) {
        return displayLabel(this.activeLabel);
      }
      return "Filters & Labels";
    }

    return "Search";
  }

  private getFilterDefinitions(tasks: BelkiTask[]): FilterDefinition[] {
    const active = this.getActiveFilterTasks(tasks);
    const today = todayIso();

    const definitions = [
      {
        id: "p1",
        name: "Priority 1",
        icon: "priority",
        tasks: active.filter((task) => task.priority === "P1")
      },
      {
        id: "p2",
        name: "Priority 2",
        icon: "priority",
        tasks: active.filter((task) => task.priority === "P2")
      },
      {
        id: "p3",
        name: "Priority 3",
        icon: "priority",
        tasks: active.filter((task) => task.priority === "P3")
      },
      {
        id: "p4",
        name: "Priority",
        icon: "priority",
        tasks: active.filter((task) => isDefaultPriority(task.priority))
      },
      {
        id: "all",
        name: "View all",
        icon: "completed",
        tasks: active
      },
      {
        id: "no-due",
        name: "No due date",
        icon: "calendar",
        tasks: active.filter((task) => !task.due)
      },
      {
        id: "today",
        name: "Today",
        icon: "today",
        tasks: active.filter((task) => task.due === today)
      },
      {
        id: "overdue",
        name: "Overdue",
        icon: "overdue",
        tasks: active.filter((task) => task.due && task.due < today)
      },
      {
        id: "with-deadline",
        name: "With deadline",
        icon: "deadline",
        tasks: active.filter((task) => Boolean(task.deadline))
      },
      {
        id: "no-label",
        name: "No label",
        icon: "labels",
        tasks: active.filter((task) => task.labels.length === 0)
      }
    ];

    return definitions.map((definition) => ({
      ...definition,
      tasks: this.sortTasks(definition.tasks),
      count: definition.tasks.length
    }));
  }

  private renderSearchOverlay(parent: HTMLElement): void {
    const backdrop = parent.createDiv({ cls: "belki-search-backdrop" });
    const modal = backdrop.createDiv({ cls: "belki-search-modal" });
    const input = modal.createEl("input", {
      cls: "belki-search-input",
      attr: {
        type: "search",
        placeholder: "Search tasks...",
        value: this.searchQuery,
        autofocus: "true"
      }
    });
    const results = modal.createDiv({ cls: "belki-search-results" });
    let matches: BelkiTask[] = [];
    let selectedIndex = 0;

    const close = () => {
      this.searchOpen = false;
      this.searchQuery = "";
      this.render();
    };

    const openSelected = () => {
      const selected = matches[selectedIndex];
      if (selected) {
        this.openTaskLocation(selected);
      }
    };

    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) {
        close();
      }
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        selectedIndex = Math.min(selectedIndex + 1, Math.max(matches.length - 1, 0));
        renderResults();
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        selectedIndex = Math.max(selectedIndex - 1, 0);
        renderResults();
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        openSelected();
      }
    });
    input.addEventListener("input", () => {
      this.searchQuery = input.value;
      selectedIndex = 0;
      renderResults();
    });

    const renderResults = () => {
      results.empty();
      const query = this.searchQuery.trim().toLowerCase();
      if (!query) {
        matches = [];
        results.createDiv({ cls: "belki-search-empty", text: "Type to search tasks" });
        return;
      }

      matches = this.store
        .getTasks()
        .filter((task) => searchableText(task).includes(query))
        .slice(0, 25);
      selectedIndex = Math.min(selectedIndex, Math.max(matches.length - 1, 0));

      if (matches.length === 0) {
        results.createDiv({ cls: "belki-search-empty", text: "No matching tasks." });
        return;
      }

      for (const [index, task] of matches.entries()) {
        const result = results.createEl("button", { cls: "belki-search-result" });
        this.bindTaskInteractions(result, task);
        result.toggleClass("is-selected", index === selectedIndex);
        result.createDiv({ cls: "belki-search-title", text: task.title });
        if (task.description) {
          renderLinkedText(
            markdownPreviewText(task.description),
            result.createDiv({ cls: "belki-search-description" }),
            {
              app: this.app,
              sourcePath: task.sourcePath
            }
          );
        }
        const meta = result.createDiv({ cls: "belki-search-meta" });
        meta.createSpan({ text: projectDisplayName(task.project) });
        if (task.due) {
          meta.createSpan({ text: formatDueChip(task.due) });
        }
        if (task.deadline) {
          meta.createSpan({ text: `Deadline ${formatShortDate(task.deadline)}` });
        }
        for (const label of task.labels) {
          meta.createSpan({ text: displayLabel(label) });
        }
        result.addEventListener("click", () => {
          this.openTaskLocation(task);
        });
      }
    };

    renderResults();
    window.setTimeout(() => input.focus(), 0);
  }

  private openTaskLocation(task: BelkiTask): void {
    this.searchOpen = false;
    this.searchQuery = "";
    this.composerOpen = false;
    this.mobileComposerOpen = false;
    this.mobileComposerReturnScroll = null;
    this.highlightedTaskId = task.id;

    if (task.completed) {
      this.mode = "completed";
      this.selectedProject = null;
    } else if (task.due && (task.due >= todayIso() || this.isInSelectedOverdueRange(task))) {
      this.mode = "upcoming";
      this.selectedProject = null;
    } else if (!normalizeTaskProject(task.project)) {
      this.mode = "inbox";
      this.selectedProject = null;
    } else {
      this.mode = "projects";
      this.selectedProject = normalizeTaskProject(task.project) || null;
    }

    this.render();
  }

  private getAllLabels(): string[] {
    const labels: string[] = [];
    labels.push(...this.settings.labelRegistry);
    for (const task of this.store.getTasks()) {
      for (const label of task.labels) {
        labels.push(label);
      }
    }
    for (const label of Object.keys(this.settings.labelColors)) {
      labels.push(label);
    }

    return dedupeLabels(labels).sort((a, b) => a.localeCompare(b));
  }

  private ensureLabelColor(label: string): void {
    const normalized = normalizeLabelName(label);
    if (!normalized || this.settings.labelRegistry.includes(normalized)) {
      return;
    }

    this.settings.labelRegistry = dedupeLabels([
      ...this.settings.labelRegistry,
      normalized
    ]);
    void this.saveSettings();
  }

  private createLabelFromPrompt(): void {
    new LabelPromptModal(this.app, (rawName) => {
      const label = normalizeLabelName(rawName);
      if (!label) {
        return;
      }

      this.settings.labelRegistry = dedupeLabels([
        ...this.settings.labelRegistry,
        label
      ]);
      this.activeLabel = label;
      this.activeFilter = null;
      void (async () => {
        await this.saveSettings();
        this.render();
      })();
    }).open();
  }

  private async renameLabel(oldLabel: string, newLabel: string): Promise<void> {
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
    if (this.activeLabel === oldNormalized) {
      this.activeLabel = newNormalized;
    }
    await this.saveSettings();
    this.render();
  }

  private async deleteLabel(label: string): Promise<void> {
    const normalized = normalizeLabelName(label);
    if (!normalized) {
      return;
    }

    await this.store.deleteLabel(normalized);
    delete this.settings.labelColors[normalized];
    this.settings.labelRegistry = this.settings.labelRegistry.filter(
      (candidate) => normalizeLabelName(candidate) !== normalized
    );
    if (this.activeLabel === normalized) {
      this.activeLabel = null;
    }
    await this.saveSettings();
    this.render();
  }

  private stopEscape(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }
}

class LabelPromptModal extends Modal {
  constructor(
    app: App,
    private onSubmit: (value: string) => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-label-prompt");
    contentEl.createEl("h2", { text: "Create label" });

    const input = contentEl.createEl("input", {
      cls: "belki-label-prompt-input",
      attr: {
        type: "text",
        placeholder: "#label"
      }
    });

    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });
    actions
      .createEl("button", {
        cls: "belki-button",
        text: "Cancel",
        attr: { type: "button" }
      })
      .addEventListener("click", () => this.close());

    const submitButton = actions.createEl("button", {
      cls: "belki-button belki-button-primary",
      text: "Create",
      attr: { type: "button" }
    });

    const submit = () => {
      this.onSubmit(input.value);
      this.close();
    };

    submitButton.addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    });
    input.focus();
  }
}

function byOrder(a: BelkiTask, b: BelkiTask): number {
  return a.order - b.order;
}

function formatDueChip(value: string): string {
  const today = todayIso();
  const diffFromToday = daysBetweenIsoDates(today, value);
  if (diffFromToday === 0) {
    return "Today";
  }

  if (diffFromToday === -1) {
    return "Yesterday";
  }

  if (diffFromToday !== null && diffFromToday < -1) {
    return `${Math.abs(diffFromToday)} days ago`;
  }

  if (diffFromToday === 1) {
    return "Tomorrow";
  }

  return formatShortDate(value);
}

function formatGroupHeader(value: string): string {
  const day = formatShortDate(value);
  const weekday = formatWeekday(value);

  if (value === todayIso()) {
    return `Today · ${day}`;
  }

  if (value === addDaysIso(1)) {
    return `Tomorrow · ${day}`;
  }

  return `${weekday} · ${day}`;
}

function formatCompletedHeader(date: string): string {
  if (date === todayIso()) return "Today";
  if (date === yesterdayIso()) return "Yesterday";
  const parsed = parseIsoDate(date);
  if (!parsed) return date;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(parsed);
}

function formatShortDate(value: string): string {
  const date = parseIsoDate(value);
  if (!date) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short"
  }).format(date);
}

function formatWeekday(value: string): string {
  const date = parseIsoDate(value);
  if (!date) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long"
  }).format(date);
}

function parseIsoDate(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function groupByDueDate(tasks: BelkiTask[]): Array<[string, BelkiTask[]]> {
  const map = new Map<string, BelkiTask[]>();
  for (const task of tasks.sort((a, b) => {
    if (a.due && b.due && a.due !== b.due) {
      return compareIsoDates(a.due, b.due);
    }

    return byOrder(a, b);
  })) {
    if (!task.due) {
      continue;
    }

    const group = map.get(task.due) || [];
    group.push(task);
    map.set(task.due, group);
  }

  return [...map.entries()];
}

function searchableText(task: BelkiTask): string {
  return [
    task.title,
    task.description,
    projectDisplayName(task.project),
    ...task.labels
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
