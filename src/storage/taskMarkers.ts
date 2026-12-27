import { Decoration, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { editorInfoField, editorLivePreviewField } from "obsidian";
import { taskMarkerStart } from "./noteTasks";

export function taskMarkers(isTaskFile: (path: string) => boolean) {
  function markers(view: EditorView) {
    const { state } = view;
    const file = state.field(editorInfoField, false)?.file;
    if (!file || !isTaskFile(file.path) || !state.field(editorLivePreviewField, false))
      return Decoration.none;

    const ranges = [];
    let last = -1;
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to;) {
        const line = state.doc.lineAt(pos);
        pos = line.to + 1;
        if (line.from === last) continue;
        last = line.from;
        const start = taskMarkerStart(line.text);
        if (start >= 0) ranges.push(Decoration.replace({}).range(line.from + start, line.to));
      }
    }
    return Decoration.set(ranges);
  }

  return ViewPlugin.fromClass(
    class {
      decorations;
      constructor(view: EditorView) {
        this.decorations = markers(view);
      }
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.transactions.some((t) => t.reconfigured) ||
          update.startState.field(editorLivePreviewField, false) !==
            update.state.field(editorLivePreviewField, false) ||
          update.startState.field(editorInfoField, false)?.file !==
            update.state.field(editorInfoField, false)?.file
        ) {
          this.decorations = markers(update.view);
        }
      }
    },
    {
      decorations: (plugin) => plugin.decorations,
      provide: (plugin) =>
        EditorView.atomicRanges.of((view) => view.plugin(plugin)?.decorations ?? Decoration.none)
    }
  );
}
