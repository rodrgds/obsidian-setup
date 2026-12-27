import { taskSuggestions } from "./taskSuggestions";
import { App, Notice, Platform } from "obsidian";
import { CreateTaskInput, PRIORITIES, Priority } from "../types";
import { TitleDate } from "../naturalDate";
import {
  getPriorityColor,
  getPriorityDisplayLabel,
  getPriorityDropdownLabel,
  hasVisiblePriority
} from "../priority";
import { attachWikilinkAutocomplete } from "./wikilinkAutocomplete";
import { removeTitleLabel, resolveTaskTitle } from "./quickAddAutocomplete";
import { createBelkiActionRow, createBelkiButton } from "../ui";
import { createBelkiIcon } from "../ui/components/BelkiIcon";
import { renderComposerAttachments } from "./composer/ComposerAttachments";
import { renderComposerDateRepeat } from "./composer/ComposerDateRepeat";
import type { ComposerDateRepeatController } from "./composer/ComposerDateRepeat";
import { renderComposerLabels } from "./composer/ComposerLabels";
import type { ComposerLabelsController } from "./composer/ComposerLabels";
import { renderComposerProjects } from "./composer/ComposerProjects";
import type { ComposerProjectsController } from "./composer/ComposerProjects";

export interface ComposerOptions {
  app: App;
  projects: string[];
  labels: string[];
  labelColors: Record<string, string>;
  projectColors: Record<string, string>;
  projectIcons?: Record<string, string>;
  defaultProject: string;
  defaultDue?: string;
  onCancel: () => void;
  onEnsureLabel: (label: string) => void;
  onSubmit: (input: CreateTaskInput) => Promise<void>;
  presentation?: "default" | "floating" | "mobile-sheet";
}

export class AddTaskComposer {
  private titleInput?: HTMLTextAreaElement;
  dismissPicker = () => false;

  render(parent: HTMLElement, options: ComposerOptions): () => void {
    const form = parent.createEl("form", { cls: "belki-composer" });
    const isMobileSheet = options.presentation === "mobile-sheet";
    form.toggleClass("is-floating", options.presentation === "floating");

    this.titleInput = form.createEl("textarea", {
      cls: "belki-composer-title",
      attr: {
        placeholder: isMobileSheet ? "Task name" : "Call Alex tomorrow #Personal @home",
        enterkeyhint: "send",
        "aria-label": "Task title",
        rows: "1"
      }
    });
    const resizeTitleInput = () => {
      if (!this.titleInput) return;
      const ownerWindow = this.titleInput.ownerDocument.defaultView || window;
      const styles = ownerWindow.getComputedStyle(this.titleInput);
      const lineHeight = Number.parseFloat(styles.lineHeight) || 22;
      const paddingY =
        (Number.parseFloat(styles.paddingTop) || 0) +
        (Number.parseFloat(styles.paddingBottom) || 0);
      const maxHeight = Math.ceil(lineHeight * 2 + paddingY);
      this.titleInput.setCssStyles({
        height: "auto",
        overflowY: "hidden"
      });
      this.titleInput.setCssStyles({
        height: `${Math.min(this.titleInput.scrollHeight, maxHeight)}px`,
        overflowY: this.titleInput.scrollHeight > maxHeight ? "auto" : "hidden"
      });
    };
    this.titleInput.addEventListener("input", resizeTitleInput);
    resizeTitleInput();

    const descriptionInput = form.createEl("textarea", {
      cls: "belki-composer-description",
      attr: {
        placeholder: "Description"
      }
    });

    if (isMobileSheet) {
      descriptionInput.hidden = true;
      descriptionInput.setAttribute("aria-label", "Description");
      const toggle = form.createEl("button", {
        cls: "belki-sheet-description",
        attr: { type: "button", "aria-label": "Description", "aria-expanded": "false" }
      });
      createBelkiIcon(toggle, "align-left", { size: 20 });
      toggle.onclick = () => {
        descriptionInput.hidden = !descriptionInput.hidden;
        toggle.setAttribute("aria-expanded", String(!descriptionInput.hidden));
        if (descriptionInput.hidden) this.focus({ preventScroll: true });
        else descriptionInput.focus({ preventScroll: true });
      };
      descriptionInput.oninput = () => toggle.toggleClass("has-content", !!descriptionInput.value);
    }

    const closeTitleLinks = attachWikilinkAutocomplete(this.titleInput, options.app);
    const closeWikilinkDropdown = attachWikilinkAutocomplete(descriptionInput, options.app);
    const closeQuickAddDropdown = taskSuggestions(this.titleInput, options.app, options.labels, options.projects, options);
    this.titleInput.addEventListener("keydown", (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.key !== "Enter" ||
        event.shiftKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }

      event.preventDefault();
      form.requestSubmit();
    });

