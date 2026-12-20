// Charts view with tabs:
// #charts[/<local day of the Monday>]  weekly charts (latest week by default)
// #charts/alben[/<Monday>]             weekly album charts
// #charts/monat[/2026-11]              top 100 of a month
// #charts/jahr[/2026]                  top 100 of a year
// #charts/rekorde                      chart records
import { library, badges, albumBadges, songHref, albumHref, eventItems, between } from './library.js';
import { topSongs, chartRecords } from './stats.js';
import { DAY, dayStart, fromLocal, weekMonth, weekYear } from './time.js';
import { fmtNum, itemHtml, weekText } from './format.js';

const $ = (id) => document.getElementById(id);
const dayText = (day, opts) => new Date(day * DAY).toLocaleDateString('de-DE', { timeZone: 'UTC', ...opts });
const monthText = (key) => new Date(key + '-01T00:00:00Z').toLocaleDateString('de-DE', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const weeksText = (n) => `${fmtNum(n)} ${n === 1 ? 'Woche' : 'Wochen'}`;

function trend(prev, rank) {
  if (prev === 'new') return '<small class="trend new">NEU</small>';
  if (prev === 're') return '<small class="trend">RE</small>';
  if (prev === rank) return '<small class="trend">=</small>';
  return prev > rank ? `<small class="trend up">▲${prev - rank}</small>` : `<small class="trend down">▼${rank - prev}</small>`;
}

export async function renderCharts(arg = '') {
  const lib = await library();
  const [tab, value] = arg.split('/');
  const kind = ['alben', 'monat', 'jahr', 'rekorde'].includes(tab) ? tab : 'woche';
  const tabs = `<nav class="tabs">${[['woche', 'Woche', 'charts'], ['alben', 'Alben', 'charts/alben'], ['monat', 'Monat', 'charts/monat'], ['jahr', 'Jahr', 'charts/jahr'], ['rekorde', 'Rekorde', 'charts/rekorde']]
    .map(([k, label, href]) => `<a href="#${href}"${k === kind ? ' class="active"' : ''}>${label}</a>`)
    .join('')}</nav>`;
  const body = !lib.weeks.length
    ? '<p class="muted">Noch keine Daten.</p>'
    : kind === 'woche' ? week(lib, Number(tab))
    : kind === 'alben' ? albumWeek(lib, Number(value))
    : kind === 'rekorde' ? records(lib)
    : period(lib, kind, value);
  $('charts').innerHTML = `<div class="card">${tabs}${body}</div>`;
  $('period-select')?.addEventListener('change', (ev) => (location.hash = ev.target.value));
}

// Arrows and a list to pick from; options: [[hash, label]], oldest first.
function picker(options, i) {
  const nav = (j, label) =>
    options[j] ? `<a class="button small secondary" href="#${options[j][0]}">${label}</a>` : `<span class="button small secondary" aria-disabled="true">${label}</span>`;
  return `<div class="week-nav">
      ${nav(i - 1, '‹')}
      <select id="period-select" aria-label="Zeitraum">${options
        .map(([hash, label], j) => `<option value="${hash}"${j === i ? ' selected' : ''}>${label}</option>`)
        .reverse()
        .join('')}</select>
      ${nav(i + 1, '›')}
    </div>`;
}

function week(lib, start) {
  const weeks = lib.weeks;
  let i = weeks.findIndex((w) => w.start === start);
  if (i < 0) i = weeks.length - 1;
  const w = weeks[i];
  const fresh = lib.events.filter((e) => e.at >= dayStart(w.start) && e.at < dayStart(w.start + 7));
  return `${picker(weeks.map((x) => ['charts/' + x.start, weekText(x.start)]), i)}
    <p class="muted">${dayText(w.start, { day: '2-digit', month: '2-digit' })}–${dayText(w.start + 6, { day: '2-digit', month: '2-digit', year: 'numeric' })}${
      w.start === lib.current ? ' · <span class="warning">läuft noch</span>' : ''}</p>
    <ol class="top charts">${w.entries
      .map((x) =>
        itemHtml({
          rank: `<b>${x.rank}</b>${trend(x.prev, x.rank)}`,
          title: x.track,
          sub: x.artist,
          meta: `Höchster Platz ${x.peak} · ${weeksText(x.weeks)}`,
          href: songHref(x.key),
          badges: badges(lib, x.key),
          side: fmtNum(x.plays),
          cover: false,
        })
      )
      .join('')}</ol>
    ${fresh.length ? `<h2 class="records-title">Neu ausgezeichnet in dieser Woche</h2><ul class="top">${eventItems(fresh)}</ul>` : ''}`;
}

// Weekly album charts: albums by the streams of all their songs.
function albumWeek(lib, start) {
  const weeks = lib.albumWeeks;
  if (!weeks.length) {
    return `<p class="muted">Noch keine Album-Daten. Neue Streams von ListenBrainz bringen ihr Album mit;
      ältere Streams desselben Songs zählen dann auch für das Album.</p>`;
  }
  let i = weeks.findIndex((w) => w.start === start);
  if (i < 0) i = weeks.length - 1;
  const w = weeks[i];
  return `${picker(weeks.map((x) => ['charts/alben/' + x.start, weekText(x.start)]), i)}
    <p class="muted">${dayText(w.start, { day: '2-digit', month: '2-digit' })}–${dayText(w.start + 6, { day: '2-digit', month: '2-digit', year: 'numeric' })}${
      w.start === lib.current ? ' · <span class="warning">läuft noch</span>' : ''}</p>
    <ol class="top charts">${w.entries
      .map((x) =>
        itemHtml({
          rank: `<b>${x.rank}</b>${trend(x.prev, x.rank)}`,
          title: x.album,
          sub: x.artist,
          meta: `Höchster Platz ${x.peak} · ${weeksText(x.weeks)}`,
          href: albumHref(x.key),
          badges: albumBadges(lib, x.key),
          side: fmtNum(x.plays),
          cover: false,
        })
      )
      .join('')}</ol>
    <p class="muted">Gold ab 300 Streams, Platin ab 600, Diamant ab 6.000 (alle Songs des Albums zusammen).</p>`;
}

// Top 100 of a month or year, with each song's best weekly position in that time
// (finished weeks whose Thursday lies in it).
function period(lib, kind, value) {
  const keyOf = kind === 'jahr' ? weekYear : weekMonth;
  const keys = [...new Set(lib.weeks.map((w) => keyOf(w.start)))];
  let i = keys.indexOf(value);
  if (i < 0) i = keys.length - 1;
  const key = keys[i];
  const [y, m] = key.split('-').map(Number);
  const from = fromLocal(kind === 'jahr' ? Date.UTC(y, 0, 1) : Date.UTC(y, m - 1, 1));
  const to = fromLocal(kind === 'jahr' ? Date.UTC(y + 1, 0, 1) : Date.UTC(y, m, 1));
  const songs = topSongs(between(lib.plays, from, to), 100);
  const best = new Map();
  for (const w of lib.finished) {
    if (keyOf(w.start) !== key) continue;
    for (const e of w.entries) if (!(best.get(e.key) <= e.rank)) best.set(e.key, e.rank);
  }
  const label = (k) => (kind === 'jahr' ? k : monthText(k));
  return `${picker(keys.map((k) => [`charts/${kind}/${k}`, label(k)]), i)}
    <p class="muted">Top 100${Date.now() < to ? ' · <span class="warning">läuft noch</span>' : ''}</p>
    <ol class="top charts">${songs
      .map((s, j) =>
        itemHtml({
          rank: `<b>${j + 1}</b>`,
          title: s.track,
          sub: s.artist,
          meta: best.has(s.key) ? `Beste Woche: Platz ${best.get(s.key)}` : 'Nicht in den Wochencharts',
          href: songHref(s.key),
          badges: badges(lib, s.key),
          side: fmtNum(s.plays),
          cover: false,
        })
      )
      .join('')}</ol>`;
}


function records(lib) {
  const r = chartRecords(lib.finished);
  const section = (title, rows) =>
    `<h2 class="records-title">${title}</h2>${rows.length ? `<ol class="top charts">${rows.join('')}</ol>` : '<p class="muted">Noch keine Daten.</p>'}`;
  const row = (s, i, side, meta) =>
    itemHtml({ rank: `<b>${i + 1}</b>`, title: s.track, sub: s.artist, meta, href: songHref(s.key), badges: badges(lib, s.key), side, cover: false });
  const from = (prev) => (prev === 'new' ? 'NEU' : prev === 're' ? 'RE' : prev);
  return `<p class="muted">Aus allen abgeschlossenen Wochen.</p>
    ${section('Am längsten auf Platz 1', r.ones.map((s, i) => row(s, i, weeksText(s.ones))))}
    ${section('Die meisten Wochen in den Charts', r.weeks.map((s, i) => row(s, i, weeksText(s.weeks))))}
    ${section('Am längsten am Stück in den Charts', r.runs.map((s, i) => row(s, i, weeksText(s.longest.length), `${weekText(s.longest.from)} bis ${weekText(s.longest.to)}`)))}
    ${section('Die größten Sprünge', r.jumps.map((j, i) => row(j, i, `+${j.size}`, `Von ${from(j.prev)} auf ${j.rank} · ${weekText(j.week)}`)))}`;
}
