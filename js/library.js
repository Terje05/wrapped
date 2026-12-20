// All plays with derived data (songs, artists, weekly charts), loaded once and kept until the data changes.
import { db } from './db.js';
import { topSongs, topArtists, topAlbums, weeklyCharts, award, albumAward, awardEvents, artistCredits, knownArtists, counts } from './stats.js';
import { norm } from './parse.js';
import { localDay, weekday } from './time.js';
import { fmtNum, fmtDay, itemHtml } from './format.js';

let cache = null;
export const invalidate = () => (cache = null);
export function library() {
  cache ??= load().catch((err) => {
    cache = null;
    throw err;
  });
  return cache;
}

async function load() {
  const plays = await db.plays.orderBy('played_at').toArray();
  const weeks = weeklyCharts(plays);
  const today = localDay(Date.now());
  const current = today - weekday(today); // Monday of the running week
  const finished = weeks.filter((w) => w.start < current);
  const chart = chartHistory(finished);
  // Credited artists per song (see artistCredits): a song by "Riff Raff & Yelawolf" counts for both.
  const known = knownArtists(plays);
  const credits = new Map();
  const creditsOf = (p) => {
    let c = credits.get(p.track_key);
    if (!c) credits.set(p.track_key, (c = artistCredits(p.artist_name, p.track_name, known)));
    return c;
  };
  // rank: place among all artists of all time
  const artists = new Map(topArtists(plays, Infinity, creditsOf).map((a, i) => [a.key, { ...a, rank: i + 1 }]));

  // Album of each song: the album name its plays carry most often (new ListenBrainz listens have it,
  // so older plays of the same song count for that album too). Songs without one are in no album.
  const names = new Map(); // track_key -> Map(album name -> plays)
  for (const p of plays) {
    if (!p.album_name || !counts(p)) continue;
    let m = names.get(p.track_key);
    if (!m) names.set(p.track_key, (m = new Map()));
    m.set(p.album_name, (m.get(p.album_name) ?? 0) + 1);
  }
  const albumOfSong = new Map();
  for (const [track, m] of names) {
    const album = [...m].sort((a, b) => b[1] - a[1])[0][0];
    const artist = credits.get(track)[0];
    albumOfSong.set(track, { key: artist.key + '\u001f' + norm(album), album, artist: artist.name });
  }
  const albumOf = (p) => albumOfSong.get(p.track_key) ?? null;
  const albums = new Map(topAlbums(plays, Infinity, albumOf).map((a) => [a.key, a]));
  const albumWeeks = weeklyCharts(plays, (ps, n) => topAlbums(ps, n, albumOf));
  const albumFinished = albumWeeks.filter((w) => w.start < current);

  const songs = new Map(topSongs(plays, Infinity).map((s) => [s.key, { ...s, credits: credits.get(s.key), album: albumOfSong.get(s.key) }]));
  return {
    albums,
    albumOf,
    albumWeeks,
    albumFinished,
    albumChart: chartHistory(albumFinished),
    plays,
    songs,
    artists,
    creditsOf,
    weeks,
    finished,
    current,
    chart,
    events: awardEvents(plays), // when songs reached their awards, oldest first
  };
}

// Chart record per song or album, from finished weeks only; first = Monday of its first chart week,
// ranks = position per finished week (null = not in the charts), in the order of `finished`.
function chartHistory(finished) {
  const chart = new Map();
  finished.forEach((w, i) => {
    for (const e of w.entries) {
      const c = chart.get(e.key) ?? { peak: e.rank, weeks: 0, ones: 0, first: w.start, ranks: new Array(finished.length).fill(null) };
      c.ranks[i] = e.rank;
      c.peak = Math.min(c.peak, e.rank);
      c.weeks++;
      if (e.rank === 1) c.ones++;
      chart.set(e.key, c);
    }
  });
  return chart;
}

const AWARD_NAMES = { gold: 'Gold', platinum: 'Platin', diamond: 'Diamant' };
export const awardText = (a) => `${a.times > 1 ? a.times + '× ' : ''}${AWARD_NAMES[a.kind]}`;
// Record icon: a disc for gold and platinum, a gem for diamond.
export const awardIcon = (kind) => (kind === 'diamond' ? '<i class="gem"></i>' : `<i class="disc ${kind}"></i>`);

// Icons of a song: "1" if it was number one of a finished week, record award by streams of all time.
export function badges(lib, key) {
  const song = lib.songs.get(key);
  if (!song) return '';
  const a = award(song.plays);
  const one = lib.chart.get(key)?.ones;
  return (
    (one ? '<span class="one" title="Platz 1 der Wochencharts">1</span>' : '') +
    (a ? `<span class="award" title="${awardText(a)}">${awardIcon(a.kind)}${a.times > 1 ? a.times + '×' : ''}</span>` : '')
  );
}

// Icons of an album: "1" if it was number one of a finished week of the album charts, award by streams.
export function albumBadges(lib, key) {
  const album = lib.albums.get(key);
  if (!album) return '';
  const a = albumAward(album.plays);
  const one = lib.albumChart.get(key)?.ones;
  return (
    (one ? '<span class="one" title="Platz 1 der Album-Charts">1</span>' : '') +
    (a ? `<span class="award" title="${awardText(a)}">${awardIcon(a.kind)}${a.times > 1 ? a.times + '×' : ''}</span>` : '')
  );
}

export const songHref = (key) => '#song/' + encodeURIComponent(key);
export const albumHref = (key) => '#album/' + encodeURIComponent(key);
export const artistHref = (key) => '#artist/' + encodeURIComponent(key);

// "1 Diamant · 12 Platin · 30 Gold": songs by their current award (diamond only if there is one).
export function awardSummary(songs) {
  const n = { diamond: 0, platinum: 0, gold: 0 };
  for (const s of songs) {
    const a = award(s.plays);
    if (a) n[a.kind]++;
  }
  return ['diamond', 'platinum', 'gold']
    .filter((k) => k !== 'diamond' || n.diamond)
    .map((k) => `<span>${awardIcon(k)} ${fmtNum(n[k])} ${AWARD_NAMES[k]}</span>`)
    .join('');
}

// List rows for award events: song, artist, "Gold am 04.12.2026".
export const eventItems = (events) =>
  events
    .map((e) =>
      itemHtml({
        title: e.track,
        sub: e.artist,
        meta: `${awardText(e.award)} am ${fmtDay(e.at)}`,
        href: songHref(e.key),
        badges: `<span class="award">${awardIcon(e.award.kind)}${e.award.times > 1 ? e.award.times + '×' : ''}</span>`,
        cover: false,
      })
    )
    .join('');

// Plays (sorted by time) in [from, to), found by binary search.
export function between(plays, from, to) {
  const index = (t) => {
    let lo = 0, hi = plays.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (plays[mid].played_at < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return plays.slice(index(from), index(to));
}
