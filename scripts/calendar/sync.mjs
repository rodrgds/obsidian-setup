import { googleEventRef } from "../../src/calendar/meetingLinks";
import { readFile, readdir, rename, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { parseIcalFeed } from "../../src/calendar/icalParser";
import { addDaysIso } from "../../src/dateUtils";

// Only Google private iCal subscription addresses provisioned outside the vault.
async function fetchCalendar(file, range) {
  const name = file.slice(0, -4);
  const url = (await readFile("/config/" + file, "utf8")).trim();
  if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/?#]+\/private-[a-zA-Z0-9]+\/basic\.ics$/.test(url)) {
    throw new Error("invalid address");
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(45000), redirect: "error" });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 24 * 1024 * 1024) throw new Error("feed too large");
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks).toString();
  if (!body.includes("END:VCALENDAR")) throw new Error("incomplete response");
  const parsed = parseIcalFeed(body, { id: name, name }, range);
  if (!parsed.events.length && parsed.malformedEventCount) throw new Error("invalid events");
  console.log(file, parsed.events.length, "occurrences,", parsed.malformedEventCount, "unreadable");
  const calendar = decodeURIComponent(new URL(url).pathname.split("/")[3]);
  return parsed.events.map(event => ({
    ...event, googleRef: googleEventRef(event.uid, calendar, event.googleOccurrence)
  }));
}

async function sync() {
  const range = { startDate: addDaysIso(-1), endDate: addDaysIso(62) };
  const names = (await readdir("/config")).filter(name => name.endsWith(".url")).sort();
  if (!names.length) throw new Error("no calendars");
  const rows = new Map();
  for (const name of names) {
    const events = await fetchCalendar(name, range);
    for (const { uid, title, start, end, allDay, calendarName, joinUrl, googleRef } of events) {
      // Invitations forwarded to multiple calendars share their UID.
      const key = JSON.stringify([uid, start]);
      const row = rows.get(key) ?? { title, start, end, allDay, calendarName };
      row.joinUrl ??= joinUrl;
      row.googleRef ??= googleRef;
      rows.set(key, row);
    }
  }
  const events = Array.from(rows.values()).sort((a, b) => a.start.localeCompare(b.start));
  const path = "/output/events.json";
  const previous = await readFile(path, "utf8").catch(error => {
    if (error.code !== "ENOENT") throw error;
    return "{}";
  });
  const old = JSON.parse(previous);
  // A daily heartbeat lets devices flag stale data without syncing every poll.
  if (old.day === addDaysIso(0) && JSON.stringify(old.events) === JSON.stringify(events)) return;
  const data = JSON.stringify({ version: 1, day: addDaysIso(0), events });
  if (Buffer.byteLength(data) > 2_000_000) throw new Error("snapshot too large");
  const temp = "/output/.events-" + crypto.randomUUID();
  await writeFile(temp, data, { flag: "wx", mode: 0o600 });
  await rename(temp, path);
  console.log("Published", events.length, "events");
}

async function run() {
  do {
    try {
      await sync();
      if (process.argv.includes("--once")) return;
    } catch (error) {
      // Never log a thrown URL, response body or event title.
      const reason = /^HTTP \d{3}$/.test(error.message) ? error.message : error.name;
      console.error("Refresh failed, preserving last snapshot.", reason);
      if (process.argv.includes("--once")) { process.exitCode = 1; return; }
    }
    await wait(10 * 60 * 1000);
  } while (true);
}
void run();
