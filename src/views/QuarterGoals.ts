import { App, Modal, Notice, setIcon } from "obsidian";
import { appendGoal, quarterAt, readGoals, toggleGoal } from "../quarters";
import { renderLinkedText } from "./linkedText";

export function quarterPath(quarter = quarterAt(new Date())): string {
  return "quarters/" + quarter + ".md";
}

async function loadQuarter(app: App, path: string): Promise<string> {
  const file = app.vault.getFileByPath(path);
  return file ? app.vault.cachedRead(file) : "";
}

export async function showProgress(app: App, button: HTMLButtonElement): Promise<void> {
  const quarter = quarterAt(new Date());
  const label = quarter.slice(-2) + " goals";
  button.textContent = label;
  try {
    const goals = readGoals(await loadQuarter(app, quarterPath(quarter)));
    if (goals.length) button.textContent = label + " · " + goals.filter(g => g.done).length + "/" + goals.length;
  } catch {
    button.textContent = label + " · unavailable";
  }
}

export class QuarterGoals extends Modal {
  constructor(app: App, private anchor = new Date()) { super(app); }
  private offset = 0;
  private generation = 0;

  onOpen(): void {
    this.modalEl.addClass("setup-task-dialog");
    this.contentEl.addClass("belki-goals");
    void this.draw();
  }

  private async draw(): Promise<void> {
    const generation = ++this.generation;
    const quarter = quarterAt(this.anchor, this.offset);
    const path = quarterPath(quarter);
    this.setTitle("Quarterly goals");
    let source: string;
    try {
      source = await loadQuarter(this.app, path);
    } catch {
      new Notice("Couldn’t read " + path);
      return;
    }
    if (generation !== this.generation) return;
    const body = this.contentEl;
    body.empty();
    const nav = body.createDiv({ cls: "belki-quarter-nav" });
    const step = (direction: number) => {
      const button = nav.createEl("button", { attr: { "aria-label": direction < 0 ? "Previous quarter" : "Next quarter" } });
      setIcon(button, direction < 0 ? "chevron-left" : "chevron-right");
      button.onclick = () => {
        this.offset += direction;
        void this.draw();
      };
    };
    step(-1);
    nav.createEl("strong", { text: quarter.slice(-2) + " " + quarter.slice(0, 4) });
    step(1);

    const list = body.createDiv({ cls: "belki-goal-list" });
    const vault = this.app.vault;
    for (const goal of readGoals(source)) {
      const row = list.createEl("label", { cls: "belki-goal" });
      const check = row.createEl("input", { type: "checkbox" });
      check.checked = goal.done;
      renderLinkedText(goal.text, row.createSpan(), { app: this.app, sourcePath: path });
      check.onchange = async () => {
        check.disabled = true;
        try {
          const file = vault.getFileByPath(path);
          if (!file) throw new Error();
          await vault.process(file, data => toggleGoal(data, goal));
        } catch {
          new Notice("Couldn’t update the goal. Check the latest note and try again.");
        }
        if (generation === this.generation) void this.draw();
      };
    }

    const form = body.createEl("form", { cls: "belki-add-goal" });
    const input = form.createEl("input", { type: "text", placeholder: "New goal", attr: { "aria-label": "New goal" } });
    const submit = form.createEl("button", { text: "Add", cls: "mod-cta", attr: { type: "submit" } });
    submit.disabled = true;
    input.oninput = () => { submit.disabled = !input.value.trim(); };
    form.onsubmit = async event => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text || submit.disabled) return;
      submit.disabled = input.disabled = true;
      try {
        const file = vault.getFileByPath(path);
        if (file) await vault.process(file, data => appendGoal(data, text));
        else {
          if (!vault.getAbstractFileByPath("quarters")) await vault.createFolder("quarters");
          await vault.create(path, appendGoal("", text));
        }
        if (generation === this.generation) void this.draw();
      } catch {
        new Notice("Couldn’t save the goal to " + path);
        submit.disabled = input.disabled = false;
      }
    };
    if (vault.getFileByPath(path)) {
      body.createEl("button", { text: "Open note", cls: "mod-muted" }).onclick = () => {
        this.close();
        void this.app.workspace.openLinkText(path, "", true);
      };
    }
  }
}
