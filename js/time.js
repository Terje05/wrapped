// Europe/Berlin time without Intl (fast enough for 200,000+ plays).
// EU rule since 1996: summer time from the last Sunday in March 01:00 UTC
// to the last Sunday in October 01:00 UTC.

export const HOUR = 3600e3;
export const DAY = 24 * HOUR;

function lastSunday(year, month) {
  const d = new Date(Date.UTC(year, month + 1, 0, 1)); // last day of the month, 01:00 UTC
  return d.getTime() - d.getUTCDay() * DAY;
}

const dstCache = new Map();
export function offset(ms) {
  const year = new Date(ms).getUTCFullYear();
  let dst = dstCache.get(year);
  if (!dst) dstCache.set(year, (dst = [lastSunday(year, 2), lastSunday(year, 9)]));
  return ms >= dst[0] && ms < dst[1] ? 2 * HOUR : HOUR;
}

// "Local ms": Berlin wall-clock time written as if it were UTC. Read it with getUTC* methods.
export const toLocal = (ms) => ms + offset(ms);
export function fromLocal(local) {
  const winter = local - HOUR;
  return offset(winter) === HOUR ? winter : local - 2 * HOUR;
}

export const localDay = (ms) => Math.floor(toLocal(ms) / DAY); // days since 1970-01-01 in Berlin
export const localHour = (ms) => Math.floor((toLocal(ms) % DAY) / HOUR);
export const weekday = (day) => (day + 3) % 7; // 0 = Monday (1970-01-01 was a Thursday)
export const dayStart = (day) => fromLocal(day * DAY);

// ISO calendar week of a Monday (local day): the week belongs to the year of its Thursday.
export function isoWeek(monday) {
  const thursday = monday + 3;
  const year = new Date(thursday * DAY).getUTCFullYear();
  return { year, week: Math.floor((thursday - Date.UTC(year, 0, 1) / DAY) / 7) + 1 };
}

// Time ranges [from, to) in UTC ms, with the previous range of equal length for comparison.
// Running periods (today, week, month, year) are compared with the same elapsed part of
// the previous period, e.g. Monday to Wednesday 14:00 with last Monday to Wednesday 14:00.
// kind: 'today' | 'week' | 'month' | 'year' | 'last7' | 'last30' | 'all' | a year number.
export function periodRange(kind, now = Date.now()) {
  const local = toLocal(now);
  const d = new Date(local);
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  const day = Math.floor(local / DAY);

  if (kind === 'all') return { from: -Infinity, to: now, prevFrom: null, prevTo: null };
  if (kind === 'last7' || kind === 'last30') {
    const len = (kind === 'last7' ? 7 : 30) * DAY;
    return { from: fromLocal(local - len), to: now, prevFrom: fromLocal(local - 2 * len), prevTo: fromLocal(local - len) };
  }
  if (typeof kind === 'number' && kind !== y) {
    return {
      from: fromLocal(Date.UTC(kind, 0, 1)),
      to: fromLocal(Date.UTC(kind + 1, 0, 1)),
      prevFrom: fromLocal(Date.UTC(kind - 1, 0, 1)),
      prevTo: fromLocal(Date.UTC(kind, 0, 1)),
    };
  }
  let start, prevStart;
  if (kind === 'today') [start, prevStart] = [day * DAY, (day - 1) * DAY];
  else if (kind === 'week') [start, prevStart] = [(day - weekday(day)) * DAY, (day - weekday(day) - 7) * DAY];
  else if (kind === 'month') [start, prevStart] = [Date.UTC(y, m, 1), Date.UTC(y, m - 1, 1)];
  else [start, prevStart] = [Date.UTC(y, 0, 1), Date.UTC(y - 1, 0, 1)]; // 'year' or the current year
  return {
    from: fromLocal(start),
    to: now,
    prevFrom: fromLocal(prevStart),
    prevTo: fromLocal(Math.min(prevStart + (local - start), start)),
  };
}

// Month ("2026-11") and year ("2026") a week belongs to: those of its Thursday, as with calendar weeks.
export const weekMonth = (monday) => new Date((monday + 3) * DAY).toISOString().slice(0, 7);
export const weekYear = (monday) => weekMonth(monday).slice(0, 4);
