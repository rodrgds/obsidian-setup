// Both iCal invites and the synced JSON can contain arbitrary third-party text.
// Accept only known call routes, never links to arbitrary pages or redirectors.
export function meetingLink(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 4096 || !value.startsWith("https://")) return;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return;
  }
  if (url.username || url.password || url.port) return;
  const { hostname, pathname } = url;
  if (hostname === "meet.google.com" && /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/i.test(pathname)) {
    return url.origin + pathname;
  }
  if (
    /^(?:[a-z0-9-]+\.)?zoom\.(us|com)$/.test(hostname) &&
    /^\/(?:j\/\d{6,15}|my\/[\w.-]+)\/?$/.test(pathname)
  ) {
    return url.href;
  }
  if (
    (hostname === "teams.microsoft.com" || hostname === "teams.live.com") &&
    /^\/(?:l\/meetup-join\/[^/]+\/[^/]+|meet\/\d+)\/?$/.test(pathname)
  )
    return url.href;
}

export function findMeetingLink(fields: string[]): string | undefined {
  for (const field of fields) {
    for (const match of field.matchAll(/https:\/\/[^\s<>"'\\]+/gi)) {
      const url = meetingLink(match[0].replace(/[.,;:)\]]+$/, "").replace(/&amp;/g, "&"));
      if (url) return url;
    }
  }
}

// Google native event links use the occurrence's original start even after a move.
export function googleEventRef(uid: string, calendar: string, occurrence?: string): string | undefined {
  const match = /^([a-z0-9_-]+)@google\.com$/i.exec(uid);
  if (!match || !/^[\w.+-]+@[\w.-]+$/.test(calendar)) return;
  const id = match[1] + (occurrence ? "_" + occurrence : "");
  return btoa(id + " " + calendar.replace(/@gmail\.com$/, "@m")).replace(/=+$/, "");
}
