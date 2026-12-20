import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlay } from '../js/parse.js';
import { summarize, change, topArtists, topSongs, topAlbums, newArtists, longestStreak, msPerDay, msPerHour } from '../js/stats.js';

const play = (at, ms, source = 'export', artist = 'A', track = 'T') =>
  makePlay({ played_at: Date.parse(at), track_name: track, artist_name: artist, ms_played: ms, source });

test('30-second rule: export from 30 s, ListenBrainz always; listening time counts everything', () => {
  const s = summarize([
    play('2026-01-01T10:00:00Z', 29999),
    play('2026-01-01T10:01:00Z', 30000),
    play('2026-01-01T10:02:00Z', 29999, 'export_simple'),
    play('2026-01-01T10:03:00Z', 5000, 'listenbrainz', 'B', 'U'),
  ]);
  assert.equal(s.plays, 2);
  assert.equal(s.ms, 29999 + 30000 + 29999 + 5000);
  assert.equal(s.artists, 2);
  assert.equal(s.songs, 2);
});

test('artists and songs are grouped by trimmed lower-case name', () => {
  const s = summarize([
    play('2026-01-01T10:00:00Z', 60000, 'export', 'The Band', 'Song'),
    play('2026-01-01T10:05:00Z', 60000, 'export', ' the band ', 'SONG '),
  ]);
  assert.equal(s.artists, 1);
  assert.equal(s.songs, 1);
});

test('change in percent', () => {
  assert.equal(change(150, 100), 50);
  assert.equal(change(50, 100), -50);
  assert.equal(change(10, 0), null);
});

test('top lists ignore plays under 30 s and sort by plays', () => {
  const plays = [
    play('2026-01-01T10:00:00Z', 60000, 'export', 'A', 'x'),
    play('2026-01-01T10:05:00Z', 60000, 'export', 'B', 'y'),
    play('2026-01-01T10:10:00Z', 60000, 'export', 'B', 'y'),
    play('2026-01-01T10:15:00Z', 1000, 'export', 'A', 'x'),
    play('2026-01-01T10:16:00Z', 1000, 'export', 'A', 'x'),
  ];
  assert.deepEqual(topArtists(plays).map((a) => [a.artist, a.plays]), [['B', 2], ['A', 1]]);
  assert.equal(topSongs(plays, 1)[0].track, 'y');
});

test('listening time per day and hour in Berlin time', () => {
  const plays = [
    play('2026-03-28T22:59:00Z', 1000), // Saturday 23:59 CET
    play('2026-03-28T23:00:00Z', 2000), // Sunday 00:00 CET
    play('2026-03-29T21:59:00Z', 3000), // Sunday 23:59 CEST
  ];
  const days = msPerDay(plays, Date.parse('2026-03-28T12:00:00Z'), Date.parse('2026-03-29T12:00:00Z'));
  assert.deepEqual(days.map((d) => d.ms), [1000, 5000]);
  const hours = msPerHour(plays);
  assert.equal(hours[23], 4000);
  assert.equal(hours[0], 2000);
});

test('longest streak of Berlin days with counted plays', () => {
  const plays = [
    play('2026-03-01T10:00:00Z', 60000),
    play('2026-03-02T23:30:00Z', 60000), // 03.03. 00:30 Berlin (CET)
    play('2026-03-04T10:00:00Z', 60000),
    play('2026-03-05T10:00:00Z', 5000), // under 30 s: does not count
    play('2026-03-10T10:00:00Z', 60000),
  ];
  const s = longestStreak(plays);
  assert.equal(s.length, 2);
  assert.equal(new Date(s.from * 86400e3).toISOString().slice(0, 10), '2026-03-03');
  assert.equal(longestStreak([]).length, 0);
});

test('top album ignores plays without album name', () => {
  const withAlbum = (at, album) => ({ ...play(at, 60000), album_name: album });
  const albums = topAlbums([withAlbum('2026-01-01T10:00:00Z', 'X'), withAlbum('2026-01-01T11:00:00Z', ' x '), withAlbum('2026-01-01T12:00:00Z', '')]);
  assert.equal(albums.length, 1);
  assert.equal(albums[0].plays, 2);
});

test('new artists are those not heard before', () => {
  const plays = [play('2026-01-01T10:00:00Z', 60000, 'export', 'Old'), play('2026-01-01T11:00:00Z', 60000, 'export', 'New')];
  assert.deepEqual(newArtists(plays, new Set(['old'])).map((a) => a.artist), ['New']);
});

test('versions of the same recording count as one song', () => {
  const plays = [
    play('2026-01-01T10:00:00Z', 60000, 'export', 'Pooh Shiesty', 'FDO'),
    play('2026-01-01T11:00:00Z', 60000, 'export', 'Pooh Shiesty', 'FDO - Bonus'),
    play('2026-01-01T12:00:00Z', 60000, 'export', 'Pooh Shiesty', 'FDO - Remix'),
  ];
  const songs = topSongs(plays);
  assert.deepEqual(songs.map((s) => [s.track, s.plays]), [['FDO', 2], ['FDO - Remix', 1]]);
  assert.equal(summarize(plays).songs, 2);
});
