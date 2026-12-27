import { isIsoDate } from "../dateUtils";
import type { CalendarEvent } from "./calendarTypes";

export interface CalendarSnapshot {
  day: string;
  events: CalendarEvent[];
  names: string[];
}

// Treat synced JSON as untrusted. In particular it cannot supply URLs, CSS or HTML.
export function parseCalendarSnapshot(raw: string): CalendarSnapshot {
  const snapshot = JSON.parse(raw);
  if (snapshot?.version !== 1 || typeof snapshot.day !== "string" || !isIsoDate(snapshot.day)
      || !Array.isArray(snapshot.events) || snapshot.events.length > 10000) {
    throw new Error("Unrecognized calendar snapshot");
  }
  const names: string[] = [];
  const colors = ["#6992e7", "#dd9251", "#46ac96", "#b487dd", "#d06a92"];
  const events = snapshot.events.map((row: Partial<CalendarEvent>, index: number): CalendarEvent => {
    const { calendarName, title, start, end, allDay } = row;
    const valid = (date: string) => typeof date === "string" && Number.isFinite(Date.parse(date)) &&
      (allDay ? isIsoDate(date) : date.endsWith("Z"));
    if (typeof calendarName !== "string" || typeof title !== "string" || !title.trim() ||
        typeof allDay !== "boolean" || !start || !valid(start) || (end !== undefined && !valid(end))) {
      throw new Error("Invalid calendar event");
    }
    if (!names.includes(calendarName)) names.push(calendarName);
    const feedId = "vault:" + calendarName;
    const id = feedId + ":" + index;
    return {
      id, uid: id, feedId, calendarId: feedId, calendarName,
      calendarColor: "",
      title, start, end, allDay
    };
  });
  names.sort();
  for (const event of events) event.calendarColor = colors[names.indexOf(event.calendarName) % colors.length];
  return { day: snapshot.day, events, names };
}
