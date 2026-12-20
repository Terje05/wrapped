import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlay } from '../js/parse.js';
import { award, weeklyCharts } from '../js/stats.js';
import { isoWeek, localDay } from '../js/time.js';

const play = (at, track, ms = 60000, source = 'export') =>
  makePlay({ played_at: Date.parse(at), track_name: track, artist_name: 'A', ms_played: ms, source });
const times = (n, at, track, ms) => Array.from({ length: n }, () => play(at, track, ms));
const monday = (date) => localDay(Date.parse(date + 'T12:00:00Z'));

test('record awards: gold from 25, platinum from 50, one more platinum every 50', () => {
  assert.equal(award(24), null);
  assert.deepEqual(award(25), { kind: 'gold', times: 1 });
  assert.deepEqual(award(49), { kind: 'gold', times: 1 });
  assert.deepEqual(award(50), { kind: 'platinum', times: 1 });
  assert.deepEqual(award(99), { kind: 'platinum', times: 1 });
  assert.deepEqual(award(100), { kind: 'platinum', times: 2 });
  assert.deepEqual(award(175), { kind: 'platinum', times: 3 });
});

test('ISO calendar weeks, also at year boundaries', () => {
  assert.deepEqual(isoWeek(monday('2026-12-14')), { year: 2026, week: 51 });
  assert.deepEqual(isoWeek(monday('2026-12-28')), { year: 2026, week: 53 });
  assert.deepEqual(isoWeek(monday('2027-01-04')), { year: 2027, week: 1 });
  assert.deepEqual(isoWeek(monday('2024-12-30')), { year: 2025, week: 1 });
});

test('weekly charts: Monday to Sunday in Berlin, ranked by plays then time, with trend, peak and weeks', () => {
  const weeks = weeklyCharts([
    // Week of 2026-03-02: Sunday 23:30 Berlin (22:30 UTC) still belongs to it
    ...times(3, '2026-03-02T10:00:00Z', 'X'),
    ...times(2, '2026-03-08T22:30:00Z', 'Y'),
    ...times(2, '2026-03-03T10:00:00Z', 'Z', 30000), // same plays as Y, less time
    play('2026-03-03T11:00:00Z', 'X', 10000), // under 30 s: not counted
    // Next week: Y climbs to 1, X falls, W is new
    ...times(4, '2026-03-09T10:00:00Z', 'Y'),
    ...times(1, '2026-03-09T11:00:00Z', 'X'),
    ...times(2, '2026-03-10T11:00:00Z', 'W'),
    // A week later, after a gap: Z comes back
    ...times(1, '2026-03-23T10:00:00Z', 'Z'),
  ]);
  assert.deepEqual(weeks.map((w) => w.start), [monday('2026-03-02'), monday('2026-03-09'), monday('2026-03-23')]);
  const row = (w, e) => [e.track, e.plays, e.rank, e.prev, e.peak, e.weeks];
  assert.deepEqual(weeks[0].entries.map((e) => row(0, e)), [['X', 3, 1, 'new', 1, 1], ['Y', 2, 2, 'new', 2, 1], ['Z', 2, 3, 'new', 3, 1]]);
  assert.deepEqual(weeks[1].entries.map((e) => row(1, e)), [['Y', 4, 1, 2, 1, 2], ['W', 2, 2, 'new', 2, 1], ['X', 1, 3, 1, 1, 2]]);
  assert.deepEqual(weeks[2].entries.map((e) => row(2, e)), [['Z', 1, 1, 're', 1, 2]]);
});

test('weekly charts keep the top 20', () => {
  const plays = Array.from({ length: 25 }, (_, i) => times(30 - i, '2026-03-02T10:00:00Z', 'S' + i)).flat();
  const [week] = weeklyCharts(plays);
  assert.equal(week.entries.length, 20);
  assert.equal(week.entries[19].track, 'S19');
});

