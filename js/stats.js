// Pure statistics on arrays of plays: also used by the Node tests.
import { localDay, localHour, weekday } from './time.js';
import { norm, cleanTitle } from './parse.js';

// Export plays count from 30 seconds, ListenBrainz plays always.
export const counts = (p) => p.source === 'listenbrainz' || p.ms_played >= 30000;

export function summarize(plays, creditsOf = soloCredit) {
  let ms = 0, count = 0;
  const artists = new Set(), songs = new Set();
  for (const p of plays) {
    ms += p.ms_played;
    if (!counts(p)) continue;
    count++;
    for (const c of creditsOf(p)) artists.add(c.key);
    songs.add(p.track_key);
  }
  return { ms, plays: count, artists: artists.size, songs: songs.size };
}

// Change in percent compared with the previous period; null if there is nothing to compare.
export const change = (current, previous) => (previous ? ((current - previous) / previous) * 100 : null);

// Top entries by plays (then listening time). keyOf picks the group or groups (null = skip), make its fields.
function top(plays, n, keyOf, make) {
  const groups = new Map();
  for (const p of plays) {
    if (!counts(p)) continue;
    const keys = keyOf(p);
    if (keys === null) continue;
    for (const k of [].concat(keys)) {
      let g = groups.get(k);
      if (!g) groups.set(k, (g = { key: k, ...make(p, k), plays: 0, ms: 0, first: p.played_at, last: p.played_at }));
      g.plays++;
      g.ms += p.ms_played;
      if (p.played_at < g.first) g.first = p.played_at;
      if (p.played_at > g.last) g.last = p.played_at;
    }
  }
  return [...groups.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms).slice(0, n);
}

// Artists of a play: by default just its artist field; library.js passes all credited artists (see artistCredits).
const soloCredit = (p) => [{ key: p.artist_key, name: p.artist_name }];
export function topArtists(plays, n = 10, creditsOf = soloCredit) {
  const names = new Map();
  const keysOf = (p) => creditsOf(p).map((c) => (names.has(c.key) || names.set(c.key, c.name), c.key));
  return top(plays, n, keysOf, (p, k) => ({ artist: names.get(k) }));
}

// All artists credited on a song: the artist field, split at "," and "&" only if every part
// is an artist of its own in `known` (keeps "Simon & Garfunkel" or "Cliff Richard & The Shadows"
// together), plus the artists after "feat."/"ft."/"with" in the title. Returns [{ key, name }],
// main artist first. `known`: see knownArtists.
const FEAT = /[([](?:feat\.?|ft\.?|featuring|with)\s+([^)\]]+)[)\]]/gi;
const SEP = /(\s*(?:,|&|\band\b|\bfeat\.?|\bft\.?|\bfeaturing\b)\s*)/i;

// "Tyler, The Creator & Kali Uchis" -> ["Tyler, The Creator", "Kali Uchis"]: names split at the
// separators, keeping the longest runs of pieces that form a known artist.
function splitNames(s, known) {
  const bits = s.split(SEP); // names at even, separators at odd indexes
  const names = [];
  for (let i = 0; i < bits.length; i += 2) {
    let j = bits.length - 1;
    while (j > i && !known.has(norm(bits.slice(i, j + 1).join('')))) j -= 2;
    names.push(bits.slice(i, j + 1).join('').trim());
    i = j;
  }
  return names.filter(Boolean);
}
// Artists that exist on their own: every artist field, and every artist featured in a title.
export function knownArtists(plays) {
  const known = new Set();
  for (const p of plays) known.add(p.artist_key);
  for (const p of plays) for (const m of p.track_name.matchAll(FEAT)) for (const f of splitNames(m[1], known)) known.add(norm(f));
  return known;
}

export function artistCredits(artist, track, known) {
  const names = [];
  const parts = splitNames(artist, known);
  names.push(...(parts.length > 1 && parts.every((x) => known.has(norm(x))) ? parts : [artist.trim()]));
  for (const m of track.matchAll(FEAT)) names.push(...splitNames(m[1], known));
  const credits = new Map();
  for (const name of names) if (name && !credits.has(norm(name))) credits.set(norm(name), { key: norm(name), name });
  return [...credits.values()];
}
export const topSongs = (plays, n = 10) =>
  top(plays, n, (p) => p.track_key, (p) => ({ track: cleanTitle(p.track_name), artist: p.artist_name, artist_key: p.artist_key }));
// albumOf(p) gives { key, album, artist } or null (album unknown); by default the play's own album name
// (missing in the simple export). library.js passes albums derived per song.
const ownAlbum = (p) => (p.album_name ? { key: p.artist_key + '\u001f' + norm(p.album_name), album: p.album_name, artist: p.artist_name } : null);
export function topAlbums(plays, n = 10, albumOf = ownAlbum) {
  return top(plays, n, (p) => albumOf(p)?.key ?? null, (p) => ({ album: albumOf(p).album, artist: albumOf(p).artist }));
}

// Artists of `plays` that are not in `knownArtistKeys`, sorted like topArtists.
export const newArtists = (plays, knownArtistKeys, creditsOf) =>
  topArtists(plays, Infinity, creditsOf).filter((a) => !knownArtistKeys.has(a.key));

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

