// Pure statistics on arrays of plays: also used by the Node tests.
import { localDay, localHour } from './time.js';
import { norm, cleanTitle } from './parse.js';

// Export plays count from 30 seconds, ListenBrainz plays always.
export const counts = (p) => p.source === 'listenbrainz' || p.ms_played >= 30000;

export function summarize(plays) {
  let ms = 0, count = 0;
  const artists = new Set(), songs = new Set();
  for (const p of plays) {
    ms += p.ms_played;
    if (!counts(p)) continue;
    count++;
    artists.add(p.artist_key);
    songs.add(p.track_key);
  }
  return { ms, plays: count, artists: artists.size, songs: songs.size };
}

// Change in percent compared with the previous period; null if there is nothing to compare.
export const change = (current, previous) => (previous ? ((current - previous) / previous) * 100 : null);

// Top entries by plays (then listening time). keyOf picks the group (null = skip), make its fields.
function top(plays, n, keyOf, make) {
  const groups = new Map();
  for (const p of plays) {
    if (!counts(p)) continue;
    const k = keyOf(p);
    if (k === null) continue;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { key: k, ...make(p), plays: 0, ms: 0 }));
    g.plays++;
    g.ms += p.ms_played;
  }
  return [...groups.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms).slice(0, n);
}

export const topArtists = (plays, n = 10) => top(plays, n, (p) => p.artist_key, (p) => ({ artist: p.artist_name }));
export const topSongs = (plays, n = 10) =>
  top(plays, n, (p) => p.track_key, (p) => ({ track: cleanTitle(p.track_name), artist: p.artist_name }));
// Plays without album name (simple export) are ignored.
export const topAlbums = (plays, n = 10) =>
  top(
    plays,
    n,
    (p) => (p.album_name ? p.artist_key + '\u001f' + norm(p.album_name) : null),
    (p) => ({ album: p.album_name, artist: p.artist_name })
  );

// Artists of `plays` that are not in `knownArtistKeys`, sorted like topArtists.
export const newArtists = (plays, knownArtistKeys) =>
  topArtists(plays, Infinity).filter((a) => !knownArtistKeys.has(a.key));

// Longest run of consecutive Berlin days with at least one counted play.
export function longestStreak(plays) {
  const days = [...new Set(plays.filter(counts).map((p) => localDay(p.played_at)))].sort((a, b) => a - b);
  let best = { length: 0, from: null, to: null };
  let start, prev;
  for (const d of days) {
    if (d !== prev + 1) start = d;
    if (d - start + 1 > best.length) best = { length: d - start + 1, from: start, to: d };
    prev = d;
  }
  return best;
}

// Listening time per Berlin day; returns { day, ms } for every day from the first to the last day.
export function msPerDay(plays, from, to) {
  const first = localDay(from), last = localDay(to);
  const ms = new Array(last - first + 1).fill(0);
  for (const p of plays) {
    const i = localDay(p.played_at) - first;
    if (i >= 0 && i < ms.length) ms[i] += p.ms_played;
  }
  return ms.map((v, i) => ({ day: first + i, ms: v }));
}

// Listening time per hour of the day (0–23, Berlin).
export function msPerHour(plays) {
  const ms = new Array(24).fill(0);
  for (const p of plays) ms[localHour(p.played_at)] += p.ms_played;
  return ms;
}
