import { App, normalizePath, Notice, TAbstractFile, TFile, TFolder } from "obsidian";
import { formatDueDateChip, todayIso } from "./dateUtils";
import { parseTaskDocument } from "./parser";
import { dateAt, migrateNotes, planNotes, readNotes, type Layout, type Snapshot } from "./storage/noteTasks";
import { commitNotes } from "./storage/noteIO";
import { applyRepeatCompletion } from "./repeatUtils";
import { BelkiSettings, normalizeDataFolderPath } from "./settings";
import { BelkiTask, CreateTaskInput, TaskPatch } from "./types";
import { dedupeLabels, normalizeLabelName } from "./labels";
import { normalizeTaskProject } from "./projects";
import { createDuplicateTaskPlan } from "./taskDuplication";
import { cleanupCopiedDuplicateAttachments, copyDuplicateTaskAttachments } from "./taskAttachmentDuplication";
import {
  attachmentPathCandidate,
  numberedAttachmentPathCandidate,
  retryAttachmentFilename,
  splitAttachmentFilename
} from "./storage/attachmentPaths";
import {
  attachmentsDirForRoot,
  taskAttachmentFolderPath,
  isMonthlyDataFilePath
} from "./storage/storagePaths";
import {
  ensureIndexedPath,
  IndexedPathLookupResult,
  VAULT_INDEX_RETRY_DELAYS_MS
} from "./storage/vaultIndexRetry";
import { createTaskDueDateUpdatePlan, type TaskDueDateUpdatePlan } from "./taskBulkActions";
import { createDayMovePlan } from "./taskOrdering";
import { createDeleteTaskPlan } from "./taskDeletion";

type Listener = () => void;

export class TaskStore {
  private snapshot?: Snapshot;
  private queue: Promise<void> = Promise.resolve();
  private tasks: BelkiTask[] = [];
  private listeners = new Set<Listener>();
  private warnedStorageIssues = new Set<string>();
  private writingPaths = new Set<string>();

  constructor(
    private app: App,
    private settings: BelkiSettings,
    private offerUndo?: (message: string, restore: () => Promise<void>) => void
  ) {}

  get filePath(): string {
    return normalizePath(this.settings.tasksFilePath);
  }

  get rootDir(): string {
    return normalizeDataFolderPath(this.settings.dataFolderPath);
  }

  private get layout(): Layout {
    const core = (
      this.app as App & {
        internalPlugins?: {
          getPluginById(id: string): { instance?: { options?: { folder?: string } } } | undefined;
        };
      }
    ).internalPlugins;
    const folder = core?.getPluginById("daily-notes")?.instance?.options?.folder ?? "daily";
    return {
      folder: folder.replace(/^\/+|\/+$/g, ""),
      inbox: "inbox/Tasks.md",
      metadata: this.rootDir + "/tasks.json"
    };
  }

  dateForNote(path: string) {
    return dateAt(path, this.layout);
  }

  private pathFor(due?: string): string {
    return due ? normalizePath(this.layout.folder + "/" + due + ".md") : this.layout.inbox;
  }

  get attachmentsDir(): string {
    return attachmentsDirForRoot(this.rootDir);
  }

  isCurrentlyWriting(path: string): boolean {
    return this.writingPaths.has(normalizePath(path));
  }

  isTaskStorageFile(path: string): boolean {
    const layout = this.layout;
    return path === layout.inbox || path === layout.metadata || !!dateAt(path, layout);
  }

  getTasks(): BelkiTask[] {
    return this.tasks.map((task) => cloneTask(task));
  }

