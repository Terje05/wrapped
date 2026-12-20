import { db } from './db.js';
import { periodRange, toLocal, dayStart, localDay, weekday, isoWeek, DAY } from './time.js';
import { summarize, change, topArtists, topSongs, msPerDay, msPerHour } from './stats.js';
import { fmtNum, fmtDuration, itemHtml } from './format.js';
import { library, badges, songHref, artistHref, awardSummary, eventItems, between } from './library.js';

const $ = (id) => document.getElementById(id);

async function playsBetween(from, to) {
  if (from === -Infinity) return (await library()).plays;
  return db.plays.where('played_at').between(from, to, true, false).toArray();
}

export async function fillYears() {
  const first = await db.plays.orderBy('played_at').first();
  const current = new Date(toLocal(Date.now())).getUTCFullYear();
  const firstYear = first ? new Date(toLocal(first.played_at)).getUTCFullYear() : current;
  const selected = $('period').value;
  let html = '';
  for (let y = current - 1; y >= firstYear; y--) html += `<option value="${y}">${y}</option>`;
  $('period-years').innerHTML = html;
  let links = '';
  // Review of the last finished month, e.g. "Rückblick November"
  const last = new Date(toLocal(Date.now()));
  last.setUTCDate(0);
  const month = last.toISOString().slice(0, 7);
  if (first && month >= new Date(toLocal(first.played_at)).toISOString().slice(0, 7)) {
    links += `<a class="button small" href="#wrapped/${month}">Rückblick ${last.toLocaleDateString('de-DE', { month: 'long', timeZone: 'UTC' })}</a>`;
  }
  for (let y = current; y >= firstYear; y--) links += `<a class="button small secondary" href="#wrapped/${y}">${y}</a>`;
  $('wrapped-links').innerHTML = links;
  $('period-years').hidden = !html;
  $('period').value = [...$('period').options].some((o) => o.value === selected) ? selected : 'month';
}

let renderToken = 0;
export async function renderDashboard() {
  const token = ++renderToken;
  const value = $('period').value;
  const r = periodRange(/^\d+$/.test(value) ? Number(value) : value);
  const [plays, prev, lib] = await Promise.all([
    playsBetween(r.from, r.to),
    r.prevFrom === null ? null : playsBetween(r.prevFrom, r.prevTo),
    library(),
  ]);
  if (token !== renderToken) return; // a newer selection is already being rendered

  const s = summarize(plays, lib.creditsOf);
  const p = prev && summarize(prev, lib.creditsOf);
  tile('ms', fmtDuration(s.ms), s.ms, p?.ms);
  tile('plays', fmtNum(s.plays), s.plays, p?.plays);
  tile('artists', fmtNum(s.artists), s.artists, p?.artists);
  tile('songs', fmtNum(s.songs), s.songs, p?.songs);

  $('top-artists').innerHTML = list(topArtists(plays, 10, lib.creditsOf).map((a) => ({ title: a.artist, href: artistHref(a.key), side: fmtNum(a.plays) })));
  $('top-songs').innerHTML = list(
    topSongs(plays).map((t) => ({ title: t.track, sub: t.artist, href: songHref(t.key), badges: badges(lib, t.key), side: fmtNum(t.plays) }))
  );

  renderHallCard(lib);
  renderYearAgo(lib);
  renderDays(plays, plays.length ? Math.max(r.from, plays[0].played_at) : r.from, r.to - 1);
  bar('chart-hours', [...Array(24).keys()].map((h) => `${h}`), msPerHour(plays).map((ms) => ms / 60e3), 'Min.');
}

function tile(id, text, current, previous) {
  $('t-' + id).textContent = text;
  const el = $('c-' + id);
  const c = previous === undefined ? null : change(current, previous);
  el.className = c === null ? '' : c >= 0 ? 'up' : 'down';
  el.textContent = previous === undefined ? '' : c === null ? 'kein Vergleich' : `${c >= 0 ? '+' : '−'}${Math.trunc(Math.abs(c))} % ggü. Vorzeitraum`;
}

function list(rows) {
  if (!rows.length) return '<li class="muted">Keine Daten in diesem Zeitraum.</li>';
  return rows.map((row, i) => itemHtml({ rank: i + 1, ...row })).join('');
}