    const chipRow = form.createDiv({ cls: "belki-composer-chip-row" });
    const dueDateWrap = chipRow.createDiv({ cls: "belki-date-picker-wrap" });
    const repeatChipWrap = chipRow.createDiv({ cls: "belki-repeat-chip-wrap" });

    const priorityWrap = chipRow.createDiv({ cls: "belki-chip-select-wrap" });
    createIcon(priorityWrap, "priority");
    const priorityIndicator = priorityWrap.createSpan({ cls: "belki-priority-indicator" });
    const priorityDisplay = priorityWrap.createSpan({ cls: "belki-priority-display" });
    const prioritySelect = priorityWrap.createEl("select", {
      cls: "belki-chip-select",
      attr: {
        "aria-label": "Priority"
      }
    });
    for (const priority of PRIORITIES.filter((priority) => priority !== "none")) {
      prioritySelect.createEl("option", {
        text: getPriorityDropdownLabel(priority),
        value: priority
      });
    }
    prioritySelect.value = "P4";
    const updatePriorityStyle = () => {
      const priority = prioritySelect.value as Priority;
      const color = getPriorityColor(priority);
      priorityWrap.setCssProps({
        "--belki-priority-text": color.color,
        "--belki-priority-bg": color.light,
        "--belki-priority-border": color.color
      });
      priorityWrap.toggleClass("has-priority", hasVisiblePriority(priority));
      priorityIndicator.setCssStyles({ backgroundColor: color.color });
      priorityDisplay.setText(getPriorityDisplayLabel(priority));
    };
    prioritySelect.addEventListener("change", updatePriorityStyle);
    updatePriorityStyle();

    const attachments = renderComposerAttachments({ chipRow, form });
    const preferredSide = isMobileSheet ? "above" : "below";
    const useFixedPopovers = options.presentation === "floating" || isMobileSheet;
    let activePopover: HTMLElement | undefined;
    let detachOutsideListener = () => undefined;
    let dateRepeat: ComposerDateRepeatController = {
      close: () => undefined,
      isOpen: () => false,
      getSelectedDue: () => "",
      updateTitleDue: () => undefined,
      getSelectedDeadline: () => "",
      getSelectedRepeat: () => undefined
    };
    let labels: ComposerLabelsController = {
      close: () => undefined,
      isOpen: () => false,
      getSelectedLabels: () => [],
      updateTitleLabels: () => undefined
    };
    let projects: ComposerProjectsController = {
      close: () => undefined,
      isOpen: () => false,
      getSelectedProject: () => undefined,
      updateTitleProject: () => undefined,
      remove: () => undefined
    };

    const clearOutsideListener = () => {
      activePopover = undefined;
      detachOutsideListener();
      detachOutsideListener = () => undefined;
    };

    const closePanels = () => {
      labels.close();
      dateRepeat.close();
    };

    const closeComposerPopovers = () => {
      closePanels();
      projects.close();
      clearOutsideListener();
    };

