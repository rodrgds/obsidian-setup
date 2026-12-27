import { App, Modal, setIcon } from "obsidian";
import { getLabelColor } from "../colors";
import { dedupeLabels, displayLabel, normalizeLabelName } from "../labels";
import { bindSheetDrag } from "./sheetDrag";
import { vaultLabels } from "./taskSuggestions";

export class MobileLabels extends Modal {
  constructor(
    app: App,
    private labels: string[],
    private colors: Record<string, string>,
    private initial: string[],
    private apply: (labels: string[]) => void
  ) {
    super(app);
    this.containerEl.addClass("belki-sheet-container");
    this.modalEl.addClass("belki-task-sheet", "setup-label-sheet");
    this.modalEl.setAttr("aria-label", "Labels");
  }

  onOpen() {
    const { contentEl: body } = this;
    const selected = new Set(this.initial);
    const labels = vaultLabels(this.app, [...selected, ...this.labels]);
    bindSheetDrag(
      this.modalEl,
      () => true,
      () => this.close()
    );
    const grip = this.titleEl.createEl("button", {
      cls: "belki-sheet-grip",
      attr: { type: "button", "aria-label": "Cancel label changes", tabindex: "-1" }
    });
    grip.onclick = () => this.close();
    const header = body.createDiv({ cls: "setup-label-header" });
    header.createEl("strong", { text: "Labels" });
    const done = header.createEl("button", { text: "Done", attr: { type: "button" } });
    done.onclick = () => {
      this.close();
      this.apply([...selected]);
    };
    const field = body.createDiv({ cls: "setup-label-search" });
    setIcon(field.createSpan(), "search");
    const input = field.createEl("input", {
      attr: {
        type: "text",
        placeholder: "Find or create a label",
        "aria-label": "Find or create a label",
        autocapitalize: "none",
        autocomplete: "off",
        spellcheck: "false",
        enterkeyhint: "done"
      }
    });
    const list = body.createDiv({ cls: "setup-label-list" });
    const render = () => {
      list.empty();
      const query = normalizeLabelName(input.value);
      const add = (name: string, create = false) => {
        const row = list.createEl("button", { attr: { type: "button" } });
        const mark = row.createSpan({ cls: "setup-label-mark" });
        setIcon(mark, create ? "plus" : "tag");
        mark.style.color = create ? "var(--text-accent)" : getLabelColor(name, this.colors).regular;
        row.createSpan({ text: (create ? "Create " : "") + displayLabel(name) });
        const check = row.createSpan();
        const paint = () => {
          row.setAttr("aria-pressed", String(selected.has(name)));
          check.empty();
          if (selected.has(name)) setIcon(check, "check");
        };
        paint();
        row.onmousedown = (e) => e.preventDefault();
        row.onclick = () => {
          if (selected.has(name)) selected.delete(name);
          else selected.add(name);
          if (create) labels.unshift(name);
          if (!query) return paint();
          input.value = "";
          render();
          list.scrollTop = 0;
        };
      };
      for (const label of labels.filter((l) => l.includes(query)).slice(0, 60)) add(label);
      if (query && !labels.includes(query) && /^[\p{L}\p{N}_/-]+$/u.test(query) && !/^\d+$/.test(query))
        add(query, true);
      if (!list.childElementCount)
        list.createDiv({ text: query ? "Use letters, numbers, /, _ or -" : "Type a name to create a label" });
    };
    input.oninput = () => {
      render();
      list.scrollTop = 0;
    };
    input.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      if (input.value.trim()) list.querySelector("button")?.click();
      else done.click();
    };
    render();
  }
}