  getCompletedTasksForDate(date: string): BelkiTask[] {
    const seen = new Set<string>();
    const completed: BelkiTask[] = [];

    for (const task of this.tasks) {
      const completedOnDate =
        task.completedDate === date || Boolean(task.completedOccurrences?.includes(date));
      if (!completedOnDate || seen.has(task.id)) {
        continue;
      }

      seen.add(task.id);
      completed.push(cloneTask(task));
    }

    return completed.sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  getProjects(): string[] {
    const projects = new Set<string>();
    for (const task of this.tasks) {
      const project = normalizeTaskProject(task.project);
      if (project) {
        projects.add(project);
      }
    }

    return [...projects].sort((a, b) => a.localeCompare(b));
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  private sequential<T>(action: () => Promise<T>): Promise<T> {
    const result = this.queue.then(action);
    this.queue = result.then(
      () => {},
      () => {}
    );
    return result;
  }

  load(): Promise<void> {
    return this.sequential(() => this.readVault());
  }

  private async readVault(): Promise<void> {
    const vault = this.app.vault;
    const layout = this.layout;
    const notes = new Map<string, string>();
    const files = vault
      .getFiles()
      .filter(
        (f) =>
          f.path === layout.inbox ||
          f.path === layout.metadata ||
          dateAt(f.path, layout) ||
          f.path === layout.folder + "/Recurring.md"
      )
      .sort((a, b) => a.path.localeCompare(b.path));
    for (const file of files) notes.set(file.path, await vault.cachedRead(file));
    let state = readNotes(notes, layout, todayIso());
    if (!notes.get(layout.metadata)?.trim() && !vault.getAbstractFileByPath(this.rootDir + "/legacy")) {
      const legacy = await this.legacyTasks();
      if (legacy.length) {
        const changes = migrateNotes(state, legacy);
        await commitNotes(vault, notes, changes, this.writingPaths);
        state = readNotes(new Map([...notes, ...changes]), layout, state.today);
      }
    }
    if (state.advance) {
      const changes = planNotes(state, state.tasks);
      await commitNotes(vault, state.notes, changes, this.writingPaths);
      state = readNotes(new Map([...state.notes, ...changes]), layout, state.today);
    }
    this.accept(state);
    if (this.rootDir === "_setup" && state.notes.get(layout.metadata)?.trim()) {
      await this.archiveLegacyFolder().catch((error) => {
        new Notice("Tasks loaded. Couldn’t move the old storage folder. Its files are intact.");
        console.warn("Storage migration", error);
      });
    }
  }

  private async archiveLegacyFolder() {
    const vault = this.app.vault;
    const old = vault.getFolderByPath("_belki_files");
    if (!old || vault.getAbstractFileByPath("_setup/legacy")) return;
    if (!old.children.length) return;
    if (old.children.some((child) => !["Data", "main.md", "Calendar", "Attachments"].includes(child.name)))
      return;
    // Keep the original Markdown as a recovery copy. Never merge over a synced file.
    for (const name of ["Attachments", "Calendar"]) {
      const folder = vault.getFolderByPath(old.path + "/" + name);
      const target = this.rootDir + "/" + name;
      if (folder && !vault.getAbstractFileByPath(target)) await vault.rename(folder, target);
    }
    await vault.rename(old, "_setup/legacy");
  }

  private accept(state: Snapshot) {
    this.snapshot = state;
    this.tasks = state.tasks.map(cloneTask);
    this.notify();
  }

  private async legacyTasks() {
    const vault = this.app.vault;
    const files = vault
      .getFiles()
      .filter(
        (file) =>
          file.path === this.filePath ||
          isMonthlyDataFilePath(this.rootDir + "/Data", file.path) ||
          (this.rootDir === "_setup" && isMonthlyDataFilePath("_belki_files/Data", file.path))
      );
    const legacy: BelkiTask[] = [];
    for (const file of files) {
      for (const t of parseTaskDocument(await vault.read(file), file.path).tasks) {
        legacy.push({
          ...t,
          id: /^[a-zA-Z0-9-]+$/.test(t.id) ? t.id : createId(),
          order: legacy.length,
          attachments: t.attachments.map((path) =>
            path.replace(/^_belki_files\/Attachments\//, this.attachmentsDir + "/")
          )
        });
      }
    }
    return legacy;
  }

  private async save(message?: string): Promise<void> {
    if (!this.snapshot) throw Error("Tasks are still loading.");
    const pending = this.tasks;
    const before = this.snapshot;
    try {
      const changes = planNotes(before, pending);
      const after = readNotes(new Map([...before.notes, ...changes]), before.layout, todayIso());
      const restore = await commitNotes(this.app.vault, before.notes, changes, this.writingPaths);
      this.accept(after);
      if (message && changes.size) {
        this.offerUndo?.(message, () =>
          this.sequential(async () => {
            await restore();
            await this.readVault();
          })
        );
      }
    } catch (error) {
      this.accept(before);
      new Notice("Task couldn’t be saved. Check your notes and try again.");
      throw error;
    }
  }

  async reloadFromDisk(): Promise<void> {
    await this.load();
  }

  async createTask(input: CreateTaskInput): Promise<void> {
    return this.sequential(async () => {
      const title = input.title.trim();
      if (!title) {
        return;
      }

      const created = todayIso();
      const id = createId();
      const sourcePath = this.pathFor(input.due);
      const attachments = normalizeAttachments(input.attachments || []);
      for (const file of input.pendingAttachments || []) {
        const path = await this.copyAttachmentFile(id, file);
        attachments.push(path);
      }

      this.tasks = [
        ...this.tasks,
        {
          id,
          title,
          completed: false,
          created,
          due: normalizeOptional(input.due),
          deadline: normalizeOptional(input.deadline),
          project: normalizeTaskProject(input.project),
          priority: input.priority || "P4",
          description: normalizeOptional(input.description),
          labels: normalizeLabels(input.labels || []),
          attachments: normalizeAttachments(attachments),
          repeat: input.repeat,
          parentId: input.parentId,
          extraProperties: [],
          order: this.nextOrder(),
          sourcePath
        }
      ];

      await this.save(input.parentId ? "Sub-task added" : "Task added to " + (input.project || "Inbox"));
    });
  }

  async updateTask(id: string, patch: TaskPatch): Promise<void> {
    return this.sequential(() => this.applyTaskUpdate(id, patch));
  }

  private async applyTaskUpdate(id: string, patch: TaskPatch): Promise<void> {
    const task = this.tasks.find((candidate) => candidate.id === id);
    if (!task) {
      return;
    }

    const completion = applyRepeatCompletion(task, patch, todayIso());
    const rescheduled = patch.completed && completion.completed === false;
    patch = completion;
    this.tasks = this.tasks.map((candidate) => {
      if (candidate.id !== id) {
        return candidate;
      }

      return {
        ...candidate,
        ...patch,
        created: "created" in patch ? normalizeOptional(patch.created) : candidate.created,
        due: "due" in patch ? normalizeOptional(patch.due) : candidate.due,
        deadline: "deadline" in patch ? normalizeOptional(patch.deadline) : candidate.deadline,
        project: "project" in patch ? normalizeTaskProject(patch.project) : candidate.project,
        description: "description" in patch ? normalizeOptional(patch.description) : candidate.description,
        labels: "labels" in patch ? normalizeLabels(patch.labels || []) : candidate.labels,
        attachments:
          "attachments" in patch ? normalizeAttachments(patch.attachments || []) : candidate.attachments,
        sourcePath: this.pathFor("due" in patch ? patch.due : candidate.due)
      };
    });

    let message = "Task updated";
    if (rescheduled) message = "Next occurrence " + formatDueDateChip(patch.due);
    else if (patch.completed !== undefined && patch.completed !== task.completed)
      message = patch.completed ? "Task completed" : "Task reopened";
    else if ("due" in patch && patch.due !== task.due)
      message = patch.due ? "Rescheduled to " + formatDueDateChip(patch.due) : "Date removed";
    else if ("project" in patch && patch.project !== task.project)
      message = "Moved to " + (patch.project || "Inbox");
    await this.save(message);
  }

  async updateTaskDueDates(taskIds: string[], due: string): Promise<void> {
    return this.sequential(async () => {
      const normalizedDue = normalizeOptional(due);
      if (!normalizedDue || taskIds.length === 0) {
        return;
      }

      const plan = createTaskDueDateUpdatePlan(this.tasks, taskIds, normalizedDue);
      await this.saveDateChanges(
        plan,
        plan.changedIds.length +
          (plan.changedIds.length === 1 ? " task" : " tasks") +
          " rescheduled to " +
          formatDueDateChip(normalizedDue)
      );
    });
  }

  async moveTask(id: string, due: string, orderedIds: string[], beforeId: string | null): Promise<void> {
    return this.sequential(async () => {
      await this.saveDateChanges(
        createDayMovePlan(this.tasks, id, due, orderedIds, beforeId, this.settings.archivedProjects)
      );
    });
  }

  private async saveDateChanges(plan: TaskDueDateUpdatePlan, message = "Task moved"): Promise<void> {
    if (plan.changedIds.length === 0) {
      return;
    }

    this.tasks = plan.tasks;
    await this.save(message);
  }

  async toggleComplete(id: string): Promise<void> {
    return this.sequential(async () => {
      const task = this.tasks.find((candidate) => candidate.id === id);
      if (!task) {
        return;
      }

      await this.applyTaskUpdate(id, {
        completed: !task.completed,
        completedDate: task.completed ? undefined : todayIso()
      });
    });
  }

  async deleteTask(id: string, options: { includeSubtasks?: boolean } = {}): Promise<void> {
    return this.sequential(async () => {
      const plan = createDeleteTaskPlan(this.tasks, id, options);
      if (!plan) return;
      this.tasks = plan.tasks;
      await this.save(options.includeSubtasks ? "Task and sub-tasks deleted" : "Task deleted");
    });
  }

  async duplicateTask(
    taskId: string,
    options: { includeSubtasks?: boolean } = {}
  ): Promise<BelkiTask | undefined> {
    return this.sequential(async () => {
      const today = todayIso();
      const plan = createDuplicateTaskPlan(this.tasks, taskId, {
        includeSubtasks: options.includeSubtasks,
        today,
        createId,
        sourcePathForDate: () => this.layout.inbox
      });
      if (!plan) {
        return undefined;
      }

      let copiedAttachmentPaths: string[] = [];

      try {
        const attachmentsResult = await copyDuplicateTaskAttachments({
          tasks: plan.tasks,
          attachmentCopyPlans: plan.attachmentCopyPlans,
          copyAttachment: (duplicateTaskId, attachmentPath) =>
            this.copyExistingAttachmentFile(duplicateTaskId, attachmentPath),
          cleanupAttachment: (attachmentPath) => this.deleteCopiedDuplicateAttachment(attachmentPath)
        });
        copiedAttachmentPaths = attachmentsResult.copiedAttachmentPaths;

        this.tasks = attachmentsResult.tasks;
        await this.save(options.includeSubtasks ? "Task and sub-tasks duplicated" : "Task duplicated");
        const duplicatedParent = this.tasks.find((task) => task.id === plan.duplicatedParent.id);
        return duplicatedParent ? cloneTask(duplicatedParent) : cloneTask(plan.duplicatedParent);
      } catch (error) {
        await cleanupCopiedDuplicateAttachments(copiedAttachmentPaths, (attachmentPath) =>
          this.deleteCopiedDuplicateAttachment(attachmentPath)
        );
        throw error;
      }
    });
  }

  async reorderSubTask(taskId: string, targetTaskId: string, placement: "before" | "after"): Promise<void> {
    return this.sequential(async () => {
      if (taskId === targetTaskId) {
        return;
      }

      const dragged = this.tasks.find((candidate) => candidate.id === taskId);
      const target = this.tasks.find((candidate) => candidate.id === targetTaskId);
      if (!dragged || !target || !dragged.parentId || dragged.parentId !== target.parentId) {
        return;
      }

      const siblings = this.tasks
        .filter((candidate) => candidate.parentId === dragged.parentId)
        .sort((a, b) => a.order - b.order);
      const reorderedSiblings = siblings.filter((candidate) => candidate.id !== dragged.id);
      const targetIndex = reorderedSiblings.findIndex((candidate) => candidate.id === target.id);
      if (targetIndex === -1) {
        return;
      }

      reorderedSiblings.splice(placement === "after" ? targetIndex + 1 : targetIndex, 0, dragged);

      const siblingIds = new Set(siblings.map((candidate) => candidate.id));
      const orderedTasks = [...this.tasks].sort((a, b) => a.order - b.order);
      const firstSiblingIndex = orderedTasks.findIndex((candidate) => siblingIds.has(candidate.id));
      const withoutSiblings = orderedTasks.filter((candidate) => !siblingIds.has(candidate.id));
      const insertIndex =
        firstSiblingIndex === -1
          ? withoutSiblings.length
          : Math.min(firstSiblingIndex, withoutSiblings.length);
      withoutSiblings.splice(insertIndex, 0, ...reorderedSiblings);

      this.tasks = withoutSiblings.map((task, order) => ({ ...task, order }));
      await this.save("Sub-task moved");
    });
  }

  async renameProject(oldName: string, newName: string): Promise<void> {
    return this.sequential(async () => {
      this.tasks = this.tasks.map((task) => {
        if (normalizeTaskProject(task.project) !== oldName) return task;
        return { ...task, project: newName };
      });
      await this.save();
    });
  }

  async deleteProject(name: string): Promise<void> {
    return this.sequential(async () => {
      this.tasks = this.tasks.map((task) => {
        if (normalizeTaskProject(task.project) !== name) return task;
        return { ...task, project: undefined };
      });
      await this.save();
    });
  }

  async renameLabel(oldLabel: string, newLabel: string): Promise<void> {
    return this.sequential(async () => {
      const oldNormalized = normalizeLabelName(oldLabel);
      const newNormalized = normalizeLabelName(newLabel);
      if (!oldNormalized || !newNormalized || oldNormalized === newNormalized) {
        return;
      }

      this.tasks = this.tasks.map((task) => {
        if (!task.labels.some((label) => normalizeLabelName(label) === oldNormalized)) {
          return task;
        }

        return {
          ...task,
          labels: dedupeLabels(
            task.labels.map((label) => (normalizeLabelName(label) === oldNormalized ? newNormalized : label))
          )
        };
      });

      await this.save();
    });
  }

  async deleteLabel(label: string): Promise<void> {
    return this.sequential(async () => {
      const normalized = normalizeLabelName(label);
      if (!normalized) {
        return;
      }

      this.tasks = this.tasks.map((task) => {
        if (!task.labels.some((candidate) => normalizeLabelName(candidate) === normalized)) {
          return task;
        }

        return {
          ...task,
          labels: task.labels.filter((candidate) => normalizeLabelName(candidate) !== normalized)
        };
      });

      await this.save();
    });
  }

  async rescheduleOverdueToToday(): Promise<void> {
    const today = todayIso();
    const taskIds = this.tasks
      .filter((task) => !task.completed && task.due && task.due < today)
      .map((task) => task.id);
    await this.updateTaskDueDates(taskIds, today);
  }

  async normalizeLabels(): Promise<void> {
    return this.sequential(async () => {
      this.tasks = this.tasks.map((task) => {
        return {
          ...task,
          labels: dedupeLabels(task.labels)
        };
      });

      await this.save();
    });
  }

  async addAttachmentFromFile(taskId: string, file: File): Promise<string | undefined> {
    const task = this.tasks.find((candidate) => candidate.id === taskId);
    if (!task) {
      return undefined;
    }

    const targetPath = await this.copyAttachmentFile(task.id, file);

    await this.updateTask(task.id, {
      attachments: [...task.attachments, targetPath]
    });

    return targetPath;
  }

  private async copyAttachmentFile(taskId: string, file: File): Promise<string> {
    const folderPath = taskAttachmentFolderPath(this.attachmentsDir, taskId);
    const folderReady = await this.ensureFolder(folderPath);
    if (!folderReady) {
      throw new Error(`Couldn’t use the attachment folder "${folderPath}".`);
    }
    const data = await file.arrayBuffer();
    return this.createUniqueBinaryFile(folderPath, file.name, data);
  }

  private async copyExistingAttachmentFile(taskId: string, attachmentPath: string): Promise<string> {
    const normalizedPath = normalizePath(attachmentPath);
    const sourceFile = this.app.vault.getAbstractFileByPath(normalizedPath);
    if (!(sourceFile instanceof TFile)) {
      throw new Error(`Couldn’t find the attachment "${normalizedPath}" to copy.`);
    }

    const folderPath = taskAttachmentFolderPath(this.attachmentsDir, taskId);
    const folderReady = await this.ensureFolder(folderPath);
    if (!folderReady) {
      throw new Error(`Couldn’t use the attachment folder "${folderPath}".`);
    }

    const filename = normalizedPath.split("/").pop() || sourceFile.name || "attachment";
    const data = await this.app.vault.readBinary(sourceFile);
    return this.createUniqueBinaryFile(folderPath, filename, data);
  }

  private async deleteCopiedDuplicateAttachment(attachmentPath: string): Promise<void> {
    const normalizedPath = normalizePath(attachmentPath);
    const file = this.app.vault.getAbstractFileByPath(normalizedPath);
    if (!file) {
      return;
    }
    if (!(file instanceof TFile)) {
      throw new Error(`Expected an attachment file at "${normalizedPath}".`);
    }

    await this.app.fileManager.trashFile(file);
  }

  async migrateOldTaskFile(): Promise<number> {
    return this.sequential(async () => {
      const file = this.app.vault.getFileByPath(this.filePath);
      if (!file) return 0;
      const imported = parseTaskDocument(await this.app.vault.read(file), file.path).tasks.filter(
        (task) => !this.tasks.some((t) => t.id === task.id)
      );
      if (imported.length) {
        this.tasks = [...this.tasks, ...imported];
        await this.save();
      }
      return imported.length;
    });
  }

  private async ensureParentFolders(path: string): Promise<boolean> {
    const parts = normalizePath(path).split("/");
    parts.pop();

    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const ready = await this.ensureFolder(current);
      if (!ready) {
        return false;
      }
    }

    return true;
  }

  private async ensureFolder(path: string): Promise<boolean> {
    const normalizedPath = normalizePath(path);
    const existing = this.lookupIndexedFolder(normalizedPath);
    if (existing.status === "ready") {
      return true;
    }
    if (existing.status === "wrong-type") {
      return false;
    }

    const parentReady = await this.ensureParentFolders(normalizedPath);
    if (!parentReady) {
      return false;
    }

    const folder = await ensureIndexedPath({
      path: normalizedPath,
      expectedKind: "folder",
      lookup: () => this.lookupIndexedFolder(normalizedPath),
      create: () => this.app.vault.createFolder(normalizedPath),
      isAlreadyExistsError,
      onRetryExhausted: (error) => {
        console.warn("[belki] Folder remained unavailable after waiting for the vault index.", {
          path: normalizedPath,
          retryDelaysMs: VAULT_INDEX_RETRY_DELAYS_MS,
          error
        });
      }
    });
    return folder !== null;
  }

  private lookupIndexedFolder(path: string): IndexedPathLookupResult<TFolder> {
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFolder) {
      return { status: "ready", item: existing };
    }
    if (existing) {
      this.warnWrongType(path, "folder", existing);
      return { status: "wrong-type" };
    }

    return { status: "missing" };
  }

  private async createUniqueBinaryFile(
    folderPath: string,
    filename: string,
    data: ArrayBuffer
  ): Promise<string> {
    const filenameParts = splitAttachmentFilename(filename);

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const targetPath =
        attempt === 0
          ? await this.nextAttachmentPath(folderPath, filename)
          : await this.nextAttachmentPath(
              folderPath,
              retryAttachmentFilename(filenameParts, attempt, Date.now())
            );
      try {
        await this.app.vault.createBinary(targetPath, data);
        return targetPath;
      } catch (error) {
        if (isAlreadyExistsError(error)) {
          continue;
        }

        throw error;
      }
    }

    throw new Error(`Couldn’t create a unique attachment path for "${filename}".`);
  }

