// Calendar days are stored as UTC day numbers to avoid daylight-saving offsets.
const dayInMs = 86_400_000;
const weekdayFormat = new Intl.DateTimeFormat("ja-JP", {
  weekday: "short",
  timeZone: "UTC",
});

export function calendarDay(year: number, month: number, date: number) {
  return Date.UTC(year, month, date) / dayInMs;
}

export function dayToDate(day: number) {
  return new Date(day * dayInMs);
}

export function deliveryWeekBounds(day: number) {
  const first = day - ((dayToDate(day).getUTCDay() + 6) % 7);
  return { first, last: first + 6 };
}

export function today() {
  const now = new Date();
  return calendarDay(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatCalendarDate(day: number, includeYear = false) {
  const date = dayToDate(day);
  const year = includeYear ? `${date.getUTCFullYear()}年` : "";
  return `${year}${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}

export function formatDay(day: number, includeYear = false) {
  return `${formatCalendarDate(day, includeYear)}（${weekdayFormat.format(dayToDate(day))}）`;
}

export function isoDay(day: number) {
  return dayToDate(day).toISOString().slice(0, 10);
}

export function parseIsoDay(value: string) {
  const day = Date.parse(`${value}T00:00:00Z`) / dayInMs;
  return Number.isFinite(day) && isoDay(day) === value ? day : undefined;
}
