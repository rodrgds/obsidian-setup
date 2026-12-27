import type { App } from "obsidian";
import { Modal } from "obsidian";
import { BELKI_COLOR_PALETTE, getProjectColor } from "../../colors";
import { isReservedInboxProject, normalizeTaskProject } from "../../projects";
import { createBelkiIcon } from "../../ui/components/BelkiIcon";
import { createBelkiButton } from "../../ui";

export interface CreateProjectResult {
  name: string;
  colorOverride?: string;
}

export class RenameProjectModal extends Modal {
  constructor(
    app: App,
    private currentName: string,
    private existingProjects: string[],
    private onSubmit: (newName: string) => Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-project-rename-modal");
    this.modalEl.addClass("setup-task-dialog");
    this.setTitle("Rename project");

    const input = contentEl.createEl("input", {
      cls: "belki-label-prompt-input",
      attr: { type: "text", "aria-label": "Project name", enterkeyhint: "done", value: this.currentName }
    });

    const errorEl = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    input.addEventListener("input", () => errorEl.empty());

    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });
    createBelkiButton(actions, { text: "Cancel" })
      .addEventListener("click", () => this.close());

    const submitButton = createBelkiButton(actions, { text: "Rename", variant: "primary" });

    const submit = () => {
      if (submitButton.disabled) return;
      const newName = input.value.trim();
      if (!newName) { errorEl.setText("Project name cannot be empty."); return; }
      if (newName === this.currentName) { this.close(); return; }
      if (this.existingProjects.some((p) => p.toLowerCase() === newName.toLowerCase())) {
        errorEl.setText("A project with that name already exists.");
        return;
      }
      submitButton.disabled = true;
      void this.onSubmit(newName).then(() => this.close(), () => {
        submitButton.disabled = false;
        errorEl.setText("Couldn’t rename this project. Try again.");
        input.focus();
      });
    };

    submitButton.addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); submit(); }
    });
    input.focus();
    input.select();
  }
}

export class DeleteProjectModal extends Modal {
  constructor(
    app: App,
    private projectName: string,
    private taskCount: number,
    private onConfirm: () => Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-project-delete-modal");
    this.modalEl.addClass("setup-task-dialog");
    this.setTitle("Delete project?");
    contentEl.createEl("p", { cls: "setup-dialog-subject", text: this.projectName });

    const desc = this.taskCount > 0
      ? `${this.taskCount} task${this.taskCount === 1 ? "" : "s"} will move to Inbox.`
      : "This project has no tasks.";
    contentEl.createEl("p", { text: desc, cls: "belki-modal-desc" });

    const error = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });
    const cancel = createBelkiButton(actions, { text: "Cancel" });
    cancel.onclick = () => this.close();
    const remove = createBelkiButton(actions, { text: "Delete project", variant: "destructive" });
    remove.onclick = async () => {
      remove.disabled = true;
      try {
        await this.onConfirm();
        this.close();
      } catch {
        error.setText("Couldn’t delete this project. Try again.");
        remove.disabled = false;
        cancel.focus();
      }
    };
    cancel.focus();
  }
}

export class CreateProjectModal extends Modal {
  private selectedColor: string | null = null;

