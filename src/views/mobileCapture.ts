import { Plugin, setIcon } from "obsidian";
import { TaskBoardView } from "./TaskBoardView";
import { startTaskDrag } from "./tasks/taskDrag";

export function installMobileCapture(host: Plugin, add: () => void, hideRight: () => boolean) {
  const { workspace } = host.app;
  const button = document.body.createEl("button", {
    cls: "setup-capture-task",
    attr: { type: "button", "aria-label": "Add task", title: "Add task or drag to a day" }
  });
  setIcon(button, "list-plus");
  const syncPanels = () => {
    if (hideRight() && !workspace.rightSplit.collapsed) workspace.rightSplit.collapse();
    button.hidden = !workspace.leftSplit.collapsed || !workspace.rightSplit.collapsed;
  };
  host.registerEvent(workspace.on("layout-change", syncPanels));
  host.registerEvent(workspace.on("active-leaf-change", syncPanels));
  syncPanels();

  let cancel: (() => void) | undefined;
  host.register(() => {
    cancel?.();
    button.remove();
  });
  button.onclick = add;
  button.oncontextmenu = event => event.preventDefault();
  button.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    const board = workspace.getActiveViewOfType(TaskBoardView);
    if (!board || !board.containerEl.querySelector(".belki-main")) return;
    cancel?.();
    cancel = startTaskDrag(event, board.containerEl, button, null, async target => {
      board.openContextualTaskComposer("due" in target ? { defaultDue: target.due } : { defaultProject: target.project });
    }).cancel;
  };
}
