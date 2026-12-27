import { bindSheetDrag } from "./sheetDrag";
import { App, Modal } from "obsidian";
import { AddTaskComposer, type ComposerOptions } from "./AddTaskComposer";

export interface MobileTaskSheetOptions extends Omit<ComposerOptions, "app" | "presentation" | "onCancel" | "defaultProject"> {
  defaultProject?: string;
  onClose(): void;
}

class MobileTaskSheet extends Modal {
  private composer = new AddTaskComposer();
  private cleanup?: () => void;

  constructor(app: App, private options: MobileTaskSheetOptions) {
    super(app);
    this.containerEl.addClass("belki-sheet-container");
    this.modalEl.addClass("belki-root", "belki-task-sheet");
    this.modalEl.setAttribute("aria-label", "Add task");
  }

  onOpen(): void {
    const handle = this.titleEl.createEl("button", {
      cls: "belki-sheet-grip",
      attr: { type: "button", "aria-label": "Dismiss quick add", tabindex: "-1" }
    });
    handle.onclick = () => this.close();
    bindSheetDrag(this.modalEl, () => !this.composer.dismissPicker(), () => this.close());

    const viewport = this.containerEl.ownerDocument.defaultView?.visualViewport;
    const updateViewport = () => {
      if (!viewport) return;
      const hidden = this.containerEl.ownerDocument.documentElement.clientHeight - viewport.height - viewport.offsetTop;
      this.containerEl.setCssProps({ "--sheet-obscured": Math.max(0, hidden) + "px" });
    };
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);

    const dispose = this.composer.render(this.contentEl, {
      ...this.options,
      app: this.app,
      presentation: "mobile-sheet",
      defaultProject: this.options.defaultProject ?? "",
      onCancel: () => this.close(),
      onSubmit: async input => {
        await this.options.onSubmit(input);
        this.close();
      }
    });
    this.cleanup = () => {
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      dispose();
    };
    this.focus();
  }

  focus(): void {
    this.composer.focus({ preventScroll: true });
  }

  onHistoryBack(): void {
    if (!this.composer.dismissPicker()) super.onHistoryBack();
  }

  onClose(): void {
    this.cleanup?.();
    this.options.onClose();
  }
}

export function openMobileTaskSheet(app: App, options: MobileTaskSheetOptions): { close(): void; focus(): void } {
  const sheet = new MobileTaskSheet(app, options);
  sheet.open();
  return sheet;
}