// Record award for a song's streams of all time: gold from 25, platinum from 50,
// then one more platinum every 50 streams (100 = 2× platinum); diamond from 500,
// then one more diamond every 500 streams (1,000 = 2× diamond).
export function award(plays) {
  if (plays >= 500) return { kind: 'diamond', times: Math.floor(plays / 500) };
  if (plays >= 50) return { kind: 'platinum', times: Math.floor(plays / 50) };
  if (plays >= 25) return { kind: 'gold', times: 1 };
  return null;
}

// Weekly song charts like Spotify's weekly charts: weeks from Monday to Sunday (Berlin),
// top 20 by plays, then listening time. Weeks without plays are left out.
// Returns [{ start: local day of the Monday, entries: [{ ...song, rank, prev, peak, weeks }] }], oldest first.
// prev: rank of the week before, 'new' (first time in the charts) or 're' (back after a break);
// peak and weeks (weeks in the charts) count up to and including this week.
export const CHART_SIZE = 20;
export function weeklyCharts(plays, topOf = topSongs) {
  const byWeek = new Map();
  for (const p of plays) {
    if (!counts(p)) continue;
    const day = localDay(p.played_at);
    const start = day - weekday(day);
    let list = byWeek.get(start);
    if (!list) byWeek.set(start, (list = []));
    list.push(p);
  }
  const history = new Map(); // track_key -> { peak, weeks, start, rank } of its last chart week
  return [...byWeek.keys()].sort((a, b) => a - b).map((start) => ({
    start,
    entries: topOf(byWeek.get(start), CHART_SIZE).map((song, i) => {
      const rank = i + 1;
      const h = history.get(song.key);
      const prev = !h ? 'new' : h.start === start - 7 ? h.rank : 're';
      const now = { peak: Math.min(h?.peak ?? rank, rank), weeks: (h?.weeks ?? 0) + 1, start, rank };
      history.set(song.key, now);
      return { ...song, rank, prev, peak: now.peak, weeks: now.weeks };
    }),
  }));
}

// The next award and the streams it needs: { plays, award }.
export function nextAward(plays) {
  const t = plays < 25 ? 25 : plays < 50 ? 50 : plays < 500 ? (Math.floor(plays / 50) + 1) * 50 : (Math.floor(plays / 500) + 1) * 500;
  return { plays: t, award: award(t) };
}

// Albums (streams of all their songs) need 12 times as many: gold from 300, platinum from 600,
// one more platinum every 600 (1,200 = 2× platinum), diamond from 6,000, then every 6,000.
export const ALBUM_FACTOR = 12;
export const albumAward = (plays) => award(Math.floor(plays / ALBUM_FACTOR));
export function nextAlbumAward(plays) {
  const next = nextAward(Math.floor(plays / ALBUM_FACTOR));
  return { plays: next.plays * ALBUM_FACTOR, award: next.award };
}

// Chart records over weeks (oldest first, as from weeklyCharts), the best n of each:
// ones (weeks at number 1), weeks (weeks in the charts), runs (longest run of consecutive weeks,
// { length, from, to }) and jumps (places gained in one week; coming from outside counts as
// place 21, so "NEU auf 1" gains 20; not in the first week, where every song is new).
export function chartRecords(weeks, n = 5) {
  const songs = new Map();
  const jumps = [];
  for (const w of weeks) {
    for (const e of w.entries) {
      let s = songs.get(e.key);
      if (!s) songs.set(e.key, (s = { key: e.key, track: e.track, album: e.album, artist: e.artist, ones: 0, weeks: 0, run: 0, start: 0, last: null, longest: { length: 0 } }));
      s.weeks++;
      if (e.rank === 1) s.ones++;
      if (s.last === w.start - 7) s.run++;
      else [s.run, s.start] = [1, w.start];
      s.last = w.start;
      if (s.run > s.longest.length) s.longest = { length: s.run, from: s.start, to: w.start };
      const size = (typeof e.prev === 'number' ? e.prev : CHART_SIZE + 1) - e.rank;
      if (size > 0 && w !== weeks[0]) jumps.push({ key: e.key, track: e.track, album: e.album, artist: e.artist, prev: e.prev, rank: e.rank, size, week: w.start });
    }
  }
  const list = [...songs.values()];
  const best = (value) => list.filter((s) => value(s) > 0).sort((a, b) => value(b) - value(a)).slice(0, n);
  return {
    ones: best((s) => s.ones),
    weeks: best((s) => s.weeks),
    runs: best((s) => s.longest.length),
    jumps: jumps.sort((a, b) => b.size - a.size || a.week - b.week).slice(0, n),
  };
}

// When each song reached each award: [{ key, track, artist, award, at }], oldest first
// (at = time of the play that reached it; plays sorted by time, counted plays only).
export function awardEvents(plays) {
  const streams = new Map();
  const events = [];
  for (const p of plays) {
    if (!counts(p)) continue;
    const n = (streams.get(p.track_key) ?? 0) + 1;
    streams.set(p.track_key, n);
    const a = award(n), before = award(n - 1);
    if (a && (a.kind !== before?.kind || a.times !== before.times)) {
      events.push({ key: p.track_key, track: cleanTitle(p.track_name), artist: p.artist_name, award: a, at: p.played_at });
    }
  }
  return events;
}
