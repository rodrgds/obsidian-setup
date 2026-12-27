// Use calendar arithmetic in local time so DST never skips or duplicates a day.
function shift(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

function mondayOffset(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function calendarDays(anchor: Date, expanded: boolean): Date[] {
  const first = expanded ? new Date(anchor.getFullYear(), anchor.getMonth(), 1) : anchor;
  const offset = mondayOffset(first);
  const length = expanded
    ? 7 * Math.ceil((offset + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7)
    : 14;
  return Array.from({ length }, (_, index) => shift(first, index - offset));
}

export function pageDate(anchor: Date, direction: -1 | 1, expanded: boolean): Date {
  return expanded
    ? new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1)
    : shift(anchor, 14 * direction);
}

export function isoWeek(date: Date): number {
  // The Thursday determines which ISO year a week belongs to.
  const thursday = shift(date, 3 - mondayOffset(date));
  const year = thursday.getFullYear();
  const elapsed = Date.UTC(year, thursday.getMonth(), thursday.getDate()) - Date.UTC(year, 0, 1);
  return 1 + Math.floor(elapsed / (7 * 86400000));
}
