import { App, Modal, Notice } from "obsidian";
import { RepeatFrequency, RepeatRule } from "../types";
import { getRepeatLabel, getRepeatWeekdays, normalizeRepeatRule } from "../repeatUtils";
import { createBelkiActionRow, createBelkiButton } from "../ui";
import { createBelkiIcon } from "../ui/components/BelkiIcon";

const FREQ_LABELS: Record<RepeatFrequency, string> = {
  daily: "Day",
  weekly: "Week",
  weekdays: "Weekday",
  monthly: "Month",
  yearly: "Year"
};

const DISPLAY_DAYS = [
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
  { label: "Sun", value: 0 },
];

export class CustomRepeatModal extends Modal {
  private draft: RepeatRule;
  private onSave: (rule: RepeatRule) => void;

  constructor(app: App, current: RepeatRule | undefined, onSave: (rule: RepeatRule) => void) {
    super(app);
    this.onSave = onSave;
    this.draft = current
      ? normalizeRepeatRule(current)
      : { frequency: "weekly", interval: 1, mode: "scheduledDate", ends: "never" };
  }

  onOpen(): void {
    this.titleEl.setText("Custom repeat");
    this.modalEl.addClass("belki-custom-repeat-modal", "setup-task-dialog");
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    // Based on
    this.renderSection(contentEl, "Based on");
    const modeWrap = contentEl.createDiv({ cls: "belki-repeat-radio-group" });
    this.renderRadio(modeWrap, "repeat-mode", "Scheduled date", this.draft.mode === "scheduledDate", () => {
      this.draft.mode = "scheduledDate";
      this.render();
    });
    this.renderRadio(modeWrap, "repeat-mode", "Completed date", this.draft.mode === "completedDate", () => {
      this.draft.mode = "completedDate";
      this.clearWeekdays();
      this.render();
    });

    // Every
    this.renderSection(contentEl, "Every");
    const everyRow = contentEl.createDiv({ cls: "belki-repeat-every-row" });
    const intervalInput = everyRow.createEl("input", {
      cls: "belki-repeat-interval-input",
      attr: { type: "number", "aria-label": "Repeat interval", min: "1", step: "1", value: String(this.draft.interval) }
    });
    intervalInput.addEventListener("input", () => {
      const v = parseInt(intervalInput.value);
      if (v >= 1 && Number.isInteger(v)) {
        this.draft.interval = v;
        previewLabel.setText(getRepeatLabel(this.draft));
      }
    });
    intervalInput.addEventListener("blur", () => {
      const v = parseInt(intervalInput.value);
      this.draft.interval = (v >= 1 && Number.isInteger(v)) ? v : 1;
      intervalInput.value = String(this.draft.interval);
      previewLabel.setText(getRepeatLabel(this.draft));
    });

    const freqSelect = everyRow.createEl("select", { cls: "belki-repeat-freq-select", attr: { "aria-label": "Frequency" } });
    const freqs: RepeatFrequency[] = ["daily", "weekly", "weekdays", "monthly", "yearly"];
    for (const f of freqs) {
      freqSelect.createEl("option", { value: f, text: FREQ_LABELS[f] });
    }
    freqSelect.value = this.draft.frequency;
    freqSelect.addEventListener("change", () => {
      this.draft.frequency = freqSelect.value as RepeatFrequency;
      delete this.draft.dayOfMonth;
      delete this.draft.month;
      if (this.draft.frequency !== "weekly") {
        this.clearWeekdays();
      }
      this.render();
      this.contentEl.querySelector("select")?.focus();
    });

    // On (weekday selector) — only for weekly + scheduledDate
    if (this.draft.frequency === "weekly" && this.draft.mode === "scheduledDate") {
      this.renderSection(contentEl, "On");
      const dayRow = contentEl.createDiv({ cls: "belki-repeat-day-row" });
      const selectedWeekdays = getRepeatWeekdays(this.draft);
      for (const { label, value } of DISPLAY_DAYS) {
        const btn = dayRow.createEl("button", {
          cls: "belki-repeat-day-btn",
          text: label,
          attr: { type: "button", "aria-pressed": String(selectedWeekdays.includes(value)) }
        });
        btn.toggleClass("is-active", selectedWeekdays.includes(value));
        btn.addEventListener("click", () => {
          const current = getRepeatWeekdays(this.draft);
          const next = current.includes(value)
            ? current.filter((weekday) => weekday !== value)
            : [...current, value];
          this.setWeekdays(next);
          btn.toggleClass("is-active", next.includes(value));
          btn.setAttribute("aria-pressed", String(next.includes(value)));
          saveBtn.disabled = next.length === 0;
          previewLabel.setText(getRepeatLabel(this.draft));
        });
      }
    }

    // Ends
    this.renderSection(contentEl, "Ends");
    const endsWrap = contentEl.createDiv({ cls: "belki-repeat-radio-group" });

    this.renderRadio(endsWrap, "repeat-end", "Never", this.draft.ends === "never", () => {
      this.draft.ends = "never";
      this.draft.endsDate = undefined;
      this.draft.endsCount = undefined;
      this.render();
    });

    const onDateRow = endsWrap.createDiv({ cls: "belki-repeat-ends-row" });
    this.renderRadio(onDateRow, "repeat-end", "On date", this.draft.ends === "onDate", () => {
      this.draft.ends = "onDate";
      this.draft.endsCount = undefined;
      this.render();
    });
    if (this.draft.ends === "onDate") {
      const dateInput = onDateRow.createEl("input", {
        cls: "belki-repeat-ends-date",
        attr: { type: "date", "aria-label": "End date", value: this.draft.endsDate || "" }
      });
      dateInput.addEventListener("change", () => {
        this.draft.endsDate = dateInput.value || undefined;
      });
    }

    const afterRow = endsWrap.createDiv({ cls: "belki-repeat-ends-row" });
    this.renderRadio(afterRow, "repeat-end", "After", this.draft.ends === "afterOccurrences", () => {
      this.draft.ends = "afterOccurrences";
      this.draft.endsCount ??= 1;
      this.draft.endsDate = undefined;
      this.render();
    });
    if (this.draft.ends === "afterOccurrences") {
      const countInput = afterRow.createEl("input", {
        cls: "belki-repeat-ends-count",
        attr: { type: "number", "aria-label": "Number of occurrences", min: "1", step: "1", value: String(this.draft.endsCount || 1) }
      });
      countInput.addEventListener("input", () => {
        this.draft.endsCount = countInput.validity.valid && countInput.value ? countInput.valueAsNumber : undefined;
      });
      afterRow.createSpan({ cls: "belki-repeat-ends-label", text: "occurrences" });
    }

    // Preview
    const preview = contentEl.createDiv({ cls: "belki-repeat-preview", attr: { "aria-live": "polite" } });
    createBelkiIcon(preview, "recurring", { className: "belki-chip-icon" });
    const previewLabel = preview.createSpan({ text: getRepeatLabel(this.draft) });

    // Actions
    const actions = createBelkiActionRow(contentEl, { className: "belki-repeat-modal-actions" });
    const cancelBtn = createBelkiButton(actions, { text: "Cancel" });
    const saveBtn = createBelkiButton(actions, { text: "Save", variant: "primary" });
    const requiresWeekdays = this.requiresWeekdays();
    saveBtn.toggleAttribute("disabled", requiresWeekdays && getRepeatWeekdays(this.draft).length === 0);

    cancelBtn.addEventListener("click", () => this.close());
    saveBtn.addEventListener("click", () => {
      if (this.requiresWeekdays() && getRepeatWeekdays(this.draft).length === 0) {
        new Notice("Choose at least one weekday.");
        return;
      }

      if (this.draft.ends === "onDate" && !this.draft.endsDate) {
        new Notice("Choose an end date.");
        return;
      }
      if (this.draft.ends === "afterOccurrences" && !this.draft.endsCount) {
        new Notice("Enter a positive occurrence count.");
        return;
      }

      const v = parseInt(intervalInput.value);
      this.draft.interval = (v >= 1 && Number.isInteger(v)) ? v : 1;
      this.onSave(normalizeRepeatRule(this.draft));
      this.close();
    });
  }

  private renderSection(parent: HTMLElement, title: string): void {
    parent.createEl("h3", { cls: "belki-repeat-section-title", text: title });
  }

  private renderRadio(parent: HTMLElement, name: "repeat-mode" | "repeat-end", label: string, checked: boolean, onClick: () => void): HTMLElement {
    const row = parent.createEl("label", { cls: `belki-repeat-radio-row${checked ? " is-checked" : ""}` });
    const radio = row.createEl("input", { attr: { type: "radio", name } });
    radio.checked = checked;
    row.createSpan({ text: label });
    radio.addEventListener("change", () => {
      onClick();
      this.contentEl.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.focus();
    });
    return row;
  }

  private requiresWeekdays(): boolean {
    return this.draft.frequency === "weekly" && this.draft.mode === "scheduledDate";
  }

  private clearWeekdays(): void {
    delete this.draft.weekday;
    delete this.draft.weekdays;
  }

  private setWeekdays(values: number[]): void {
    const weekdays = DISPLAY_DAYS
      .map(({ value }) => value)
      .filter((value) => values.includes(value));

    if (weekdays.length === 0) {
      this.clearWeekdays();
      return;
    }

    this.draft.weekdays = weekdays;
    this.draft.weekday = weekdays[0];
  }
}
