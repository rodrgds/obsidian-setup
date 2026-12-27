import type { App } from "obsidian";
import { getLabelColor, getProjectColor } from "../colors";
import { dedupeLabels } from "../labels";
import type { BelkiSettings } from "../settings";
import { projectMark } from "../ui/projectMark";
import { attachQuickAddAutocomplete } from "./quickAddAutocomplete";

type Style = Pick<BelkiSettings, "projectIcons" | "projectColors" | "labelColors">;

export function taskSuggestions(
  input: HTMLInputElement | HTMLTextAreaElement,
  app: App,
  labels: string[],
  projects: string[],
  style: Style
) {
  // Look up indexed hashtags lazily, only when someone actually types @.
  const cache = app.metadataCache as typeof app.metadataCache & { getTags?(): Record<string, number> };
  let choices: string[] | undefined;
  return attachQuickAddAutocomplete(
    input,
    () => (choices ??= dedupeLabels([...labels, ...Object.keys(cache.getTags?.() ?? {})])),
    () => projects,
    (row, type, value) => {
      const mark = row.createSpan({ cls: "belki-project-dot" });
      if (type === "project")
        projectMark(mark, getProjectColor(value, style.projectColors).regular, style.projectIcons?.[value]);
      else projectMark(mark, getLabelColor(value, style.labelColors).regular);
    }
  );
}
