export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const DAY_MS = 86400000;

export function toIstYmd(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function istStartOfDay(ymd: string): Date {
  return new Date(`${ymd}T00:00:00+05:30`);
}

/**
 * Returns the UTC Date representing Saturday 00:00:00+05:30 for the
 * reporting week containing `input`.
 */
export function getSaturdayWeekStart(input: Date): Date {
  const ymd = toIstYmd(input);
  const start = istStartOfDay(ymd);
  const istDay = new Date(start.getTime() + IST_OFFSET_MS).getUTCDay(); // 0=Sun..6=Sat
  const diffToSaturday = -((istDay + 1) % 7);
  start.setTime(start.getTime() + diffToSaturday * DAY_MS);
  return start;
}
