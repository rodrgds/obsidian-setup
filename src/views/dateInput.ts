import { formatDateLabel } from "../dateUtils";
import { parseNaturalDate } from "../naturalDate";

export function renderDateInput(parent: HTMLElement, select: (date: string) => void): void {
  const box = parent.createDiv({ cls: "belki-date-input" });
  const input = box.createEl("input", {
    attr: { type: "text", "aria-label": "Type a date", placeholder: "Try “next Friday”", enterkeyhint: "done" }
  });
  const result = box.createEl("button", { attr: { type: "button", "aria-live": "polite" } });
  const preview = () => {
    const date = parseNaturalDate(input.value);
    result.hidden = !input.value.trim();
    result.disabled = !date;
    result.textContent = date ? formatDateLabel(date) : "Date not recognized";
    return date;
  };
  const submit = () => {
    const date = preview();
    if (date) {
      input.value = "";
      result.hidden = true;
      select(date);
    }
  };
  input.oninput = preview;
  input.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      submit();
    }
  };
  result.onclick = submit;
  preview();
}