test('diamond from 500 streams, one more every 500; next award', async () => {
  const { nextAward } = await import('../js/stats.js');
  assert.deepEqual(award(450), { kind: 'platinum', times: 9 });
  assert.deepEqual(award(500), { kind: 'diamond', times: 1 });
  assert.deepEqual(award(999), { kind: 'diamond', times: 1 });
  assert.deepEqual(award(1000), { kind: 'diamond', times: 2 });
  assert.deepEqual(nextAward(10), { plays: 25, award: { kind: 'gold', times: 1 } });
  assert.deepEqual(nextAward(25), { plays: 50, award: { kind: 'platinum', times: 1 } });
  assert.deepEqual(nextAward(105), { plays: 150, award: { kind: 'platinum', times: 3 } });
  assert.deepEqual(nextAward(460), { plays: 500, award: { kind: 'diamond', times: 1 } });
  assert.deepEqual(nextAward(500), { plays: 1000, award: { kind: 'diamond', times: 2 } });
});

test('a week belongs to the month and year of its Thursday', async () => {
  const { weekMonth, weekYear } = await import('../js/time.js');
  assert.equal(weekMonth(monday('2026-11-30')), '2026-12'); // Thu 3.12.
  assert.equal(weekMonth(monday('2026-10-26')), '2026-10'); // Thu 29.10.
  assert.equal(weekYear(monday('2024-12-30')), '2025'); // Thu 2.1.2025
});

test('chart records: weeks at 1, weeks in charts, longest run, biggest jumps', async () => {
  const { chartRecords } = await import('../js/stats.js');
  const weeks = weeklyCharts([
    // week 1: X 1, Y 2
    ...times(5, '2026-03-02T10:00:00Z', 'X'), ...times(3, '2026-03-02T10:00:00Z', 'Y'),
    // week 2: Y 1, X 2, Z new on 3
    ...times(6, '2026-03-09T10:00:00Z', 'Y'), ...times(4, '2026-03-09T10:00:00Z', 'X'), ...times(1, '2026-03-09T10:00:00Z', 'Z'),
    // week 3 has no plays; week 4: Z back on 1
    ...times(2, '2026-03-23T10:00:00Z', 'Z'),
  ]);
  const r = chartRecords(weeks);
  assert.deepEqual(r.ones.map((s) => [s.track, s.ones]), [['X', 1], ['Y', 1], ['Z', 1]]);
  assert.deepEqual(r.weeks.map((s) => [s.track, s.weeks]), [['X', 2], ['Y', 2], ['Z', 2]]);
  assert.deepEqual(r.runs.map((s) => [s.track, s.longest.length]), [['X', 2], ['Y', 2], ['Z', 1]]);
  // first week left out (everything is new there); then Z re on 1 (+20), Z new on 3 (+18), Y 2 -> 1 (+1)
  assert.deepEqual(r.jumps.map((j) => [j.track, j.prev, j.rank, j.size]), [['Z', 're', 1, 20], ['Z', 'new', 3, 18], ['Y', 2, 1, 1]]);
});

test('award events: when a song reached gold, platinum, 2× platinum', async () => {
  const { awardEvents } = await import('../js/stats.js');
  const plays = Array.from({ length: 100 }, (_, i) => play(new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString(), 'X'));
  plays.splice(10, 0, play('2026-01-01T10:30:00Z', 'X', 5000)); // under 30 s: not counted
  const events = awardEvents(plays);
  assert.deepEqual(events.map((e) => [e.track, e.award.kind, e.award.times, new Date(e.at).toISOString()]), [
    ['X', 'gold', 1, '2026-01-02T00:00:00.000Z'], // 25th counted play
    ['X', 'platinum', 1, '2026-01-03T01:00:00.000Z'], // 50th
    ['X', 'platinum', 2, '2026-01-05T03:00:00.000Z'], // 100th
  ]);
});

