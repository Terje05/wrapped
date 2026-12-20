import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlay, parseExport, parseListen, planImport, outsideExport } from '../js/parse.js';

const empty = { extFrom: Infinity, extTo: -Infinity, exportFrom: Infinity, exportTo: -Infinity };
const play = (at, source, ms = 60000) =>
  makePlay({ played_at: Date.parse(at), track_name: 'T', artist_name: 'A', ms_played: ms, source });

test('ListenBrainz plays inside the export range are dropped, boundaries included', () => {
  const from = Date.parse('2026-01-01T00:00:00Z'), to = Date.parse('2026-06-30T00:00:00Z');
  const at = (s) => ({ played_at: Date.parse(s) });
  assert.equal(outsideExport(at('2025-12-31T23:59:59Z'), from, to), true);
  assert.equal(outsideExport(at('2026-01-01T00:00:00Z'), from, to), false);
  assert.equal(outsideExport(at('2026-06-30T00:00:00Z'), from, to), false);
  assert.equal(outsideExport(at('2026-06-30T00:00:01Z'), from, to), true);
});

test('import sets the export range; ListenBrainz in that range is to be deleted', () => {
  const plan = planImport([play('2026-02-01T10:00:00Z', 'export_simple'), play('2026-03-01T10:00:00Z', 'export_simple')], empty);
  assert.equal(plan.exportFrom, Date.parse('2026-02-01T10:00:00Z'));
  assert.equal(plan.exportTo, Date.parse('2026-03-01T10:00:00Z'));
  assert.equal(plan.deleteSimple, null);
  assert.equal(plan.plays.length, 2);
});

test('extended export replaces the simple export in its range', () => {
  const plan = planImport(
    [play('2026-02-01T10:00:30Z', 'export'), play('2026-02-10T10:00:00Z', 'export'), play('2026-02-05T10:00:00Z', 'export_simple'), play('2026-03-01T10:00:00Z', 'export_simple')],
    empty
  );
  assert.deepEqual(plan.deleteSimple, [Date.parse('2026-02-01T09:59:30Z'), Date.parse('2026-02-10T10:01:00Z')]);
  assert.deepEqual(plan.plays.map((p) => p.source), ['export', 'export', 'export_simple']);
});

test('simple export imported after the extended one skips the extended range', () => {
  const stored = {
    extFrom: Date.parse('2026-02-01T00:00:00Z'), extTo: Date.parse('2026-02-28T00:00:00Z'),
    exportFrom: Date.parse('2026-02-01T00:00:00Z'), exportTo: Date.parse('2026-02-28T00:00:00Z'),
  };
  const plan = planImport([play('2026-02-15T10:00:00Z', 'export_simple'), play('2026-03-15T10:00:00Z', 'export_simple')], stored);
  assert.equal(plan.plays.length, 1);
  assert.equal(plan.exportTo, Date.parse('2026-03-15T10:00:00Z'));
});

test('same file twice gives the same keys (idempotent import)', () => {
  const rows = [{ endTime: '2026-02-01 10:00', artistName: 'A', trackName: 'T', msPlayed: 1000 }, { endTime: '2026-02-01 10:00', artistName: 'A', trackName: 'T', msPlayed: 2000 }];
  const a = parseExport(rows).map((p) => p.uid), b = parseExport(rows).map((p) => p.uid);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 2); // same minute, different ms_played: two real plays
});

test('export parsing keeps music only and stores no personal fields', () => {
  const plays = parseExport([
    { ts: '2026-02-01T10:00:00Z', ms_played: 1000, master_metadata_track_name: 'T', master_metadata_album_artist_name: 'A', master_metadata_album_album_name: 'L', ip_addr: '1.2.3.4', conn_country: 'DE', user_agent: 'x' },
    { ts: '2026-02-01T11:00:00Z', ms_played: 1000, master_metadata_track_name: null, episode_name: 'Podcast' },
    { endTime: '2026-02-01 12:00', podcastName: 'P', episodeName: 'E', msPlayed: 1000 },
    { endTime: '2026-02-01 13:00', artistName: 'Unknown Artist', trackName: 'Unknown Track', msPlayed: 1000 },
  ]);
  assert.equal(plays.length, 1);
  assert.equal(plays[0].album_name, 'L');
  assert.ok(!('ip_addr' in plays[0]) && !('conn_country' in plays[0]) && !('user_agent' in plays[0]));
});

test('ListenBrainz listen is parsed with track length', () => {
  const t = parseListen({ listened_at: 1767225600, track_metadata: { artist_name: 'A', track_name: 'T', release_name: 'L', additional_info: { duration_ms: 201000 } } });
  assert.deepEqual([t.played_at, t.album_name, t.duration_ms, t.track_key], [1767225600000, 'L', 201000, 'a\u001ft']);
  assert.equal(parseListen({ listened_at: 1767225600, track_metadata: { artist_name: 'A', track_name: 'T', additional_info: { duration: 180 } } }).duration_ms, 180000);
  assert.equal(parseListen({ listened_at: 1767225600, track_metadata: { artist_name: 'A', track_name: 'T' } }).duration_ms, 0);
  assert.equal(parseListen({ listened_at: 1767225600, track_metadata: { track_name: 'T' } }), null);
});

test('version suffixes are removed, other suffixes kept', async () => {
  const { cleanTitle } = await import('../js/parse.js');
  const cases = {
    'FDO - Bonus': 'FDO', 'Song [Bonus Track]': 'Song', 'Song (Remastered 2011)': 'Song', 'Song - 2011 Remaster': 'Song',
    'Song - Deluxe Edition': 'Song', 'Song - Album Version': 'Song', 'Song - Bonus - Remastered 2009': 'Song',
    'Song - Remix': 'Song - Remix', 'Song - Live': 'Song - Live', 'Song (Sped Up)': 'Song (Sped Up)', 'Bonus': 'Bonus',
  };
  for (const [input, expected] of Object.entries(cases)) assert.equal(cleanTitle(input), expected, input);
});
