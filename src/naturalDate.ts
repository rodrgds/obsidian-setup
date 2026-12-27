import { todayIso, toIsoDate } from "./dateUtils";

const weekdays = [
  ["sun", "sunday", "domingo"], ["mon", "monday", "segunda"], ["tue", "tuesday", "terca"],
  ["wed", "wednesday", "quarta"], ["thu", "thursday", "quinta"], ["fri", "friday", "sexta"],
  ["sat", "saturday", "sabado"]
];
const months = [
  ["jan", "january", "janeiro"], ["feb", "february", "fev", "fevereiro"],
  ["mar", "march", "marco"], ["apr", "april", "abr", "abril"], ["may", "mai", "maio"],
  ["jun", "june", "junho"], ["jul", "july", "julho"], ["aug", "august", "ago", "agosto"],
  ["sep", "sept", "september", "set", "setembro"], ["oct", "october", "out", "outubro"],
  ["nov", "november", "novembro"], ["dec", "december", "dez", "dezembro"]
];

function calendarDay(day: number, month: number, year: number | undefined, today: string): string | undefined {
  const [thisYear, thisMonth, thisDay] = today.split("-").map(Number);
  const passed = month < thisMonth || (month === thisMonth && day < thisDay);
  const date = new Date(year ?? (passed ? thisYear + 1 : thisYear), month - 1, day, 12);
  if (date.getMonth() + 1 !== month || date.getDate() !== day || (year && year !== date.getFullYear())) return;
  return toIsoDate(date);
}

/** Match a whole date expression. Task dates have day precision and use the local calendar. */
export function parseNaturalDate(text: string, today = todayIso()): string | undefined {
  const phrase = text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").replace(/^(on|by|para|na|no|ate) /, "");
  const date = new Date(today + "T12:00:00");
  const after = (days: number) => {
    date.setDate(date.getDate() + days);
    return toIsoDate(date);
  };
  const afterMonths = (months: number) => {
    const day = date.getDate();
    date.setMonth(date.getMonth() + months, 1);
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, last));
    return toIsoDate(date);
  };
  switch (phrase) {
    case "today": case "hoje": return today;
    case "tomorrow": case "tmr": case "tmrw": case "amanha": return after(1);
    case "day after tomorrow": case "depois de amanha": return after(2);
    case "next week": case "proxima semana": case "semana que vem": return after(7);
    case "next month": case "proximo mes": case "mes que vem": return afterMonths(1);
    case "next weekend": case "proximo fim de semana": return after((6 - date.getDay()) || 7);
  }

  const relative = /^(?:in|daqui a|em) (\d{1,3}|a|one|um|uma|two|dois|duas|three|tres) (days?|dias?|weeks?|semanas?|months?|mes|meses)$/.exec(phrase);
  if (relative) {
    const value = relative[1];
    const count = /^\d/.test(value) ? Number(value)
      : /^(two|dois|duas)$/.test(value) ? 2
      : /^(three|tres)$/.test(value) ? 3 : 1;
    if (/^m/.test(relative[2])) return afterMonths(count);
    return after(count * (/^(week|semana)/.test(relative[2]) ? 7 : 1));
  }

  const day = /^(?:(next|this|proxim[oa]|est[ae]) )?([a-z]+)(?:-feira)?$/.exec(phrase);
  if (day) {
    const weekday = weekdays.findIndex(names => names.includes(day[2]));
    if (weekday < 0) return;
    const distance = (weekday - date.getDay() + 7) % 7;
    return after(distance || (day[1]?.match(/^(next|proxim)/) ? 7 : 0));
  }

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(phrase);
  if (iso) return calendarDay(Number(iso[3]), Number(iso[2]), Number(iso[1]), today);
  const numeric = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(phrase);
  if (numeric) return calendarDay(Number(numeric[1]), Number(numeric[2]), numeric[3] ? Number(numeric[3]) : undefined, today);
  const named = /^(?:(\d{1,2})(?:st|nd|rd|th)? (?:de |of )?([a-z]+)|([a-z]+) (\d{1,2})(?:st|nd|rd|th)?)(?:,? (?:de )?(\d{4}))?$/.exec(phrase);
  if (!named) return;
  const month = months.findIndex(names => names.includes(named[2] || named[3])) + 1;
  if (month) return calendarDay(Number(named[1] || named[4]), month, named[5] ? Number(named[5]) : undefined, today);
}

/** Only consume a trailing phrase when there is a separate task title. */
export function parseTaskDate(title: string, today = todayIso()): { title: string; due?: string } {
  const words = title.trim().split(/\s+/);
  // Longest supported phrase is "para 2 de janeiro de 2027".
  for (let i = Math.max(0, words.length - 6); i < words.length; i++) {
    const due = parseNaturalDate(words.slice(i).join(" "), today);
    if (!due) continue;
    if (!i || /^(every|each|cada|todas?|todos?|last|not)$/i.test(words[i - 1])) break;
    return { title: words.slice(0, i).join(" "), due };
  }
  return { title };
}

/** Picker choices win over suggestions. Clearing a suggestion keeps the words as title text. */
export class TitleDate {
  private picked?: string;
  private ignored?: string;
  private suggestion?: string;

  pick(due: string): void {
    this.picked = due;
    if (!due) this.ignored = this.suggestion;
  }

  resolve(title: string, today = todayIso()): { title: string; due?: string } {
    const parsed = parseTaskDate(title, today);
    this.suggestion = parsed.due;
    if (this.ignored !== parsed.due) this.ignored = undefined;
    if (this.ignored || !parsed.due) return { title, due: this.picked };
    return { title: parsed.title, due: this.picked || parsed.due };
  }
}