test('artist credits: split only known artists, add features from the title', async () => {
  const { artistCredits, topArtists } = await import('../js/stats.js');
  const known = new Set(['yelawolf', 'riff raff', 'travis barker', 'cliff richard', 'cher', 'simon & garfunkel', 'lil durk']);
  const names = (a, t) => artistCredits(a, t, known).map((c) => c.name);
  assert.deepEqual(names('Riff Raff & Yelawolf', 'Song'), ['Riff Raff', 'Yelawolf']);
  assert.deepEqual(names('Yelawolf, Travis Barker', 'Song'), ['Yelawolf', 'Travis Barker']);
  assert.deepEqual(names('Simon & Garfunkel', 'The Boxer'), ['Simon & Garfunkel']);
  assert.deepEqual(names('Cliff Richard & The Shadows', 'Song'), ['Cliff Richard & The Shadows']);
  assert.deepEqual(names('Sonny & Cher', 'Song'), ['Sonny & Cher']);
  assert.deepEqual(names('Tyler, The Creator', 'Song'), ['Tyler, The Creator']);
  known.add('tyler, the creator');
  assert.deepEqual(names('Yelawolf', 'Song (feat. Tyler, The Creator & Lil Durk)'), ['Yelawolf', 'Tyler, The Creator', 'Lil Durk']);
  assert.deepEqual(names('Earth, Wind & Fire', 'September'), ['Earth, Wind & Fire']);
  assert.deepEqual(names('Yelawolf', 'Best Friend (feat. Eminem)'), ['Yelawolf', 'Eminem']);
  assert.deepEqual(names('Polo G', 'Song (with Lil Durk & Riff Raff) - Remix'), ['Polo G', 'Lil Durk', 'Riff Raff']);
  assert.deepEqual(names('Yelawolf', 'Song (feat. Yelawolf)'), ['Yelawolf']);
  // a song by both counts for both artists
  const by = (artist, track) => makePlay({ played_at: Date.parse('2026-01-01T10:00:00Z'), track_name: track, artist_name: artist, ms_played: 60000, source: 'export' });
  const plays = [by('Riff Raff & Yelawolf', 'Song'), by('Yelawolf', 'Other')];
  const creditsOf = (p) => artistCredits(p.artist_name, p.track_name, known);
  assert.deepEqual(topArtists(plays, 10, creditsOf).map((a) => [a.artist, a.plays]), [['Yelawolf', 2], ['Riff Raff', 1]]);
});

test('album awards: gold from 300, platinum from 600, every 600 one more, diamond from 6,000', async () => {
  const { albumAward, nextAlbumAward } = await import('../js/stats.js');
  assert.equal(albumAward(299), null);
  assert.deepEqual(albumAward(300), { kind: 'gold', times: 1 });
  assert.deepEqual(albumAward(599), { kind: 'gold', times: 1 });
  assert.deepEqual(albumAward(600), { kind: 'platinum', times: 1 });
  assert.deepEqual(albumAward(1200), { kind: 'platinum', times: 2 });
  assert.deepEqual(albumAward(1799), { kind: 'platinum', times: 2 });
  assert.deepEqual(albumAward(6000), { kind: 'diamond', times: 1 });
  assert.deepEqual(albumAward(12000), { kind: 'diamond', times: 2 });
  assert.deepEqual(nextAlbumAward(0), { plays: 300, award: { kind: 'gold', times: 1 } });
  assert.deepEqual(nextAlbumAward(650), { plays: 1200, award: { kind: 'platinum', times: 2 } });
  assert.deepEqual(nextAlbumAward(5999), { plays: 6000, award: { kind: 'diamond', times: 1 } });
});

test('album charts: weekly top albums from all their songs', async () => {
  const { weeklyCharts, topAlbums } = await import('../js/stats.js');
  const albums = { X: 'One', Y: 'One', Z: 'Two' };
  const albumOf = (p) => ({ key: albums[p.track_name], album: albums[p.track_name], artist: 'A' });
  const plays = [...times(2, '2026-01-05T10:00:00Z', 'X'), ...times(2, '2026-01-05T10:00:00Z', 'Y'), ...times(3, '2026-01-06T10:00:00Z', 'Z'), play('2026-01-12T10:00:00Z', 'Z')];
  const weeks = weeklyCharts(plays, (ps, n) => topAlbums(ps, n, albumOf));
  assert.deepEqual(weeks.map((w) => w.entries.map((e) => [e.album, e.plays, e.rank, e.prev])), [
    [['One', 4, 1, 'new'], ['Two', 3, 2, 'new']],
    [['Two', 1, 1, 2]],
  ]);
});
