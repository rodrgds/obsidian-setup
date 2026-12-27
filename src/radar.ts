export interface RadarConfig {
  url: string;
  token: string;
}

interface RadarItem {
  id: string;
  title: string;
  detail?: string;
  url?: string;
  severity: "critical" | "warning" | "info";
  since: number;
}

export interface RadarFeed {
  updated: number;
  items: RadarItem[];
}

function string(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function link(value: unknown, allowOpenNote: boolean): string | undefined {
  try {
    const url = new URL(string(value));
    if (!url.hostname || url.username || url.password) return;
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
    if (allowOpenNote && url.protocol === "obsidian:" && url.host === "open") return url.href;
  } catch {
    return;
  }
}

// Limit the HTTP exception to a dotted decimal literal in 100.64.0.0/10.
// Check both the input and the parsed host to exclude aliases and userinfo.
function isTailnetAddress(raw: string, url: URL): boolean {
  const match = /^http:\/\/(100\.(\d{2,3})\.\d{1,3}\.\d{1,3})(?:[/:?#]|$)/i.exec(raw);
  return !!match && match[1] === url.hostname && Number(match[2]) >= 64 && Number(match[2]) <= 127;
}

export function radarConfig(raw: unknown): RadarConfig | null {
  const data = raw as Partial<RadarConfig> | null;
  const url = link(data?.url, false);
  const token = string(data?.token);
  if (!url || /\s/.test(token)) return null;
  if (token && !url.startsWith("https:") && !isTailnetAddress(string(data?.url), new URL(url))) return null;
  return { url, token };
}

function timestamp(value: unknown, fallback: number): number {
  const time = Date.parse(string(value));
  return Number.isFinite(time) ? time : fallback;
}

const rank = { critical: 0, warning: 1, info: 2 };

// Paper Planner feeds can also be a bare array without a generation time.
export function parseRadarFeed(raw: unknown, fetchedAt: number): RadarFeed | null {
  const data = (Array.isArray(raw) ? { items: raw } : raw) as Record<string, unknown> | null;
  if (!Array.isArray(data?.items)) return null;
  const items: RadarItem[] = [];
  for (const entry of data.items) {
    const title = string(entry?.title);
    if (!title) continue;
    items.push({
      id: string(entry.id) || title,
      title,
      detail: string(entry.detail),
      url: link(entry.url, true),
      severity: entry.severity === "critical" || entry.severity === "warning" ? entry.severity : "info",
      since: timestamp(entry.since, Infinity)
    });
  }
  if (data.items.length && !items.length) return null;
  items.sort((a, b) => rank[a.severity] - rank[b.severity] || a.since - b.since || a.title.localeCompare(b.title));
  return { updated: timestamp(data.generatedAt, fetchedAt), items };
}

export function radarSnoozes(raw: unknown, today: string): Set<string> {
  const saved = raw as { day?: string; ids?: string[] } | null;
  return new Set(saved?.day === today && Array.isArray(saved.ids) ? saved.ids : []);
}
