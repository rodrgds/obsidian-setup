import { positionSuggestions } from "./positionSuggestions";
import { dedupeLabels, normalizeLabelName } from "../labels";
import type { TitleDate } from "../naturalDate";

const labelRe = /^@((?!\d+$)[\p{L}\p{N}_/-]+)$/u;
const projectRe = /^#(?:"([^"]+)"|([^\d\s#"][^\s]*))$/;

// Keep wiki links and quoted project names together, including spaces and '#'.
function titleParts(raw: string): string[] {
  // A link may be unfinished, embedded in a word or followed by punctuation.
  return raw.match(/#"[^"]+"(?=\s|$)|(?:\[\[[^\]\n]*\]{0,2}|[^\s\[]|\[(?!\[))+/g) ?? [];
}

export function removeTitleLabel(raw: string, label: string): string {
  return titleParts(raw).filter(part => {
    const match = part.match(labelRe);
    return !match || normalizeLabelName(match[1]) !== label;
  }).join(" ");
}

function isProjectToken(part: string): boolean {
  return projectRe.test(part);
}

export function removeTitleProject(raw: string): string {
  return titleParts(raw).filter(part => !isProjectToken(part)).join(" ");
}

export function parseQuickAddTokens(raw: string): {
  title: string;
  labels: string[];
  project: string | null;
} {
  const title: string[] = [];
  const labels: string[] = [];
  let project: string | null = null;
  for (const part of titleParts(raw)) {
    const label = part.match(labelRe);
    if (label && normalizeLabelName(label[1])) {
      labels.push(label[1]);
    } else if (isProjectToken(part)) {
      project = part.slice(1).replace(/^"(.+)"$/, "$1");
    } else {
      title.push(part);
    }
  }
  return { title: title.join(" "), labels: dedupeLabels(labels), project };
}

export function resolveTaskTitle(raw: string, date: TitleDate, projects: string[]) {
  const { title, labels, project } = parseQuickAddTokens(raw);
  const known = project && projects.find(name => name.toLowerCase() === project.toLowerCase());
  return { ...date.resolve(title), labels, project: known ?? project };
}

type TokenInfo = {
  type: "label" | "project";
  query: string;
  start: number;
  end: number;
};

type QuickAddInput = HTMLInputElement | HTMLTextAreaElement;

function getActiveToken(input: QuickAddInput): TokenInfo | null {
  const pos = input.selectionStart ?? 0;
  if (input.selectionEnd !== pos) return null;
  const text = input.value;
  let start = pos;
  while (start > 0 && !/\s/.test(text[start - 1])) start--;
  let end = pos;
  while (end < text.length && !/\s/.test(text[end])) end++;
  const word = text.slice(start, end);
  if (/\[\[[^\]\n]*$/.test(text.slice(0, start))) return null;

  if (/^@[\p{L}\p{N}_/-]*$/u.test(word)) {
    return { type: "label", query: word.slice(1), start, end };
  }
  if (word === "#" || /^#[^\d\s#"]/.test(word)) {
    return { type: "project", query: word.slice(1), start, end };
  }
  return null;
}

function completeToken(input: QuickAddInput, token: TokenInfo, value: string): void {
  const prefix = token.type === "label" ? "@" : "#";
  const text = input.value;
  const name = token.type === "project" && /\s/.test(value) ? `"${value}"` : value;
  const completed = prefix + name;
  input.value = text.slice(0, token.start) + completed + (text.slice(token.end) || " ");
  const newPos = token.start + completed.length + 1;
  input.setSelectionRange(newPos, newPos);
  input.dispatchEvent(new Event("input"));
}

export function attachQuickAddAutocomplete(
  input: QuickAddInput,
  getLabels: () => string[],
  getProjects: () => string[],
  decorate?: (row: HTMLElement, type: TokenInfo["type"], value: string) => void
): () => void {
  const ownerWindow = input.ownerDocument.defaultView || window;
  let dropdown: HTMLDivElement | null = null;
  let activeIndex = 0;
  let currentMatches: string[] = [];
  let currentToken: TokenInfo | null = null;
  let renderItems: (() => void) | null = null;
  let escapeHandler: ((e: KeyboardEvent) => void) | null = null;

  const position = () => {
    if (dropdown) positionSuggestions(input, dropdown);
  };

  const closeDropdown = () => {
    ownerWindow.removeEventListener("resize", position);
    ownerWindow.visualViewport?.removeEventListener("resize", position);
    input.ownerDocument.removeEventListener("scroll", position, true);
    dropdown?.remove();
    dropdown = null;
    currentMatches = [];
    currentToken = null;
    activeIndex = 0;
    renderItems = null;
    if (escapeHandler) {
      ownerWindow.removeEventListener("keydown", escapeHandler, true);
      escapeHandler = null;
    }
  };

  const insertMatch = (value: string) => {
    if (!currentToken) return;
    completeToken(input, currentToken, value);
    closeDropdown();
    input.focus();
  };

  const showDropdown = (token: TokenInfo, matches: string[]) => {
    closeDropdown();
    if (matches.length === 0) return;
    currentToken = token;
    currentMatches = matches;
    activeIndex = 0;

    dropdown = input.ownerDocument.body.createDiv({
      cls: "belki-wikilink-dropdown belki-token-suggestions",
      attr: { role: "listbox", "aria-label": token.type === "label" ? "Labels" : "Projects" }
    });
    position();
    ownerWindow.addEventListener("resize", position);
    ownerWindow.visualViewport?.addEventListener("resize", position);
    input.ownerDocument.addEventListener("scroll", position, true);

    renderItems = () => {
      if (!dropdown) return;
      const dropdownEl = dropdown;
      dropdownEl.innerHTML = "";
      matches.forEach((m, i) => {
        const item = dropdownEl.createDiv({
          cls: "belki-wikilink-item" + (i === activeIndex ? " is-active" : ""),
          attr: { role: "option", "aria-selected": String(i === activeIndex) }
        });
        const prefix = token.type === "label" ? "@" : "#";
        decorate?.(item, token.type, m);
        item.appendText(prefix + m);
        item.addEventListener("mousedown", e => e.preventDefault());
        item.addEventListener("click", () => insertMatch(m));
        if (i === activeIndex) item.scrollIntoView({ block: "nearest" });
      });
    };
    renderItems();

    escapeHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeDropdown();
      }
    };
    ownerWindow.addEventListener("keydown", escapeHandler, true);
  };

  const suggest = (event: Event) => {
    if ((event as InputEvent).isComposing) return closeDropdown();
    const token = getActiveToken(input);
    if (!token) { closeDropdown(); return; }

    const q = token.query.toLowerCase();
    let source: string[];
    if (token.type === "label") {
      source = getLabels();
    } else {
      source = getProjects();
    }

    const matches = source
      .filter(s => !q || s.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStart = a.toLowerCase().startsWith(q);
        const bStart = b.toLowerCase().startsWith(q);
        if (aStart !== bStart) return aStart ? -1 : 1;
        return a.localeCompare(b);
      })
      .slice(0, 10);

    // A complete token is already part of the preview. Enter can save immediately.
    if (matches.some(match => match.toLowerCase() === q)) {
      closeDropdown();
    } else {
      showDropdown(token, matches);
    }
  };

  const keydown = (e: KeyboardEvent) => {
    if (!dropdown || currentMatches.length === 0 || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
      closeDropdown();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, currentMatches.length - 1);
      renderItems?.();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, 0);
      renderItems?.();
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      if (currentMatches[activeIndex] !== undefined) insertMatch(currentMatches[activeIndex]);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      closeDropdown();
    }
  };

  input.addEventListener("input", suggest);
  input.addEventListener("click", suggest);
  input.addEventListener("keydown", keydown);
  input.addEventListener("blur", closeDropdown);
  return () => {
    closeDropdown();
    input.removeEventListener("input", suggest);
    input.removeEventListener("click", suggest);
    input.removeEventListener("keydown", keydown);
    input.removeEventListener("blur", closeDropdown);
  };
}