  constructor(
    app: App,
    private existingProjects: string[],
    private onSubmit: (project: CreateProjectResult) => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-project-rename-modal");
    contentEl.addClass("belki-project-create-modal");
    this.modalEl.addClass("setup-task-dialog");
    this.setTitle("New project");

    const input = contentEl.createEl("input", {
      cls: "belki-label-prompt-input",
      attr: { type: "text", "aria-label": "Project name", enterkeyhint: "done", placeholder: "Project name" }
    });

    const appearance = contentEl.createDiv({ cls: "belki-project-create-appearance" });
    const preview = appearance.createDiv({ cls: "belki-project-create-preview" });
    const previewChip = preview.createDiv({ cls: "belki-project-create-preview-chip" });
    const previewDot = previewChip.createSpan({ cls: "belki-project-dot" });
    const previewName = previewChip.createSpan({ cls: "belki-project-create-preview-name" });

    const colorControl = appearance.createDiv({ cls: "belki-project-create-color-control" });

    const autoButton = colorControl.createEl("button", {
      cls: "belki-project-color-auto is-selected",
      attr: { type: "button", "aria-label": "Automatic project color", "aria-pressed": "true" }
    });
    const autoDot = autoButton.createSpan({ cls: "belki-project-color-dot" });
    autoButton.createSpan({ cls: "belki-project-color-auto-text", text: "Auto" });

    const randomButton = colorControl.createEl("button", {
      cls: "belki-project-color-random",
      attr: { type: "button", "aria-label": "Choose another project color" }
    });
    createBelkiIcon(randomButton, "randomize");

    const customColor = colorControl.createEl("label", { cls: "belki-project-color-custom" });
    const customDot = customColor.createSpan({ cls: "belki-project-color-custom-dot" });
    const colorInput = customColor.createEl("input", {
      attr: { type: "color", "aria-label": "Custom project color" }
    });
    customColor.createSpan({ text: "Custom" });

    const selectColor = (color: string | null) => {
      this.selectedColor = color;
      autoButton.toggleClass("is-selected", color === null);
      autoButton.setAttribute("aria-pressed", String(color === null));
      customColor.toggleClass("is-selected", color !== null);
      updatePreview();
    };

    autoButton.addEventListener("click", () => {
      selectColor(null);
    });
    randomButton.addEventListener("click", () => {
      const currentColor = colorInput.value.toLowerCase();
      const candidates = BELKI_COLOR_PALETTE
        .map((color) => color.regular)
        .filter((color) => color.toLowerCase() !== currentColor);
      const nextColor = candidates[Math.floor(Math.random() * candidates.length)] || BELKI_COLOR_PALETTE[0].regular;
      selectColor(nextColor);
    });
    colorInput.addEventListener("input", () => selectColor(colorInput.value));
    colorInput.addEventListener("change", () => selectColor(colorInput.value));

    const updatePreview = () => {
      const previewProjectName = normalizeTaskProject(input.value) || "New project";
      const generatedColor = getProjectColor(previewProjectName, {});
      const previewColor = this.selectedColor
        ? getProjectColor(previewProjectName, { [previewProjectName]: this.selectedColor })
        : generatedColor;
      previewChip.setCssProps({
        "--belki-project-bg": previewColor.light,
        "--belki-project-color": previewColor.regular
      });
      previewDot.setCssStyles({ backgroundColor: previewColor.regular });
      autoDot.setCssStyles({ backgroundColor: generatedColor.regular });
      customColor.setCssProps({ "--belki-custom-color": previewColor.regular });
      customDot.setCssStyles({ backgroundColor: previewColor.regular });
      colorInput.value = this.selectedColor || generatedColor.regular;
      previewName.setText(previewProjectName);
    };

    const errorEl = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    input.addEventListener("input", () => errorEl.empty());

    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });
    createBelkiButton(actions, { text: "Cancel" })
      .addEventListener("click", () => this.close());

    const submitButton = createBelkiButton(actions, { text: "Create", variant: "primary" });

    const submit = () => {
      const name = normalizeTaskProject(input.value);
      if (!name) { errorEl.setText("Project name cannot be empty."); return; }
      if (isReservedInboxProject(name)) { errorEl.setText('"Inbox" is reserved.'); return; }
      if (this.existingProjects.some((p) => p.toLowerCase() === name.toLowerCase())) {
        errorEl.setText("A project with that name already exists.");
        return;
      }
      this.onSubmit({
        name,
        colorOverride: this.selectedColor || undefined
      });
      this.close();
    };

    submitButton.addEventListener("click", submit);
    input.addEventListener("input", () => {
      updatePreview();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); submit(); }
    });
    updatePreview();
    input.focus();
  }
}
