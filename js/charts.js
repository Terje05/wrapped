// Charts view: first songs or albums, then the time tabs.
// #charts[/<local day of the Monday>]           weekly song charts (latest week by default)
// #charts/monat[/2026-11], #charts/jahr[/2026]  top 100 songs of a month or year
// #charts/rekorde                               song chart records
// #charts/alben[/…]                             the same for albums, e.g. #charts/alben/monat/2026-11
import { library, badges, albumBadges, songHref, albumHref, eventItems, between } from './library.js';
import { topSongs, topAlbums, chartRecords } from './stats.js';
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

// What the tabs show for songs or albums.
function modeOf(lib, albums) {
  return albums
    ? {
        base: 'charts/alben',
        weeks: lib.albumWeeks,
        finished: lib.albumFinished,
        top: (plays, n) => topAlbums(plays, n, lib.albumOf),
        title: (x) => x.album,
        href: albumHref,
        badges: (key) => albumBadges(lib, key),
        events: [],
        note: '<p class="muted">Gold ab 300 Streams, Platin ab 600, Diamant ab 6.000 (alle Songs des Albums zusammen).</p>',
        empty: `<p class="muted">Noch keine Album-Daten. Neue Streams von ListenBrainz bringen ihr Album mit;
          ältere Streams desselben Songs zählen dann auch für das Album.</p>`,
      }
    : {
        base: 'charts',
        weeks: lib.weeks,
        finished: lib.finished,
        top: topSongs,
        title: (x) => x.track,
        href: songHref,
        badges: (key) => badges(lib, key),
        events: lib.events,
        note: '',
        empty: '<p class="muted">Noch keine Daten.</p>',
      };
}

export async function renderCharts(arg = '') {
  const lib = await library();
  const parts = arg.split('/');
  const albums = parts[0] === 'alben';
  if (albums) parts.shift();
  const [tab, value] = parts;
  const kind = ['monat', 'jahr', 'rekorde'].includes(tab) ? tab : 'woche';
  const m = modeOf(lib, albums);
  const nav = (items, active) =>
    `<nav class="tabs">${items.map(([k, label, href]) => `<a href="#${href}"${k === active ? ' class="active"' : ''}>${label}</a>`).join('')}</nav>`;
  const tabs =
    nav([[false, 'Songs', 'charts'], [true, 'Alben', 'charts/alben']], albums) +
    nav([['woche', 'Woche', m.base], ['monat', 'Monat', m.base + '/monat'], ['jahr', 'Jahr', m.base + '/jahr'], ['rekorde', 'Rekorde', m.base + '/rekorde']], kind);
  const body = !m.weeks.length
    ? m.empty
    : kind === 'woche' ? week(lib, m, Number(tab))
    : kind === 'rekorde' ? records(m)
    : period(lib, m, kind, value);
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

const item = (m, x, rank, meta, side) =>
  itemHtml({ rank, title: m.title(x), sub: x.artist, meta, href: m.href(x.key), badges: m.badges(x.key), side, cover: false });

function week(lib, m, start) {
  let i = m.weeks.findIndex((w) => w.start === start);
  if (i < 0) i = m.weeks.length - 1;
  const w = m.weeks[i];
  const fresh = m.events.filter((e) => e.at >= dayStart(w.start) && e.at < dayStart(w.start + 7));
  return `${picker(m.weeks.map((x) => [`${m.base}/${x.start}`, weekText(x.start)]), i)}
    <p class="muted">${dayText(w.start, { day: '2-digit', month: '2-digit' })}–${dayText(w.start + 6, { day: '2-digit', month: '2-digit', year: 'numeric' })}${
      w.start === lib.current ? ' · <span class="warning">läuft noch</span>' : ''}</p>
    <ol class="top charts">${w.entries
      .map((x) => item(m, x, `<b>${x.rank}</b>${trend(x.prev, x.rank)}`, `Höchster Platz ${x.peak} · ${weeksText(x.weeks)}`, fmtNum(x.plays)))
      .join('')}</ol>
    ${fresh.length ? `<h2 class="records-title">Neu ausgezeichnet in dieser Woche</h2><ul class="top">${eventItems(fresh)}</ul>` : ''}
    ${m.note}`;
}

// Top 100 of a month or year, with each entry's best weekly position in that time
// (finished weeks whose Thursday lies in it).
function period(lib, m, kind, value) {
  const keyOf = kind === 'jahr' ? weekYear : weekMonth;
  const keys = [...new Set(m.weeks.map((w) => keyOf(w.start)))];
  let i = keys.indexOf(value);
  if (i < 0) i = keys.length - 1;
  const key = keys[i];
  const [y, mo] = key.split('-').map(Number);
  const from = fromLocal(kind === 'jahr' ? Date.UTC(y, 0, 1) : Date.UTC(y, mo - 1, 1));
  const to = fromLocal(kind === 'jahr' ? Date.UTC(y + 1, 0, 1) : Date.UTC(y, mo, 1));
  const list = m.top(between(lib.plays, from, to), 100);
  const best = new Map();
  for (const w of m.finished) {
    if (keyOf(w.start) !== key) continue;
    for (const e of w.entries) if (!(best.get(e.key) <= e.rank)) best.set(e.key, e.rank);
  }
  const label = (k) => (kind === 'jahr' ? k : monthText(k));
  return `${picker(keys.map((k) => [`${m.base}/${kind}/${k}`, label(k)]), i)}
    <p class="muted">Top 100${Date.now() < to ? ' · <span class="warning">läuft noch</span>' : ''}</p>
    <ol class="top charts">${list
      .map((x, j) => item(m, x, `<b>${j + 1}</b>`, best.has(x.key) ? `Beste Woche: Platz ${best.get(x.key)}` : 'Nicht in den Wochencharts', fmtNum(x.plays)))
      .join('')}</ol>
    ${m.note}`;
}

function records(m) {
  const r = chartRecords(m.finished);
  const section = (title, rows) =>
    `<h2 class="records-title">${title}</h2>${rows.length ? `<ol class="top charts">${rows.join('')}</ol>` : '<p class="muted">Noch keine Daten.</p>'}`;
  const row = (x, i, side, meta) => item(m, x, `<b>${i + 1}</b>`, meta, side);
  const from = (prev) => (prev === 'new' ? 'NEU' : prev === 're' ? 'RE' : prev);
  return `<p class="muted">Aus allen abgeschlossenen Wochen.</p>
    ${section('Am längsten auf Platz 1', r.ones.map((x, i) => row(x, i, weeksText(x.ones))))}
    ${section('Die meisten Wochen in den Charts', r.weeks.map((x, i) => row(x, i, weeksText(x.weeks))))}
    ${section('Am längsten am Stück in den Charts', r.runs.map((x, i) => row(x, i, weeksText(x.longest.length), `${weekText(x.longest.from)} bis ${weekText(x.longest.to)}`)))}
    ${section('Die größten Sprünge', r.jumps.map((j, i) => row(j, i, `+${j.size}`, `Von ${from(j.prev)} auf ${j.rank} · ${weekText(j.week)}`)))}`;
}
