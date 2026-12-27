export interface GitHubIssue {
  number: number;
  title: string;
  author: string;
  labels: string[];
  updatedAt: string;
  comments: number;
}

export function isValidRepository(repo: string): boolean {
  return typeof repo === "string" &&
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?\/(?!\.{1,2}$)[a-zA-Z0-9_.-]{1,100}$/.test(repo);
}

function checkRepository(repo: string): void {
  if (!isValidRepository(repo)) throw new Error("Enter a GitHub repository as owner/name.");
}

export function issueUrl(repo: string, number: number): string {
  checkRepository(repo);
  if (!Number.isSafeInteger(number) || number < 1) throw new Error("Invalid GitHub issue number.");
  return `https://github.com/${repo}/issues/${number}`;
}

export function newIssueUrl(repo: string, title: string, body: string): string {
  checkRepository(repo);
  const url = new URL(`https://github.com/${repo}/issues/new`);
  if (title) url.searchParams.set("title", title);
  if (body) url.searchParams.set("body", body);
  return url.href;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseIssue(raw: unknown): GitHubIssue | null {
  if (!isRecord(raw)) return null;
  const { number, title, author, labels, updatedAt, comments } = raw;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < 1 ||
      typeof title !== "string" || !title.trim() ||
      typeof author !== "string" || !author.trim() ||
      !Array.isArray(labels) || !labels.every(label => typeof label === "string") ||
      typeof updatedAt !== "string" || !Number.isFinite(Date.parse(updatedAt)) ||
      typeof comments !== "number" || !Number.isSafeInteger(comments) || comments < 0) return null;
  return { number, title, author, labels, updatedAt, comments };
}

export function parseCachedIssues(raw: unknown): { issues: GitHubIssue[]; fetchedAt: number } | null {
  if (!isRecord(raw) || !Array.isArray(raw.issues)) return null;
  const { fetchedAt } = raw;
  if (typeof fetchedAt !== "number" || !Number.isSafeInteger(fetchedAt) || fetchedAt <= 0) return null;
  const issues: GitHubIssue[] = [];
  const seen = new Set<number>();
  for (const row of raw.issues) {
    const issue = parseIssue(row);
    if (!issue || seen.has(issue.number)) return null;
    seen.add(issue.number);
    issues.push(issue);
  }
  return { issues, fetchedAt };
}

function checkStatus(status: number): void {
  if (status === 403 || status === 429) {
    throw new Error("GitHub limited access. Try again later.");
  }
  if (status === 404) throw new Error("GitHub couldn't find this public repository.");
  if (status !== 200) throw new Error(`GitHub returned an error (${status}). Try again later.`);
}

export async function fetchOpenIssues(
  repo: string,
  request: (url: string) => Promise<{ status: number; json: unknown }>
): Promise<GitHubIssue[]> {
  checkRepository(repo);
  const issues: GitHubIssue[] = [];
  const seen = new Set<number>();
  const endpoint = `https://api.github.com/repos/${repo}/issues?state=open&per_page=100`;
  const invalid = new Error("GitHub returned invalid issue data. Try again later.");
  for (let page = 1; ; page++) {
    const { status, json } = await request(`${endpoint}&page=${page}`);
    checkStatus(status);
    if (!Array.isArray(json) || json.length > 100) throw invalid;
    const before = seen.size;
    for (const row of json) {
      if (!isRecord(row) || typeof row.number !== "number" ||
          !Number.isSafeInteger(row.number) || row.number < 1) throw invalid;
      if (seen.has(row.number)) continue;
      seen.add(row.number);
      if ("pull_request" in row) continue;
      const issue = parseIssue({
        number: row.number,
        title: row.title,
        author: row.user === null ? "ghost" : isRecord(row.user) ? row.user.login : undefined,
        labels: Array.isArray(row.labels)
          ? row.labels.map(label => isRecord(label) ? label.name : label)
          : undefined,
        updatedAt: row.updated_at,
        comments: row.comments
      });
      if (!issue) throw invalid;
      issues.push(issue);
    }
    // GitHub paginates issues and pull requests together.
    if (json.length < 100) return issues;
    if (before === seen.size) throw new Error("GitHub repeated an issues page. Try again later.");
  }
}
