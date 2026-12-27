import type { App } from "obsidian";
import { MobileLabels } from "../MobileLabels";
import { getLabelColor } from "../../colors";
import { dedupeLabels, displayLabel, normalizeLabelName } from "../../labels";
import { createBelkiIcon } from "../../ui/components/BelkiIcon";

export interface ComposerLabelsOptions {
  mobileApp?: App;
  chipRow: HTMLElement;
  form: HTMLElement;
  labels: string[];
  labelColors: Record<string, string>;
  closePopovers: () => void;
  onRemoveTitleLabel: (label: string) => void;
  watchPopover: (wrapper: HTMLElement, popover: HTMLElement) => void;
}

export interface ComposerLabelsController {
  close: () => void;
  isOpen: () => boolean;
  getSelectedLabels: () => string[];
  updateTitleLabels: (labels: string[]) => void;
}

export function renderComposerLabels(options: ComposerLabelsOptions): ComposerLabelsController {
  let pickedLabels: string[] = [];
  let titleLabels: string[] = [];
  const selectedLabels = () => dedupeLabels([...pickedLabels, ...titleLabels]);
  let activeLabelSuggestionIndex = -1;
  let labelSuggestionActions: Array<{
    element: HTMLButtonElement;
    action: () => void;
  }> = [];

  const labelsWrap = options.chipRow.createDiv({ cls: "belki-composer-labels-wrap" });
  const labelsButton = createLabelsButton(labelsWrap);
  const labelsPanel = labelsWrap.createDiv({ cls: "belki-composer-popover is-hidden" });
  const selectedLabelsEl = labelsPanel.createDiv({ cls: "belki-selected-labels" });
  const labelInput = labelsPanel.createEl("input", {
    cls: "belki-label-input",
    attr: {
      type: "text",
      placeholder: "Find or create a label",
      "aria-label": "Find or create a label",
      autocapitalize: "none",
      autocomplete: "off"
    }
  });
  const labelSuggestions = labelsPanel.createDiv({
    cls: "belki-label-suggestions",
    attr: { role: "listbox" }
  });

  const labelChipsRow = options.form.createDiv({
    cls: "belki-composer-label-chips is-hidden",
    attr: { "aria-label": "Selected labels" }
  });

  const updateActiveLabelSuggestion = () => {
    labelSuggestionActions.forEach((suggestion, index) => {
      const isActive = index === activeLabelSuggestionIndex;
      suggestion.element.toggleClass("is-active", isActive);
      suggestion.element.setAttr("aria-selected", String(isActive));
      if (isActive) suggestion.element.scrollIntoView({ block: "nearest" });
    });
  };

  const resetActiveLabelSuggestion = () => {
    activeLabelSuggestionIndex = -1;
    updateActiveLabelSuggestion();
  };

  const close = () => {
    resetActiveLabelSuggestion();
    labelsPanel.addClass("is-hidden");
  };

  const addLabel = (value: string) => {
    const label = normalizeLabelName(value);
    if (label && !selectedLabels().includes(label)) pickedLabels.push(label);
    labelInput.value = "";
    renderLabels();
    labelInput.focus({ preventScroll: true });
  };

  const renderLabels = () => {
    selectedLabelsEl.empty();
    labelChipsRow.empty();
    const selected = selectedLabels();
    labelChipsRow.toggleClass("is-hidden", selected.length === 0);
    labelsButton.toggleClass("is-selected", selected.length > 0);

    for (const label of selected) {
      const color = getLabelColor(label, options.labelColors);
      const removeLabel = () => {
        pickedLabels = pickedLabels.filter(candidate => candidate !== label);
        if (titleLabels.includes(label)) options.onRemoveTitleLabel(label);
        else renderLabels();
        if (!labelsPanel.hasClass("is-hidden")) labelInput.focus({ preventScroll: true });
      };

      const chip = selectedLabelsEl.createEl("button", {
        cls: "belki-selected-label",
        text: displayLabel(label) + " ×",
        attr: { type: "button", "aria-label": "Remove " + displayLabel(label) }
      });
      chip.setCssStyles({ backgroundColor: color.light, borderColor: color.light });
      chip.addEventListener("click", removeLabel);

      const externalChip = labelChipsRow.createSpan({ cls: "belki-label-chip" });
      externalChip.setCssProps({ "--belki-label-chip-color": color.regular, "--belki-label-chip-bg": color.light });
      externalChip.createSpan({ cls: "belki-label-chip-name", text: displayLabel(label) });
      const removeBtn = externalChip.createEl("button", {
        cls: "belki-label-chip-remove",
        attr: { type: "button", "aria-label": `Remove ${displayLabel(label)}` }
      });
      createBelkiIcon(removeBtn, "close", { className: "belki-chip-icon" });
      removeBtn.addEventListener("click", removeLabel);
    }

    labelSuggestions.empty();
    labelSuggestionActions = [];
    activeLabelSuggestionIndex = -1;
    const query = normalizeLabelName(labelInput.value);
    const knownLabels = dedupeLabels(options.labels);
    const matches = knownLabels
      .filter(label => label.includes(query) && !selected.includes(label))
      .slice(0, 8);

    const addLabelSuggestion = (text: string, action: () => void) => {
      const suggestion = labelSuggestions.createEl("button", {
        cls: "belki-label-suggestion",
        text,
        attr: {
          type: "button",
          role: "option",
          "aria-selected": "false"
        }
      });
      suggestion.addEventListener("mousedown", event => event.preventDefault());
      suggestion.addEventListener("click", action);
      labelSuggestionActions.push({ element: suggestion, action });
    };

    for (const label of matches) {
      addLabelSuggestion(displayLabel(label), () => addLabel(label));
    }

    if (query && !knownLabels.includes(query) && !selected.includes(query)) {
      addLabelSuggestion(`Create ${displayLabel(query)}`, () => addLabel(query));
    }
    if (!labelSuggestionActions.length) {
      labelSuggestions.createDiv({
        cls: "belki-label-empty",
        text: query ? "Already selected" : "Type a new label"
      });
    }
  };

  labelsButton.addEventListener("click", () => {
    const shouldOpen = labelsPanel.hasClass("is-hidden");
    options.closePopovers();
    if (options.mobileApp) {
      new MobileLabels(options.mobileApp, options.labels, options.labelColors, selectedLabels(), labels => {
        for (const label of [...titleLabels]) if (!labels.includes(label)) options.onRemoveTitleLabel(label);
        pickedLabels = labels.filter(label => !titleLabels.includes(label));
        renderLabels();
      }).open();
      return;
    }
    if (shouldOpen) {
      resetActiveLabelSuggestion();
      labelsPanel.removeClass("is-hidden");
      options.watchPopover(labelsWrap, labelsPanel);
      labelInput.focus();
    }
  });

  labelInput.addEventListener("input", renderLabels);
  labelInput.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (labelSuggestionActions.length === 0) {
        return;
      }

      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      activeLabelSuggestionIndex = activeLabelSuggestionIndex === -1
        ? (direction === 1 ? 0 : labelSuggestionActions.length - 1)
        : (activeLabelSuggestionIndex + direction + labelSuggestionActions.length) %
          labelSuggestionActions.length;
      updateActiveLabelSuggestion();
      return;
    }

    if (event.key === "Enter" || (event.key === "Tab" && !event.shiftKey && activeLabelSuggestionIndex !== -1)) {
      event.preventDefault();
      const activeSuggestion = labelSuggestionActions[activeLabelSuggestionIndex];
      if (activeSuggestion) {
        activeSuggestion.action();
        return;
      }

      if (normalizeLabelName(labelInput.value)) addLabel(labelInput.value);
      else {
        options.closePopovers();
        labelsButton.focus();
      }
    }
    if (event.key === "Escape") {
      options.closePopovers();
    }
  });
  renderLabels();

  return {
    close,
    isOpen: () => !labelsPanel.hasClass("is-hidden"),
    getSelectedLabels: selectedLabels,
    updateTitleLabels: (labels) => {
      if (labels.length === titleLabels.length && labels.every((label, i) => label === titleLabels[i])) return;
      titleLabels = labels;
      renderLabels();
    }
  };
}

function createLabelsButton(parent: HTMLElement): HTMLButtonElement {
  const button = parent.createEl("button", {
    cls: "belki-chip-button",
    attr: { type: "button", "aria-label": "Labels" }
  });

  createBelkiIcon(button, "tag", { className: "belki-chip-icon" });
  button.createSpan({ cls: "belki-chip-label", text: "Labels" });

  return button;
}