    const watchLocalPopover = (
      wrapper: HTMLElement,
      popover: HTMLElement,
      options: LocalPopoverOptions = {}
    ) => {
      clearOutsideListener();
      activePopover = popover;
      const restoreFixedPopover = moveFixedPopoverToHost(wrapper, popover, options);
      alignLocalPopover(wrapper, popover, options);
      const ownerDocument = wrapper.ownerDocument;
      const handleOutsideClick = (event: PointerEvent) => {
        if (
          event.target instanceof Node &&
          (wrapper.contains(event.target) || popover.contains(event.target))
        ) {
          return;
        }

        closeComposerPopovers();
      };

      const ownerWindow = ownerDocument.defaultView || window;
      const escape = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        closeComposerPopovers();
        getPopoverAnchor(wrapper).focus({ preventScroll: true });
      };
      ownerDocument.addEventListener("pointerdown", handleOutsideClick, true);
      ownerWindow.addEventListener("keydown", escape, true);
      detachOutsideListener = () => {
        ownerDocument.removeEventListener("pointerdown", handleOutsideClick, true);
        ownerWindow.removeEventListener("keydown", escape, true);
        restoreFixedPopover();
      };
    };

    labels = renderComposerLabels({
      mobileApp: isMobileSheet ? options.app : undefined,
      chipRow,
      form,
      labels: options.labels,
      labelColors: options.labelColors,
      closePopovers: closeComposerPopovers,
      onRemoveTitleLabel: label => {
        const input = this.titleInput;
        if (!input) return;
        input.value = removeTitleLabel(input.value, label);
        input.dispatchEvent(new Event("input"));
        if (!labels.isOpen()) input.focus({ preventScroll: true });
      },
      watchPopover: (wrapper, popover) => {
        watchLocalPopover(wrapper, popover, {
          preferredSide,
          useFixed: useFixedPopovers
        });
      }
    });
    const deadlineWrap = chipRow.createDiv({ cls: "belki-composer-deadline-wrap" });
    const titleDate = new TitleDate();
    dateRepeat = renderComposerDateRepeat({
      app: options.app,
      dueDateWrap,
      repeatChipWrap,
      deadlineWrap,
      defaultDue: options.defaultDue,
      onPickDue: (value) => titleDate.pick(value),
      popoverSide: preferredSide,
      closePopovers: closeComposerPopovers,
      clearOutsideListener,
      watchPopover: (wrapper, popover, popoverOptions) => {
        watchLocalPopover(wrapper, popover, {
          ...popoverOptions,
          useFixed: useFixedPopovers
        });
      }
    });

    const readTitle = () => {
      const parsed = resolveTaskTitle(this.titleInput?.value || "", titleDate, options.projects);
      dateRepeat.updateTitleDue(parsed.due, parsed.repeat);
      labels.updateTitleLabels(parsed.labels);
      projects.updateTitleProject(parsed.project);
      return parsed.title;
    };

    const footer = form.createDiv({ cls: "belki-composer-footer" });
    if (isMobileSheet) footer.appendChild(chipRow);
    const projectPopoverSide = options.presentation === "floating" ? "below" : "above";
    projects = renderComposerProjects({
      footer: isMobileSheet ? chipRow : footer,
      projects: options.projects,
      projectColors: options.projectColors,
      projectIcons: options.projectIcons,
      defaultProject: options.defaultProject,
      closePopovers: closeComposerPopovers,
      clearOutsideListener,
      watchPopover: (wrapper, popover, popoverOptions) => {
        watchLocalPopover(wrapper, popover, {
          ...popoverOptions,
          preferredSide: projectPopoverSide,
          useFixed: useFixedPopovers
        });
      }
    });

    const hasOpenComposerPopover = () =>
      labels.isOpen() ||
      dateRepeat.isOpen() ||
      projects.isOpen();

    this.dismissPicker = () => {
      if (!hasOpenComposerPopover() && !activePopover) return false;
      closeComposerPopovers();
      return true;
    };
    form.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.isComposing && !event.defaultPrevented) {
        event.preventDefault();
        form.requestSubmit();
      }
      if (event.key === "Escape" && hasOpenComposerPopover()) {
        event.preventDefault();
        event.stopPropagation();
        closeComposerPopovers();
      }
    });
    const actions = createBelkiActionRow(footer, { className: "belki-composer-actions" });
    const cancelButton = isMobileSheet ? null : createBelkiButton(actions, { text: "Cancel" });
    const addButton = createBelkiButton(actions, {
      text: isMobileSheet ? undefined : "Add task",
      icon: isMobileSheet ? "arrow-up" : undefined,
      variant: "primary",
      attr: {
        type: "submit",
        "aria-label": "Add task"
      }
    });

    const cleanup = () => {
      closeComposerPopovers();
      projects.remove();
      closeTitleLinks();
      closeWikilinkDropdown();
      closeQuickAddDropdown();
    };
    cancelButton?.addEventListener("click", () => { cleanup(); options.onCancel(); });
    let saving = false;
    const updatePreview = () => {
      addButton.disabled = saving || !readTitle().trim();
    };
    this.titleInput.addEventListener("input", updatePreview);
    updatePreview();
    form.addEventListener("submit", (event) => {
      event.preventDefault();

      if (saving) return;
      const title = readTitle();
      if (!title.trim()) {
        this.titleInput?.focus();
        return;
      }

      saving = true;
      addButton.disabled = true;
      if (isMobileSheet) closeComposerPopovers();
      else cleanup();
      void (async () => {
        try {
          const selectedLabels = labels.getSelectedLabels();
          await options.onSubmit({
            title,
            description: descriptionInput.value,
            due: dateRepeat.getSelectedDue(),
            deadline: dateRepeat.getSelectedDeadline(),
            project: projects.getSelectedProject() || "",
            priority: prioritySelect.value as Priority,
            labels: selectedLabels,
            pendingAttachments: attachments.getPendingAttachments(),
            repeat: dateRepeat.getSelectedRepeat()
          });
          selectedLabels.forEach(options.onEnsureLabel);
        } catch (error) {
          if (!isMobileSheet) throw error;
          console.error("Quick add failed", error);
          new Notice("Couldn’t save this task. Check your task list before retrying.");
        } finally {
          saving = false;
          if (form.isConnected) updatePreview();
        }
      })();
    });

    return cleanup;
  }

  focus(options?: FocusOptions): void {
    this.titleInput?.focus(options);
  }
}