  private warnWrongType(path: string, expectedType: "file" | "folder", existing: TAbstractFile): void {
    const key = `${expectedType}:${path}`;
    if (this.warnedStorageIssues.has(key)) {
      return;
    }

    this.warnedStorageIssues.add(key);
    const actualType = existing instanceof TFolder ? "folder" : "file";
    const message = `Expected a ${expectedType} at "${path}", but found a ${actualType}.`;
    new Notice(`${message} Please rename or move the conflicting vault item.`);
    console.warn("[belki] Storage path type mismatch.", {
      path,
      expectedType,
      actualType,
      existing
    });
  }

  private async nextAttachmentPath(folderPath: string, filename: string): Promise<string> {
    const { base, extension } = splitAttachmentFilename(filename);

    let candidate = attachmentPathCandidate(folderPath, filename);
    let index = 2;
    while (this.app.vault.getAbstractFileByPath(candidate)) {
      candidate = numberedAttachmentPathCandidate(folderPath, base, index, extension);
      index += 1;
    }

    return candidate;
  }

  private nextOrder(): number {
    if (this.tasks.length === 0) {
      return 0;
    }

    return Math.max(...this.tasks.map((task) => task.order)) + 1;
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

function normalizeOptional(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}

function normalizeLabels(labels: string[]): string[] {
  return dedupeLabels(labels);
}

function normalizeAttachments(attachments: string[]): string[] {
  return dedupeStrings(attachments.map((attachment) => attachment.trim()).filter(Boolean));
}

function dedupeStrings(values: string[]): string[] {
  return [...new Set(values)];
}

function isAlreadyExistsError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /already exists|EEXIST/i.test(message);
}

function createId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `task-${timestamp}-${random}`;
}

function cloneTask(task: BelkiTask): BelkiTask {
  return {
    ...task,
    labels: [...task.labels],
    attachments: [...task.attachments],
    extraProperties: task.extraProperties.map((property) => ({ ...property }))
  };
}
