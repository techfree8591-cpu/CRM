// ============================================================
// ANALYTICS DATE RANGES (timezone-aware)
//
// All range boundaries are computed in the user's PROFILE
// timezone (profile.timezone, default 'UTC') using the shared
// helpers in lib/timezone.ts — the same timezone behavior the
// Time Tracker already uses for its today/week/month totals.
//
// A "resolved range" always carries:
//   start / end   — UTC instants ([start, end) semantics)
//   startKey      — wall-clock 'yyyy-MM-dd' of the start day
//   endKey        — wall-clock 'yyyy-MM-dd' EXCLUSIVE (for the
//                   date-only columns: expense.date, due_date)
//   prevStart     — start of the equally-long period before it
//
// The aggregator splits a single fetch window
// [prevStart, end] so current AND previous-period numbers come
// from the same queries (no double fetching).
// ============================================================

import { addMonths, addYears, format } from 'date-fns';
import {
  dateKeyInTimeZone,
  startOfDayInTimeZone,
  startOfMonthInTimeZone,
  startOfWeekInTimeZone,
  zonedDateTimeToUtc,
} from './timezone';
import type { AnalyticsPreset } from '../validations/analytics';

export interface ResolvedRange {
  preset: AnalyticsPreset;
  start: Date; // inclusive UTC instant
  end: Date; // exclusive UTC instant
  startKey: string; // yyyy-MM-dd (inclusive)
  endKey: string; // yyyy-MM-dd (exclusive)
  prevStart: Date; // start of the previous equal-length period
  prevStartKey: string; // yyyy-MM-dd (inclusive) of prev period
  label: string; // human label for the selector
}

// ------------------------------------------------------------
// small key helpers (UTC-midnight Dates avoid local-timezone
// parsing pitfalls entirely — we only ever read y/m/d off them)
// ------------------------------------------------------------

function keyToUtcDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d || 1)); // month-only keys default to day 1
}

function shiftKey(key: string, days: number): string {
  return format(addDaysUtc(keyToUtcDate(key), days), 'yyyy-MM-dd');
}

