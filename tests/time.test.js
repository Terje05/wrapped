import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offset, localDay, localHour, weekday, dayStart, periodRange, HOUR, DAY } from '../js/time.js';

const utc = (s) => Date.parse(s);

test('offset matches Intl for every hour 2008–2035', () => {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', timeZoneName: 'shortOffset' });
  for (let ms = utc('2008-01-01T00:00:00Z'); ms < utc('2036-01-01T00:00:00Z'); ms += HOUR) {
    const name = fmt.formatToParts(ms).find((p) => p.type === 'timeZoneName').value; // "GMT+1" / "GMT+2"
    assert.equal(offset(ms), Number(name.slice(4)) * HOUR, new Date(ms).toISOString());
  }
});

test('summer time starts: 29.03.2026 has 23 hours', () => {
  const day = localDay(utc('2026-03-29T12:00:00Z'));
  assert.equal(dayStart(day), utc('2026-03-28T23:00:00Z'));
  assert.equal(dayStart(day + 1), utc('2026-03-29T22:00:00Z'));
  assert.equal(localHour(utc('2026-03-29T00:59:59Z')), 1);
  assert.equal(localHour(utc('2026-03-29T01:00:00Z')), 3); // 02:00 does not exist
});

test('summer time ends: 25.10.2026 has 25 hours', () => {
  const day = localDay(utc('2026-10-25T12:00:00Z'));
  assert.equal(dayStart(day), utc('2026-10-24T22:00:00Z'));
  assert.equal(dayStart(day + 1), utc('2026-10-25T23:00:00Z'));
  assert.equal(localHour(utc('2026-10-25T00:30:00Z')), 2); // first 02:30 (CEST)
  assert.equal(localHour(utc('2026-10-25T01:30:00Z')), 2); // second 02:30 (CET)
});

test('week runs Monday 00:00 to Sunday 23:59 Berlin time, across summer time start', () => {
  // Wednesday 01.04.2026 → week from Monday 30.03.2026 00:00 CEST = 29.03. 22:00 UTC
  const r = periodRange('week', utc('2026-04-01T12:00:00Z'));
  assert.equal(r.from, utc('2026-03-29T22:00:00Z'));
  // previous week starts Monday 23.03.2026 00:00 CET
  assert.equal(r.prevFrom, utc('2026-03-22T23:00:00Z'));
  // Sunday 29.03. 23:59 belongs to the old week, Monday 00:00 to the new one
  assert.equal(weekday(localDay(utc('2026-03-29T21:59:00Z'))), 6);
  assert.equal(weekday(localDay(utc('2026-03-29T22:00:00Z'))), 0);
});

test('week across summer time end', () => {
  // Monday 26.10.2026 00:00 CET = 25.10. 23:00 UTC
  const r = periodRange('week', utc('2026-10-27T09:00:00Z'));
  assert.equal(r.from, utc('2026-10-25T23:00:00Z'));
  assert.equal(r.prevFrom, utc('2026-10-18T22:00:00Z')); // Monday 19.10. 00:00 CEST
});

test('year boundaries in Berlin time', () => {
  const r = periodRange(2025, utc('2026-06-01T00:00:00Z'));
  assert.equal(r.from, utc('2024-12-31T23:00:00Z'));
  assert.equal(r.to, utc('2025-12-31T23:00:00Z'));
  assert.equal(r.prevFrom, utc('2023-12-31T23:00:00Z'));
  assert.equal(r.prevTo, r.from);
  // 31.12.2025 23:59:59 Berlin still belongs to 2025
  const last = utc('2025-12-31T22:59:59Z');
  assert.ok(last >= r.from && last < r.to);
  assert.ok(!(utc('2025-12-31T23:00:00Z') < r.to));
});

test('running year is compared with the same part of the previous year', () => {
  const now = utc('2026-07-15T10:00:00Z'); // 12:00 CEST
  const r = periodRange('year', now);
  assert.equal(r.from, utc('2025-12-31T23:00:00Z'));
  assert.equal(r.to, now);
  assert.equal(r.prevFrom, utc('2024-12-31T23:00:00Z'));
  assert.equal(r.prevTo, utc('2025-07-15T10:00:00Z'));
  assert.deepEqual(periodRange(2026, now), r);
});

test('today and month compare with the same time of the previous period', () => {
  const now = utc('2026-03-30T08:00:00Z'); // Monday 10:00 CEST, the day after the switch
  const day = periodRange('today', now);
  assert.equal(day.from, utc('2026-03-29T22:00:00Z'));
  assert.equal(day.prevFrom, utc('2026-03-28T23:00:00Z'));
  assert.equal(day.prevTo, utc('2026-03-29T08:00:00Z')); // Sunday 10:00 CEST

  const month = periodRange('month', utc('2026-03-31T10:00:00Z'));
  assert.equal(month.from, utc('2026-02-28T23:00:00Z'));
  assert.equal(month.prevFrom, utc('2026-01-31T23:00:00Z'));
  assert.equal(month.prevTo, month.from); // February is shorter: capped at its end
});

test('last 7 and 30 days, total', () => {
  const now = utc('2026-12-20T12:00:00Z');
  const r7 = periodRange('last7', now);
  assert.equal(r7.from, now - 7 * DAY);
  assert.equal(r7.prevFrom, now - 14 * DAY);
  assert.equal(r7.prevTo, r7.from);
  assert.equal(periodRange('last30', now).from, now - 30 * DAY);
  assert.equal(periodRange('all', now).prevFrom, null);
});