function createIcon(
  parent: HTMLElement,
  iconName: string,
  className = "belki-chip-icon"
): HTMLElement {
  return createBelkiIcon(parent, iconName, { className });
}

interface LocalPopoverOptions {
  preferredSide?: "above" | "below";
  useFixed?: boolean;
}

function alignLocalPopover(
  wrapper: HTMLElement,
  popover: HTMLElement,
  options: LocalPopoverOptions = {}
): void {
  const margin = 12;
  const offset = 4;
  const preferredSide = options.preferredSide || "below";

  popover.removeClass("is-align-right");
  popover.removeClass("is-open-up");
  popover.removeClass("is-open-down");
  popover.setCssProps({ "--belki-popover-shift-x": "0px" });

  const ownerWindow = wrapper.ownerDocument.defaultView || window;
  const anchor = getPopoverAnchor(wrapper);
  const wrapperRect = anchor.getBoundingClientRect();

  if (options.useFixed) {
    // Fixed positioning — use viewport coordinates so containers with
    // overflow:hidden or transforms cannot clip the popover.
    const host = popover.parentElement || wrapper;
    const hostRect = host.getBoundingClientRect();
    popover.setCssStyles({
      position: "absolute",
      top: "",
      bottom: "",
      left: "",
      right: ""
    });

    const popoverWidth = popover.offsetWidth || 240;
    const popoverHeight = popover.offsetHeight || 220;

    let left = wrapperRect.left - hostRect.left;
    if (wrapperRect.left + popoverWidth > ownerWindow.innerWidth - margin) {
      left = wrapperRect.right - hostRect.left - popoverWidth;
    }
    const above = wrapperRect.top - margin - offset;
    const below = ownerWindow.innerHeight - wrapperRect.bottom - margin - offset;
    const openUp = preferredSide === "above"
      ? above >= popoverHeight || above > below
      : below < popoverHeight && above > below;
    const fixedStyles: Partial<CSSStyleDeclaration> = {
      left: `${Math.max(margin - hostRect.left, left)}px`,
      zIndex: "1300",
      maxHeight: `${Math.min(320, Math.max(80, openUp ? above : below))}px`
    };
    if (openUp) {
      fixedStyles.bottom = `${hostRect.bottom - wrapperRect.top + offset}px`;
      popover.addClass("is-open-up");
    } else {
      fixedStyles.top = `${wrapperRect.bottom - hostRect.top + offset}px`;
      popover.addClass("is-open-down");
    }
    popover.setCssStyles(fixedStyles);
    return;
  }

  const popoverRect = popover.getBoundingClientRect();
  const popoverWidth = popoverRect.width || 240;
  const popoverHeight = popoverRect.height || 220;

  let shiftX = 0;
  const rightOverflow = wrapperRect.left + popoverWidth - (ownerWindow.innerWidth - margin);
  if (rightOverflow > 0) {
    shiftX -= rightOverflow;
  }
  const shiftedLeft = wrapperRect.left + shiftX;
  if (shiftedLeft < margin) {
    shiftX += margin - shiftedLeft;
  }
  if (shiftX !== 0) {
    popover.setCssProps({ "--belki-popover-shift-x": `${Math.round(shiftX)}px` });
  }

  const fitsBelow = wrapperRect.bottom + popoverHeight + margin <= ownerWindow.innerHeight;
  const fitsAbove = wrapperRect.top - popoverHeight - margin >= 0;
  if (preferredSide === "above" && fitsAbove) {
    popover.addClass("is-open-up");
    return;
  }
  if (preferredSide === "above" && !fitsBelow) {
    popover.addClass("is-open-up");
    return;
  }
  if (preferredSide === "below" && !fitsBelow && fitsAbove) {
    popover.addClass("is-open-up");
    return;
  }

  popover.addClass("is-open-down");
}

