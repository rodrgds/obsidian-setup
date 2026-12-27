import type { App } from "obsidian";
import { getLabelColor, getProjectColor } from "../colors";
import { dedupeLabels } from "../labels";
import type { BelkiSettings } from "../settings";
import { projectMark } from "../ui/projectMark";
import { attachQuickAddAutocomplete } from "./quickAddAutocomplete";

type Style = Pick<BelkiSettings, "projectIcons" | "projectColors" | "labelColors">;

export function vaultLabels(app: App, labels: string[]) {
  const cache = app.metadataCache as typeof app.metadataCache & { getTags?(): Record<string, number> };
  return dedupeLabels([...labels, ...Object.keys(cache.getTags?.() ?? {})]);
}

export function taskSuggestions(
  input: HTMLInputElement | HTMLTextAreaElement,
  app: App,
  labels: string[],
  projects: string[],
  style: Style
) {
  // Look up indexed hashtags lazily, only when someone actually types @.
  let choices: string[] | undefined;
  return attachQuickAddAutocomplete(
    input,
    () => (choices ??= vaultLabels(app, labels)),
    () => projects,
    (row, type, value) => {
      const mark = row.createSpan({ cls: "belki-project-dot" });
      if (type === "project")
        projectMark(mark, getProjectColor(value, style.projectColors).regular, style.projectIcons?.[value]);
      else projectMark(mark, getLabelColor(value, style.labelColors).regular);
    }
  );
}
