/** Only the link at the caret is active. The rest of the line may contain other links. */
export function wikilinkQuery(value: string, caret: number) {
  const before = value.slice(0, caret);
  const start = before.lastIndexOf("[[");
  if (start < 0) return null;
  const query = before.slice(start + 2);
  if (/[\[\]\n|]/.test(query)) return null;
  return { start, query };
}

export function completeWikilink(value: string, caret: number, target: string, alias?: string) {
  const active = wikilinkQuery(value, caret);
  if (!active) return null;
  const after = value.slice(caret);
  const closing = /^([^\[\]\n]*)\]\]/.exec(after);
  // Preserve a manually entered heading and display name when changing only the note.
  const tail = closing?.[1] ?? "";
  const suffix = tail.match(active.query.includes("#") ? /\|.*$/ : /[#|].*$/)?.[0] ?? "";
  const label = alias && !suffix.includes("|") ? "|" + alias : "";
  const replacement = "[[" + target + suffix + label + "]]";
  const consumed = closing?.[0].length ?? (after.startsWith("]") ? 1 : 0);
  return {
    value: value.slice(0, active.start) + replacement + after.slice(consumed),
    caret: active.start + replacement.length
  };
}