function getPopoverAnchor(wrapper: HTMLElement): HTMLElement {
  for (const child of Array.from(wrapper.children)) {
    if (!child.instanceOf(HTMLElement)) {
      continue;
    }
    if (child.matches("button.belki-chip-button, button.belki-project-picker, button")) {
      return child;
    }
  }

  return wrapper;
}

function moveFixedPopoverToHost(
  wrapper: HTMLElement,
  popover: HTMLElement,
  options: LocalPopoverOptions
): () => void {
  if (!options.useFixed) {
    return () => undefined;
  }

  const originalParent = popover.parentElement;
  const originalNextSibling = popover.nextSibling;
  const host =
    wrapper.closest<HTMLElement>(".belki-floating-composer-card, .belki-task-sheet") ||
    wrapper.closest<HTMLElement>(".belki-root") ||
    wrapper.ownerDocument.body;
  popover.addClass("is-floating-popover");
  if (popover.parentElement !== host) {
    host.appendChild(popover);
  }

  return () => {
    popover.removeClass("is-floating-popover");
    popover.setCssStyles({
      position: "",
      top: "",
      bottom: "",
      left: "",
      right: "",
      maxHeight: "",
      zIndex: ""
    });

    if (!originalParent || !popover.isConnected) {
      return;
    }

    if (originalNextSibling && originalNextSibling.parentElement === originalParent) {
      originalParent.insertBefore(popover, originalNextSibling);
      return;
    }

    originalParent.appendChild(popover);
  };
}
