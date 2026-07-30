const WEEKDAY_JP = ["日", "月", "火", "水", "木", "金", "土"];

export function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, amount: number): Date {
  const next = startOfDay(date);
  next.setDate(next.getDate() + amount);
  return next;
}

/** Week starts on Sunday. */
export function startOfWeek(date: Date): Date {
  return addDays(date, -date.getDay());
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

export function daysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function isSameDate(a: Date, b: Date): boolean {
  return dateKey(a) === dateKey(b);
}

export function weekdayJP(date: Date): string {
  return WEEKDAY_JP[date.getDay()];
}

export function formatMonthDayJP(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export function formatYearMonthJP(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月`;
}

export function formatFullDateJP(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日(${weekdayJP(date)})`;
}

export function minutesToTimeLabel(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function timeLabelToMinutes(label: string): number {
  const [h, m] = label.split(":").map(Number);
  return h * 60 + m;
}