// Listening time per day; for more than a year per month, so the bars stay readable.
function renderDays(plays, from, to) {
  if (!Number.isFinite(from)) from = to;
  const days = msPerDay(plays, from, to);
  const dayDate = (day) => new Date(day * DAY); // local date, read in UTC
  if (days.length <= 366) {
    $('chart-days-title').textContent = 'Hörzeit pro Tag';
    const fmt = { timeZone: 'UTC', day: '2-digit', month: '2-digit' };
    bar('chart-days', days.map((d) => dayDate(d.day).toLocaleDateString('de-DE', fmt)), days.map((d) => d.ms / 60e3), 'Min.');
    return;
  }
  const months = new Map();
  for (const d of days) {
    const date = dayDate(d.day);
    const key = date.toLocaleDateString('de-DE', { timeZone: 'UTC', month: 'short', year: '2-digit' });
    months.set(key, (months.get(key) ?? 0) + d.ms);
  }
  $('chart-days-title').textContent = 'Hörzeit pro Monat';
  bar('chart-days', [...months.keys()], [...months.values()].map((ms) => ms / 3.6e6), 'Std.');
}

const charts = {};
function bar(id, labels, data, unit) {
  let chart = charts[id];
  if (!chart) {
    chart = charts[id] = new window.Chart($(id), {
      type: 'bar',
      data: { labels: [], datasets: [{ data: [], backgroundColor: '#1ed760', borderRadius: 3 }] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => `${fmtNum(Math.round(c.raw * 10) / 10)} ${chart.unit}` } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#9a9a9a', maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
          y: { beginAtZero: true, grid: { color: '#2c2c2c' }, ticks: { color: '#9a9a9a', precision: 0 } },
        },
      },
    });
  }
  chart.unit = unit;
  chart.data.labels = labels;
  chart.data.datasets[0].data = data;
  chart.update();
}

// Hall of fame card: awards of all time, and the songs that got a new award this week.
function renderHallCard(lib) {
  $('hall-summary').innerHTML = awardSummary(lib.songs.values());
  const fresh = lib.events.filter((e) => e.at >= dayStart(lib.current)).reverse();
  const last = lib.events.at(-1);
  $('hall-new-title').textContent = fresh.length
    ? 'Diese Woche neu ausgezeichnet:'
    : last ? 'Diese Woche noch keine neue Auszeichnung. Zuletzt:' : 'Noch kein Song ausgezeichnet.';
  $('hall-new').innerHTML = eventItems(fresh.length ? fresh : last ? [last] : []);
}

// "Heute vor einem Jahr": what was number 1 that week, and what you listened to that day.
function renderYearAgo(lib) {
  const now = new Date(localDay(Date.now()) * DAY);
  const y = now.getUTCFullYear() - 1, m = now.getUTCMonth();
  const day = Date.UTC(y, m, Math.min(now.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / DAY; // 29 Feb -> 28 Feb
  const plays = between(lib.plays, dayStart(day), dayStart(day + 1));
  const top = topSongs(plays, 3);
  const week = lib.finished.find((w) => w.start === day - weekday(day));
  const one = week?.entries[0];
  $('year-ago-card').hidden = !top.length && !one;
  if ($('year-ago-card').hidden) return;
  const w = isoWeek(day - weekday(day));
  $('year-ago-text').textContent = `${new Date(day * DAY).toLocaleDateString('de-DE', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}: ${
    top.length ? `${fmtNum(Math.round(plays.reduce((ms, p) => ms + p.ms_played, 0) / 60e3))} Minuten Musik.` : 'Da hast du nichts gehört.'}`;
  const item = (s, meta, side) => itemHtml({ title: s.track, sub: s.artist, meta, href: songHref(s.key), badges: badges(lib, s.key), side, cover: false });
  $('year-ago').innerHTML =
    (one ? item(one, `Platz 1 der Wochencharts · KW ${w.week}`, '') : '') +
    top.map((s, i) => item(s, i === 0 ? 'Dein meistgehörter Song an dem Tag' : '', `${fmtNum(s.plays)}×`)).join('');
}
