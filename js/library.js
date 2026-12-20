// All plays with derived data (songs, artists, weekly charts), loaded once and kept until the data changes.
import { db } from './db.js';
import { topSongs, topArtists, weeklyCharts, award } from './stats.js';
import { localDay, weekday } from './time.js';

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
  return {
    plays,
    songs: new Map(topSongs(plays, Infinity).map((s) => [s.key, s])),
    // rank: place among all artists of all time
    artists: new Map(topArtists(plays, Infinity).map((a, i) => [a.key, { ...a, rank: i + 1 }])),
    weeks,
    finished,
    current,
    chart,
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
