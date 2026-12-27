import { priorityMenu } from "../priorityPicker";
import { getProjectColor } from "../../colors";
import { projectMark } from "../../ui/projectMark";
import type { BelkiSettings } from "../../settings";
import { App, Menu, SuggestModal } from "obsidian";
import { normalizeLabelName } from "../../labels";
import type { BelkiTask, Priority } from "../../types";

class TaskChoices extends SuggestModal<string> {
  constructor(
    app: App,
    title: string,
    private choices: string[],
    private selected: string[],
    private choose: (value: string) => void,
    private labels = false,
    private style?: Pick<BelkiSettings, "projectIcons" | "projectColors">
  ) {
    super(app);
    this.setPlaceholder(title);
  }

  getSuggestions(query: string): string[] {
    const term = this.labels ? normalizeLabelName(query) : query.trim().toLowerCase();
    const matches = this.choices.filter(value => value.toLowerCase().includes(term));
    if (this.labels && term && !matches.includes(term)) matches.push(term);
    return matches;
  }

  renderSuggestion(value: string, el: HTMLElement): void {
    const checked = this.selected.includes(value);
    const label = this.labels ? "@" + value : value;
    if (this.style && value !== "Inbox") {
      projectMark(el.createSpan({ cls: "belki-project-dot" }),
        getProjectColor(value, this.style.projectColors).regular, this.style.projectIcons?.[value]);
      el.appendText(" ");
    }
    el.appendText((checked ? "✓ " : "") + label);
  }

  onChooseSuggestion(value: string): void {
    this.choose(value);
  }
}

interface TaskActions {
  edit(): void;
  complete(): void;
  schedule(): void;
  duplicate(): void;
  remove(): void;
  projects(): string[];
  projectStyle: Pick<BelkiSettings, "projectIcons" | "projectColors">;
  labels(): string[];
  update(patch: Partial<Pick<BelkiTask, "priority" | "project" | "labels">>): void;
}

export function taskContextMenu(app: App, task: BelkiTask, actions: TaskActions): Menu {
  const menu = new Menu().setUseNativeMenu(false);
  const add = (title: string, icon: string, act: () => void) =>
    menu.addItem(item => item.setTitle(title).setIcon(icon).onClick(act));

  add("Edit task", "pencil", actions.edit);
  add(task.completed ? "Reopen" : "Complete", task.completed ? "circle" : "check-circle", actions.complete);
  if (!task.completed) {
    menu.addSeparator();
    add(task.due ? "Reschedule" : "Set date", "calendar", actions.schedule);
    menu.addItem(item => item.setTitle("Set priority").setIcon("flag").onClick(event => {
      const picker = priorityMenu(task.priority, priority => actions.update({ priority }));
      if (event && "clientX" in event) picker.showAtMouseEvent(event);
      else {
        const rect = activeDocument.activeElement?.getBoundingClientRect();
        picker.showAtPosition({ x: rect?.left ?? 0, y: rect?.bottom ?? 0 }, activeDocument);
      }
    }));
    add("Labels", "tag", () => {
      new TaskChoices(app, "Add or remove a label", actions.labels(), task.labels,
        label => actions.update({ labels: task.labels.includes(label)
          ? task.labels.filter(value => value !== label) : [...task.labels, label] }), true).open();
    });
    if (!task.parentId) {
      add("Move to project", "folder-input", () => {
        new TaskChoices(app, "Move to project", ["Inbox", ...actions.projects()], [task.project || "Inbox"],
          project => actions.update({ project: project === "Inbox" ? undefined : project }), false, actions.projectStyle).open();
      });
    }
  }
  menu.addSeparator();
  if (!task.parentId) add("Duplicate task", "copy", actions.duplicate);
  menu.addItem(item => item.setTitle("Delete task").setIcon("trash-2").setWarning(true).onClick(actions.remove));
  return menu;
}
