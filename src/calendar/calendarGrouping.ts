import type { CalendarEvent } from "./calendarTypes";
import {
  getCalendarTaskDateUnion,
  groupCalendarEventsByDate
} from "./calendarUtils";

export function groupVisibleCalendarEvents(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  return groupCalendarEventsByDate(events);
}

export function collectUpcomingSectionDates(
  taskDates: Iterable<string>,
  calendarDates: Iterable<string>
): string[] {
  return getCalendarTaskDateUnion(taskDates, calendarDates);
}

export function upcomingCalendarEvents(events: CalendarEvent[], now = Date.now()) {
  let nextExpiry = Infinity;
  const visible = events.filter(event => {
    if (event.allDay || !event.end) return true;
    const expiresAt = Date.parse(event.end) + 60 * 60 * 1000;
    if (!Number.isFinite(expiresAt)) return true;
    if (expiresAt <= now) return false;
    nextExpiry = Math.min(nextExpiry, expiresAt);
    return true;
  });
  return { events: visible, nextExpiry };
}
