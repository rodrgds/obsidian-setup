// Bind after autocomplete so it gets first use of Enter.
export function bindTitleSubmit(input: HTMLInputElement | HTMLTextAreaElement, submit: () => void) {
  input.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.defaultPrevented || event.isComposing) return;

    // Titles are single-line, even for modified Enter on a wrapping textarea.
    event.preventDefault();
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.stopPropagation();
    submit();
  });

  // Some software keyboards send a line break without an Enter keydown.
  // Route it through the same suggestion handlers as a physical key.
  input.addEventListener("beforeinput", (event: InputEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.inputType !== "insertLineBreak" && event.inputType !== "insertParagraph") return;
    event.preventDefault();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
  });
}
