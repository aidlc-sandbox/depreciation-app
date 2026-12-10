/**
 * The offset of a fixed time zone in minutes, as `formatDate` takes it (`+0200`, `-05:30`, `UTC`,
 * `GMT`), or `null` for the browser's own time zone.
 */
function offsetOf(zone: string | undefined): number | null {
  if (zone === undefined) return null;
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
  if (match === null) return 0;
  return (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]));
}

function instant(day: string, time: [number, number, number, number], zone: string | undefined): string {
  const [year, month, date] = day.split('-').map(Number);
  const offset = offsetOf(zone);
  if (offset === null) return new Date(year, month - 1, date, ...time).toISOString();
  return new Date(Date.UTC(year, month - 1, date, ...time) - offset * 60_000).toISOString();
}

/** The first instant of a calendar day (`yyyy-MM-dd`) in the user's local time (DEP-BR-123), as a UTC date-time. */
export function startOfLocalDay(day: string, zone?: string): string {
  return instant(day, [0, 0, 0, 0], zone);
}

/** The last instant of a calendar day (`yyyy-MM-dd`) in the user's local time (DEP-BR-123), as a UTC date-time. */
export function endOfLocalDay(day: string, zone?: string): string {
  return instant(day, [23, 59, 59, 999], zone);
}
