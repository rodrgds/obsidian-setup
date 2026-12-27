import { Notice } from "obsidian";

let active: Notice | undefined;

export function offerUndo(message: string, restore: () => Promise<void> | void) {
  active?.hide();
  const fragment = document.createDocumentFragment();
  const content = fragment.createDiv({ cls: "setup-undo" });
  content.createSpan({ text: message });
  const button = content.createEl("button", { text: "Undo", attr: { type: "button" } });
  const notice = (active = new Notice(fragment, 7000));
  const dismiss = () => {
    if (active === notice) active = undefined;
    button.onclick = null;
    notice.hide();
  };
  const timer = window.setTimeout(dismiss, 7000);
  button.onclick = async (event) => {
    event.stopPropagation();
    if (button.disabled || active !== notice) return;
    button.disabled = true;
    window.clearTimeout(timer);
    dismiss();
    try {
      await restore();
    } catch {
      new Notice("Couldn’t undo. Check the latest version of the task.");
    }
  };
}
