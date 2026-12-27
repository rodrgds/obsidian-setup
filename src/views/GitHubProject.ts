import { App, Modal, Notice, requestUrl, setIcon } from "obsidian";
import { fetchOpenIssues, GitHubIssue, issueUrl, newIssueUrl, parseCachedIssues } from "../githubIssues";
import { openExternalUrl } from "../calendar/externalLinks";

const REFRESH_MS = 5 * 60_000;

function openGitHub(url: string) {
  void openExternalUrl(url).catch(() => new Notice("Couldn’t open GitHub."));
}

// The issue composer only receives the repository. No vault task can be
// prefilled, even when a private task was open just before this dialog.
class IssueDraft extends Modal {
  constructor(app: App, private repo: string, private onReview: () => void) {
    super(app);
  }

  onOpen() {
    this.setTitle("New GitHub issue");
    const form = this.contentEl.createEl("form", { cls: "belki-issue-draft" });
    form.createDiv({ text: "Public on " + this.repo + " once you submit on GitHub." });
    const title = form.createEl("input", { attr: {
      type: "text", required: "", maxlength: "200", placeholder: "Issue title", "aria-label": "Issue title"
    } });
    const body = form.createEl("textarea", { attr: {
      rows: "5", placeholder: "Description (optional)", "aria-label": "Issue description"
    } });
    form.createEl("small", { text: "Your draft opens in a GitHub URL and may appear in browser history." });
    const buttons = form.createDiv({ cls: "modal-button-container" });
    buttons.createEl("button", { text: "Cancel", attr: { type: "button" } }).onclick = () => this.close();
    buttons.createEl("button", { text: "Review on GitHub", cls: "mod-cta", attr: { type: "submit" } });
    form.onsubmit = event => {
      event.preventDefault();
      if (!title.value.trim()) return title.focus();
      const url = newIssueUrl(this.repo, title.value.trim(), body.value);
      if (url.length > 7500) {
        new Notice("Draft too long for a link. Shorten it or finish it on GitHub.");
        return;
      }
      this.onReview();
      openGitHub(url);
      this.close();
    };
    title.focus();
  }
}

export class GitHubProject {
  private cache: ReturnType<typeof parseCachedIssues> = null;
  private refreshInProgress = false;
  private error = "";
  private lastAttempt = 0;
  private timer?: number;
  private container?: HTMLElement;
  private paint?: () => void;
  private returning = false;
  private query = "";
  private limit = 10;

  constructor(private app: App, readonly repo: string) {
    this.cache = parseCachedIssues(app.loadLocalStorage?.(this.key));
  }

  private get key() { return "belki:issues:" + this.repo.toLowerCase(); }

  unmount() {
    window.clearInterval(this.timer);
    window.removeEventListener("focus", this.check);
    document.removeEventListener("visibilitychange", this.check);
    this.container = undefined;
    this.paint = undefined;
  }

  private check = () => {
    if (document.hidden || !this.container?.isShown()) return;
    const age = Date.now() - Math.max(this.lastAttempt, this.cache?.fetchedAt ?? 0);
    if (this.returning || age >= REFRESH_MS || age < 0) void this.refresh();
  };

  private async refresh() {
    if (this.refreshInProgress) return;
    this.refreshInProgress = true;
    this.returning = false;
    this.lastAttempt = Date.now();
    this.error = "";
    this.paint?.();
    try {
      const issues = await fetchOpenIssues(this.repo, async url => {
        const response = await requestUrl({ url, throw: false, headers: { Accept: "application/vnd.github+json" } });
        return { status: response.status, json: response.status === 200 ? response.json : null };
      });
      this.cache = { issues, fetchedAt: Date.now() };
      try {
        this.app.saveLocalStorage?.(this.key, this.cache);
      } catch {
        this.error = "Couldn’t save issues offline.";
      }
    } catch (error) {
      this.error = error instanceof Error && error.message.startsWith("GitHub")
        ? error.message : "Couldn’t refresh issues. Check your connection.";
    } finally {
      this.refreshInProgress = false;
      this.paint?.();
    }
  }

  render(parent: HTMLElement) {
    this.unmount();
    const host = this.container = parent.createDiv({ cls: "belki-issues" });
    const header = host.createDiv({ cls: "belki-issue-header" });
    const heading = header.createEl("h3");
    const refresh = header.createEl("button", { cls: "clickable-icon", attr: {
      "aria-label": "Refresh GitHub issues", title: "Refresh GitHub issues"
    } });
    setIcon(refresh, "refresh-cw");
    refresh.onclick = () => void this.refresh();
    header.createEl("button", { text: "New GitHub issue", cls: "belki-new-issue" }).onclick =
      () => new IssueDraft(this.app, this.repo, () => { this.returning = true; }).open();
    const status = host.createDiv({ cls: "belki-issue-status", attr: { role: "status" } });
    const search = host.createEl("input", { type: "search", attr: {
      placeholder: "Filter by title, #number, @author or label", "aria-label": "Filter GitHub issues"
    } });
    search.value = this.query;
    const list = host.createDiv();
    const showIssues = () => {
      list.empty();
      if (!this.cache) return;
      const term = this.query.trim().toLowerCase();
      const matches = this.cache.issues.filter(issue =>
        [issue.title, "#" + issue.number, "@" + issue.author, ...issue.labels]
          .some(field => field.toLowerCase().includes(term)));
      if (!matches.length) list.createDiv({ cls: "belki-issue-status",
        text: term ? "No matching issues." : "No open issues." });
      for (const issue of matches.slice(0, this.limit)) this.issueRow(list, issue);
      if (matches.length > this.limit) {
        list.createEl("button", { text: "Show more" }).onclick = () => {
          this.limit += 10;
          showIssues();
        };
      }
    };
    search.oninput = () => {
      this.query = search.value;
      this.limit = 10;
      showIssues();
    };
    this.paint = () => {
      const count = this.cache?.issues.length;
      heading.setText("GitHub issues" + (count === undefined ? "" : " · " + count));
      refresh.disabled = this.refreshInProgress;
      const stamp = this.cache ? new Date(this.cache.fetchedAt).toLocaleString(undefined,
        { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
      status.setText([this.repo, this.refreshInProgress ? "Refreshing…" : stamp && "Updated " + stamp,
        this.error].filter(Boolean).join(" · "));
      search.hidden = !this.query && !count;
      showIssues();
    };
    this.paint();
    this.timer = window.setInterval(this.check, 60_000);
    window.addEventListener("focus", this.check);
    document.addEventListener("visibilitychange", this.check);
    this.check();
  }

  private issueRow(list: HTMLElement, issue: GitHubIssue) {
    const row = list.createEl("button", { cls: "belki-issue-row" });
    setIcon(row.createSpan(), "circle-dot");
    const content = row.createSpan();
    content.createSpan({ text: issue.title });
    content.createEl("small", { text: ["#" + issue.number, "@" + issue.author, ...issue.labels.slice(0, 3),
      issue.comments ? issue.comments + (issue.comments === 1 ? " comment" : " comments") : ""].filter(Boolean).join(" · ") });
    setIcon(row.createSpan(), "arrow-up-right");
    row.onclick = () => {
      this.returning = true;
      openGitHub(issueUrl(this.repo, issue.number));
    };
  }
}