function addDaysUtc(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function shiftMonthKey(key: string, months: number): string {
  return format(addMonths(keyToUtcDate(key), months), 'yyyy-MM');
}

/** UTC instant of wall-clock midnight of `dateKey` in `timeZone`. */
function dayStart(key: string, timeZone: string): Date {
  return zonedDateTimeToUtc(key, '00:00', timeZone);
}

/** Month key ('yyyy-MM') of "now" as seen in the user's timezone. */
function currentMonthKey(timeZone: string): string {
  return dateKeyInTimeZone(new Date(), timeZone).slice(0, 7);
}

/** Day key ('yyyy-MM-dd') of "now" in the user's timezone. */
export function todayKeyInTimeZone(timeZone: string): string {
  return dateKeyInTimeZone(new Date(), timeZone);
}

// ------------------------------------------------------------
// RANGE RESOLUTION
// ------------------------------------------------------------

/**
 * Resolve a preset + optional custom dates into concrete UTC
 * boundaries. Returns null when a custom range is incomplete or
 * invalid (the caller falls back to a sensible default).
 */
export function resolveAnalyticsRange(
  preset: AnalyticsPreset,
  customStart: string | undefined,
  customEnd: string | undefined,
  timeZone: string
): ResolvedRange | null {
  const now = new Date();
  const thisMonthStartKey = `${currentMonthKey(timeZone)}-01`;

  let start: Date;
  let startKey: string;
  let endKey: string;
  let label: string;

  switch (preset) {
    case 'today': {
      start = startOfDayInTimeZone(now, timeZone);
      startKey = dateKeyInTimeZone(start, timeZone);
      endKey = shiftKey(startKey, 1);
      label = 'Today';
      break;
    }
    case 'this_week': {
      start = startOfWeekInTimeZone(now, timeZone, 1);
      startKey = dateKeyInTimeZone(start, timeZone);
      endKey = shiftKey(startKey, 7);
      label = 'This week';
      break;
    }
    case 'this_month': {
      start = startOfMonthInTimeZone(now, timeZone);
      startKey = dateKeyInTimeZone(start, timeZone);
      endKey = `${shiftMonthKey(startKey, 1)}-01`;
      label = 'This month';
      break;
    }
    case 'last_month': {
      const lastMonthStartKey = `${shiftMonthKey(thisMonthStartKey, -1)}-01`;
      start = dayStart(lastMonthStartKey, timeZone);
      startKey = lastMonthStartKey;
      endKey = thisMonthStartKey;
      label = 'Last month';
      break;
    }
    case 'last_3_months': {
      const startKeyMonth = shiftMonthKey(thisMonthStartKey, -2);
      startKey = `${startKeyMonth}-01`;
      start = dayStart(startKey, timeZone);
      endKey = `${shiftMonthKey(thisMonthStartKey, 1)}-01`;
      label = 'Last 3 months';
      break;
    }
    case 'last_6_months': {
      const startKeyMonth = shiftMonthKey(thisMonthStartKey, -5);
      startKey = `${startKeyMonth}-01`;
      start = dayStart(startKey, timeZone);
      endKey = `${shiftMonthKey(thisMonthStartKey, 1)}-01`;
      label = 'Last 6 months';
      break;
    }
    case 'this_year': {
      const year = Number(currentMonthKey(timeZone).slice(0, 4));
      startKey = `${year}-01-01`;
      start = dayStart(startKey, timeZone);
      endKey = format(addYears(keyToUtcDate(startKey), 1), 'yyyy-MM-dd');
      label = 'This year';
      break;
    }
    case 'custom': {
      if (!customStart || !customEnd || !customStart || !customEnd) return null;
      if (customStart > customEnd) return null;
      startKey = customStart;
      start = dayStart(startKey, timeZone);
      endKey = shiftKey(customEnd, 1);
      label = 'Custom range';
      break;
    }
  }

  const end = dayStart(endKey, timeZone);

  // Previous period: the equally-long window immediately before.
  const lengthMs = end.getTime() - start.getTime();
  const prevStart = new Date(start.getTime() - lengthMs);
  const prevStartKey = dateKeyInTimeZone(prevStart, timeZone);

  return {
    preset,
    start,
    end,
    startKey,
    endKey,
    prevStart,
    prevStartKey,
    label,
  };
}

// ------------------------------------------------------------
// BUCKET SERIES (day / week / month)
// ------------------------------------------------------------

export type BucketGranularity = 'day' | 'week' | 'month';

/** Pick a bucket granularity from the range length (days). */
export function pickGranularity(days: number): BucketGranularity {
  if (days <= 40) return 'day';
  if (days <= 200) return 'week';
  return 'month';
}

export interface BucketPoint {
  key: string; // yyyy-MM-dd (day/week-start) or yyyy-MM (month)
  label: string; // display label ("Aug 9", "Aug 5", "Aug")
}

/** Build the ordered bucket list covering [startKey, endKey). */
export function buildBucketSeries(
  startKey: string,
  endKey: string,
  granularity: BucketGranularity,
  timeZone: string
): BucketPoint[] {
  const points: BucketPoint[] = [];

  if (granularity === 'day') {
    let key = startKey;
    let guard = 0;
    while (key < endKey && guard < 400) {
      points.push({
        key,
        label: format(keyToUtcDate(key), 'MMM d'),
      });
      key = shiftKey(key, 1);
      guard += 1;
    }
    return points;
  }

  if (granularity === 'week') {
    // Anchor: the Monday of the week containing startKey (wall clock).
    const anchor = startOfWeekInTimeZone(dayStart(startKey, timeZone), timeZone, 1);
    let anchorKey = dateKeyInTimeZone(anchor, timeZone);
    let guard = 0;
    while (anchorKey < endKey && guard < 200) {
      points.push({
        key: anchorKey,
        label: format(keyToUtcDate(anchorKey), 'MMM d'),
      });
      anchorKey = shiftKey(anchorKey, 7);
      guard += 1;
    }
    return points;
  }

  // month
  let monthKey = startKey.slice(0, 7);
  const endMonthKey = endKey.slice(0, 7);
  let guard = 0;
  while (monthKey < endMonthKey && guard < 60) {
    points.push({
      key: monthKey,
      label: format(keyToUtcDate(`${monthKey}-01`), 'MMM'),
    });
    monthKey = shiftMonthKey(monthKey, 1);
    guard += 1;
  }
  return points;
}

// ------------------------------------------------------------
// INSTANT / KEY BUCKET PLACEMENT
// ------------------------------------------------------------

/** Wall-clock day key of a UTC instant in `timeZone`. */
export function instantDayKey(iso: string, timeZone: string): string {
  return dateKeyInTimeZone(new Date(iso), timeZone);
}

/** Week-start key of the wall-clock day containing `iso`. */
export function instantWeekKey(iso: string, timeZone: string): string {
  const start = startOfWeekInTimeZone(new Date(iso), timeZone, 1);
  return dateKeyInTimeZone(start, timeZone);
}

/** Month key ('yyyy-MM') of the wall-clock day containing `iso`. */
export function instantMonthKey(iso: string, timeZone: string): string {
  return dateKeyInTimeZone(new Date(iso), timeZone).slice(0, 7);
}
