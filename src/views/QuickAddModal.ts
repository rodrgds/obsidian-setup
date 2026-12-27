import type { BelkiSettings } from "../settings";
import { taskSuggestions } from "./taskSuggestions";
import { attachWikilinkAutocomplete } from "./wikilinkAutocomplete";
import { getRepeatLabel } from "../repeatUtils";
import { App, Modal } from "obsidian";
import { formatDueDateChip } from "../dateUtils";
import { displayLabel } from "../labels";
import { TitleDate } from "../naturalDate";
import { normalizeTaskProject } from "../projects";
import type { CreateTaskInput } from "../types";
import {
  removeTitleLabel,
  removeTitleProject,
  resolveTaskTitle
} from "./quickAddAutocomplete";
import { createBelkiButton } from "../ui";

export class QuickAddModal extends Modal {
  private closeTitleLinks?: () => void;
  private closeDropdown?: () => void;

  constructor(
    app: App,
    private labels: string[],
    private projects: string[],
    private settings: BelkiSettings,
    private onSubmit: (input: CreateTaskInput) => Promise<void>,
    private defaultDue?: string
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-quick-add-modal");

    this.modalEl.addClass("setup-task-dialog");
    this.setTitle("Add task");
    const input = contentEl.createEl("input", {
      cls: "belki-quick-add-input",
      attr: {
        type: "text",
        "aria-label": "Task title",
        placeholder: "Call Alex tomorrow #Personal @home",
        enterkeyhint: "done"
      }
    });
    this.closeTitleLinks = attachWikilinkAutocomplete(input, this.app);
    this.closeDropdown = taskSuggestions(input, this.app, this.labels, this.projects, this.settings);
    const chips = contentEl.createDiv({ cls: "belki-quick-preview", attr: { "aria-live": "polite" } });
    const error = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    const actions = contentEl.createDiv({ cls: "belki-quick-add-actions" });
    createBelkiButton(actions, { text: "Cancel" }).onclick = () => this.close();
    const addButton = createBelkiButton(actions, { text: "Add task", variant: "primary" });

    let saving = false;
    const date = new TitleDate();
    const read = () => {
      const parsed = resolveTaskTitle(input.value, date, this.projects);
      return { ...parsed, due: parsed.due ?? this.defaultDue };
    };
    const chip = (text: string, clear: () => void) => {
      const button = chips.createEl("button", {
        cls: "belki-quick-date",
        text: text + " ×",
        attr: { type: "button", "aria-label": "Remove " + text }
      });
      button.onclick = () => {
        clear();
        preview();
        input.focus();
      };
    };
    const preview = () => {
      const { title, due, repeat, project, labels } = read();
      addButton.disabled = saving || !title;
      chips.empty();
      if (due) chip(formatDueDateChip(due), () => { this.defaultDue = undefined; date.pick(""); });
      if (repeat) chip(getRepeatLabel(repeat), () => { this.defaultDue = undefined; date.pick(""); });
      if (project) chip("#" + project, () => { input.value = removeTitleProject(input.value); });
      for (const label of labels) {
        chip(displayLabel(label), () => { input.value = removeTitleLabel(input.value, label); });
      }
    };
    const submit = async () => {
      const { title, due, repeat, project, labels } = read();
      if (!title || saving) return;
      error.empty();
      saving = true;
      addButton.disabled = true;
      try {
        await this.onSubmit({ title, due: due || undefined, repeat, project: normalizeTaskProject(project), labels });
        this.close();
      } catch {
        error.setText("Couldn’t add this task. Try again.");
        input.focus();
      } finally {
        saving = false;
        if (input.isConnected) preview();
      }
    };

    addButton.onclick = () => void submit();
    input.addEventListener("input", preview);
    input.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        this.close();
      } else if (event.key === "Enter") {
        event.preventDefault();
        void submit();
      }
    });
    preview();
    input.focus();
  }

  onClose(): void {
    this.closeTitleLinks?.();
    this.closeDropdown?.();
  }
}
