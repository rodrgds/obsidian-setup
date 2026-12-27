import type { CalendarEvent } from "../../calendar/calendarTypes";
import type { IcalCalendarFeed } from "../../calendar/calendarTypes";
import { resolveCalendarEventDestination } from "../../calendar/calendarEventDestinations";
import { meetingLink } from "../../calendar/meetingLinks";
import { openExternalUrl } from "../../calendar/externalLinks";
import { formatCalendarEventTime } from "../../calendar/calendarUtils";
import { createBelkiIcon } from "../../ui/components/BelkiIcon";

export function renderCalendarEventRow(
  parent: HTMLElement,
  event: CalendarEvent,
  feed: IcalCalendarFeed | undefined
): HTMLElement {
  const eventTime = formatCalendarEventTime(event);
  const destination = resolveCalendarEventDestination(event, feed);
  const accessibilityLabel = calendarEventAccessibilityLabel(event, eventTime);
  const synced = event.feedId.startsWith("vault:");
  const row = parent.createDiv({ cls: "belki-calendar-event-row" });
  const action = destination ? row.createEl("button", {
    cls: "belki-calendar-open",
    attr: {
      type: "button",
      "aria-label": (synced ? "Open in Google Calendar, " : "Open calendar event, ") + accessibilityLabel
    }
  }) : row.createDiv({ cls: "belki-calendar-open" });
  action.title = accessibilityLabel;
  if (destination) {
    action.onclick = () => void openExternalUrl(destination.url);
  }

  action.createSpan({
    cls: "belki-calendar-event-color",
    attr: { "aria-hidden": "true" }
  }).setCssProps({ "--belki-calendar-color": event.calendarColor });

  action.createSpan({
    cls: "belki-calendar-event-time",
    text: eventTime
  });

  action.createSpan({
    cls: "belki-calendar-event-title",
    text: event.title
  });

  const url = meetingLink(event.joinUrl);
  if (url) {
    const join = row.createEl("button", {
      cls: "belki-calendar-join",
      text: "Join",
      attr: { type: "button", "aria-label": "Join " + event.title, title: new URL(url).hostname }
    });
    join.onclick = () => void openExternalUrl(url);
  } else if (destination && !synced) {
    createBelkiIcon(action, "external-link", {
      className: "belki-calendar-event-link-icon",
      size: 14
    });
  }

  return row;
}

function calendarEventAccessibilityLabel(event: CalendarEvent, eventTime: string): string {
  return [
    eventTime,
    event.title,
    calendarNameForLabel(event.calendarName)
  ].filter(Boolean).join(", ");
}

function calendarNameForLabel(name: string): string {
  return /\bcalendar\b/i.test(name) ? name : `${name} calendar`;
}
