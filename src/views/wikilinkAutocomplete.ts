import { parseFrontMatterAliases, prepareFuzzySearch, type App, type TFile } from "obsidian";
import { completeWikilink, wikilinkQuery } from "./wikilinkQuery";

let idCounter = 0;

type NoteInput = HTMLInputElement | HTMLTextAreaElement;
type Choice = { file: TFile; name: string; detail: string; alias?: string; heading?: string };

function noteChoices(app: App): Choice[] {
  const recent = new Map(app.workspace.getLastOpenFiles().map((path, i) => [path, i]));
  const files = app.vault.getMarkdownFiles().sort((a, b) =>
    (recent.get(a.path) ?? Infinity) - (recent.get(b.path) ?? Infinity) || a.basename.localeCompare(b.basename));
  return files.flatMap(file => {
    const folder = file.path.slice(0, file.path.lastIndexOf("/") + 1);
    const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
    const aliases = frontmatter ? parseFrontMatterAliases(frontmatter) ?? [] : [];
    return [
      { file, name: file.basename, detail: folder },
      ...aliases.filter(alias => alias && !/[\[\]|\n]/.test(alias))
        .map(alias => ({ file, name: alias, alias, detail: folder + file.basename }))
    ];
  });
}

function matches(options: Choice[], query: string): Choice[] {
  if (!query) return options.slice(0, 10);
  const search = prepareFuzzySearch(query);
  return options.flatMap(choice => {
    const result = search(choice.name) ?? (!choice.heading && !choice.alias && search(choice.file.path.slice(0, -3)));
    return result ? [{ choice, score: result.score }] : [];
  }).sort((a, b) => b.score - a.score).slice(0, 10).map(match => match.choice);
}

export function attachWikilinkAutocomplete(input: NoteInput, app: App, sourcePath = ""): () => void {
  const doc = input.ownerDocument;
  const win = doc.defaultView!;
  let menu: HTMLElement | undefined;
  let notes: Choice[] | undefined;
  let choices: Choice[] = [];
  let active = 0;

  const close = () => {
    menu?.remove();
    menu = undefined;
    notes = undefined;
    choices = [];
    input.removeAttribute("aria-activedescendant");
    input.removeAttribute("aria-controls");
    win.removeEventListener("keydown", keydown, true);
    win.removeEventListener("resize", position);
    win.visualViewport?.removeEventListener("resize", position);
    doc.removeEventListener("scroll", position, true);
  };

  function position() {
    if (!menu) return;
    if (!input.isConnected) return close();
    const rect = input.getBoundingClientRect();
    const viewport = win.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    // Mobile Obsidian may keep the full WebView and publish the keyboard inset instead.
    const inset = parseFloat(win.getComputedStyle(input).getPropertyValue("--keyboard-height")) || 0;
    const bottom = Math.min(top + (viewport?.height ?? win.innerHeight), win.innerHeight - inset);
    const above = rect.top - top - 8;
    const below = bottom - rect.bottom - 8;
    const flip = below < 220 && above > below;
    const width = Math.min(win.innerWidth - 16, Math.max(rect.width, 240));
    menu.setCssStyles({
      left: Math.max(8, Math.min(rect.left, win.innerWidth - width - 8)) + "px",
      width: width + "px",
      top: flip ? "" : rect.bottom + 3 + "px",
      bottom: flip ? win.innerHeight - rect.top + 3 + "px" : "",
      maxHeight: Math.min(220, Math.max(0, flip ? above : below)) + "px"
    });
  }

  function insert(choice: Choice) {
    const target = app.metadataCache.fileToLinktext(choice.file, sourcePath, true);
    const name = target + (choice.heading ? "#" + choice.heading : "");
    const result = completeWikilink(input.value, input.selectionStart ?? 0, name, choice.alias);
    close();
    if (!result) return;
    input.value = result.value;
    input.focus({ preventScroll: true });
    input.setSelectionRange(result.caret, result.caret);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function highlight(index: number) {
    if (!menu) return;
    active = index;
    Array.from(menu.children).forEach((item, i) => {
      item.classList.toggle("is-active", i === active);
      item.setAttribute("aria-selected", String(i === active));
    });
    const item = menu.children[active];
    input.setAttribute("aria-activedescendant", item.id);
    item.scrollIntoView({ block: "nearest" });
  }

  function keydown(event: KeyboardEvent) {
    if (event.target !== input || event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key;
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return close();
    if (!["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(key)) return;
    // The title normally submits or blurs on Enter. While the menu owns
    // the key, accept the link without also submitting the task.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (key === "Escape") close();
    else if (key === "Enter" || key === "Tab") insert(choices[active]);
    else highlight((active + (key === "ArrowDown" ? 1 : -1) + choices.length) % choices.length);
  }

  function suggest(event: Event) {
    if ((event as InputEvent).isComposing || input.selectionStart !== input.selectionEnd) return close();
    const link = wikilinkQuery(input.value, input.selectionStart ?? 0);
    if (!link) return close();
    const hash = link.query.indexOf("#");
    if (hash < 0) {
      notes ??= noteChoices(app);
      choices = matches(notes, link.query);
    } else {
      const file = app.metadataCache.getFirstLinkpathDest(link.query.slice(0, hash), sourcePath);
      if (!file) return close();
      const headings = app.metadataCache.getFileCache(file)?.headings ?? [];
      choices = matches(headings.map(({ heading }) => ({
        file, name: heading, heading, detail: file.basename
      })), link.query.slice(hash + 1));
    }
    if (!choices.length) return close();
    if (!menu) {
      const id = "setup-links-" + ++idCounter;
      menu = doc.body.createDiv({
        cls: "belki-wikilink-dropdown setup-note-suggestions",
        attr: { id, role: "listbox", "aria-label": "Link to note" }
      });
      input.setAttribute("aria-controls", id);
      menu.addEventListener("mousedown", event => event.preventDefault());
      win.addEventListener("keydown", keydown, true);
      win.addEventListener("resize", position);
      win.visualViewport?.addEventListener("resize", position);
      doc.addEventListener("scroll", position, true);
    }
    menu.empty();
    for (const [i, choice] of choices.entries()) {
      const item = menu.createDiv({
        cls: "belki-wikilink-item", attr: { role: "option", id: menu.id + "-" + i }
      });
      item.createSpan({ cls: "belki-wikilink-item-name", text: choice.name });
      if (choice.detail) item.createSpan({ cls: "belki-wikilink-item-folder", text: choice.detail });
      item.onclick = () => insert(choice);
    }
    position();
    highlight(0);
  }

  input.addEventListener("input", suggest);
  input.addEventListener("click", suggest);
  input.addEventListener("blur", close);
  return () => {
    close();
    input.removeEventListener("input", suggest);
    input.removeEventListener("click", suggest);
    input.removeEventListener("blur", close);
  };
}
