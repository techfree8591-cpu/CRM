// ============================================================
// TIMEZONE HELPERS (no external deps - Intl based)
//
// Supabase stores TIMESTAMPTZ (UTC). "Today / this week / this
// month" boundaries and day-bucketing must be computed in the
// user's PROFILE timezone (profile.timezone, default 'UTC').
//
// These helpers convert between:
//   - an instant (UTC Date) and wall-clock parts in a timezone
//   - a wall-clock date+time in a timezone and the UTC instant
// ============================================================

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Wall-clock calendar parts of an instant, as seen in `timeZone`. */
export function datePartsInTimeZone(date: Date, timeZone: string): {
  y: number;
  mo: number; // 0-based month
  d: number;
  h: number;
  mi: number;
  s: number;
} {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts: Record<string, string> = {};
  for (const p of dtf.formatToParts(date)) parts[p.type] = p.value;
  let hour = Number(parts.hour);
  if (hour === 24) hour = 0; // some engines emit '24' at midnight
  return {
    y: Number(parts.year),
    mo: Number(parts.month) - 1,
    d: Number(parts.day),
    h: hour,
    mi: Number(parts.minute),
    s: Number(parts.second),
  };
}

/** UTC offset (ms) of `timeZone` at the given instant. */
export function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const { y, mo, d, h, mi, s } = datePartsInTimeZone(date, timeZone);
  return Date.UTC(y, mo, d, h, mi, s) - date.getTime();
}

/**
 * UTC instant corresponding to a wall-clock time in `timeZone`.
 * Iterates once to converge across DST boundaries.
 */
function zonedTimeToUtc(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  timeZone: string
): number {
  const target = Date.UTC(y, mo, d, h, mi, s);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const offset = getTimeZoneOffsetMs(new Date(guess), timeZone);
    const corrected = target - offset;
    if (corrected === guess) break;
    guess = corrected;
  }
  return guess;
}

/** Wall-clock 'yyyy-MM-dd' of an instant as seen in `timeZone`. */
export function dateKeyInTimeZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Local midnight (as a UTC instant) of the day containing `date`, in `timeZone`. */
export function startOfDayInTimeZone(date: Date, timeZone: string): Date {
  const { y, mo, d } = datePartsInTimeZone(date, timeZone);
  return new Date(zonedTimeToUtc(y, mo, d, 0, 0, 0, timeZone));
}

/** Day-of-week (0=Sun..6=Sat) of an instant as seen in `timeZone`. */
export function dayOfWeekInTimeZone(date: Date, timeZone: string): number {
  const label = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
  }).format(date);
  return WEEKDAY_INDEX[label] ?? 0;
}

/** Start of the week (Mon or Sun) containing `date`, in `timeZone`. */
export function startOfWeekInTimeZone(
  date: Date,
  timeZone: string,
  weekStartsOn: 0 | 1 = 1
): Date {
  const start = startOfDayInTimeZone(date, timeZone);
  const dow = dayOfWeekInTimeZone(start, timeZone);
  const diff = (dow - weekStartsOn + 7) % 7;
  return new Date(start.getTime() - diff * 86_400_000);
}

/** Start of the month containing `date`, in `timeZone`. */
export function startOfMonthInTimeZone(date: Date, timeZone: string): Date {
  const { y, mo } = datePartsInTimeZone(date, timeZone);
  return new Date(zonedTimeToUtc(y, mo, 1, 0, 0, 0, timeZone));
}

/** UTC instant for a wall-clock date ('yyyy-MM-dd') + time ('HH:mm') in `timeZone`. */
export function zonedDateTimeToUtc(
  dateKey: string,
  time: string,
  timeZone: string
): Date {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(zonedTimeToUtc(y, mo - 1, d, h || 0, mi || 0, 0, timeZone));
}

/** Format an instant in `timeZone` using a small set of display patterns. */
export function formatInTimeZone(
  date: Date,
  timeZone: string,
  pattern: 'MMM d' | 'h:mm a' | 'MMM d, h:mm a' | 'EEE, MMM d' | 'EEE, MMM d, h:mm a' | 'yyyy-MM-dd'
): string {
  const options: Intl.DateTimeFormatOptions = {
    timeZone,
  };
  switch (pattern) {
    case 'MMM d':
      options.month = 'short';
      options.day = 'numeric';
      break;
    case 'h:mm a':
      options.hour = 'numeric';
      options.minute = '2-digit';
      options.hour12 = true;
      break;
    case 'MMM d, h:mm a':
      options.month = 'short';
      options.day = 'numeric';
      options.hour = 'numeric';
      options.minute = '2-digit';
      options.hour12 = true;
      break;
    case 'EEE, MMM d':
      options.weekday = 'short';
      options.month = 'short';
      options.day = 'numeric';
      break;
    case 'EEE, MMM d, h:mm a':
      options.weekday = 'short';
      options.month = 'short';
      options.day = 'numeric';
      options.hour = 'numeric';
      options.minute = '2-digit';
      options.hour12 = true;
      break;
    case 'yyyy-MM-dd':
      return dateKeyInTimeZone(date, timeZone);
  }
  return new Intl.DateTimeFormat('en-US', options).format(date);
}
