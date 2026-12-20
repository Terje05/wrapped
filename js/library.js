// All plays with derived data (songs, artists, weekly charts), loaded once and kept until the data changes.
import { db } from './db.js';
import { topSongs, topArtists, weeklyCharts, award, awardEvents, artistCredits, knownArtists } from './stats.js';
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
  // Chart record per song, from finished weeks only; first = Monday of its first chart week,
  // ranks = position per finished week (null = not in the charts), in the order of `finished`.
  const chart = new Map();
  const finished = weeks.filter((w) => w.start < current);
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
  const songs = new Map(topSongs(plays, Infinity).map((s) => [s.key, { ...s, credits: credits.get(s.key) }]));
  return {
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

export const songHref = (key) => '#song/' + encodeURIComponent(key);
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
