import { App, Modal } from "obsidian";
import { formatDueDateChip } from "../dateUtils";
import { TitleDate } from "../naturalDate";

export class QuickAddModal extends Modal {
  private isSubmitting = false;

  constructor(
    app: App,
    private onSubmit: (title: string, due?: string) => Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-quick-add-modal");

    contentEl.createEl("h2", { text: "Quick add task" });
    contentEl.createEl("p", {
      cls: "belki-quick-add-desc",
      text: "Add to Inbox. Try “Call Alex tomorrow”."
    });

    const input = contentEl.createEl("input", {
      cls: "belki-quick-add-input",
      attr: {
        type: "text",
        placeholder: "Task title"
      }
    });

    const titleDate = new TitleDate();
    const dateButton = contentEl.createEl("button", {
      cls: "belki-quick-date",
      attr: { type: "button", "aria-live": "polite" }
    });
    const preview = () => {
      const { due } = titleDate.resolve(input.value.trim());
      dateButton.hidden = !due;
      dateButton.setText(due ? formatDueDateChip(due) + " ×" : "");
      dateButton.setAttr("aria-label", `Due ${formatDueDateChip(due)}. Clear date and keep the original title`);
    };
    dateButton.onclick = () => {
      titleDate.pick("");
      preview();
      input.focus();
    };
    input.addEventListener("input", preview);
    preview();

    const actions = contentEl.createDiv({ cls: "belki-quick-add-actions" });
    actions
      .createEl("button", {
        cls: "belki-button",
        text: "Cancel",
        attr: { type: "button" }
      })
      .addEventListener("click", () => this.close());

    const addButton = actions.createEl("button", {
      cls: "belki-button belki-button-primary",
      text: "Add task",
      attr: { type: "button" }
    });

    const submit = async () => {
      const { title, due } = titleDate.resolve(input.value.trim());
      if (!title || this.isSubmitting) {
        return;
      }

      this.isSubmitting = true;
      addButton.disabled = true;
      try {
        await this.onSubmit(title, due || undefined);
        this.close();
      } finally {
        this.isSubmitting = false;
        addButton.disabled = false;
      }
    };

    addButton.addEventListener("click", () => {
      void submit();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.close();
        return;
      }

      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        void submit();
      }
    });

    input.focus();
  }
}
