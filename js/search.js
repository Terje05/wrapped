// Search over all songs and artists, and their detail pages (#song/<key>, #artist/<key>).
import { library, badges, awardText, songHref, artistHref } from './library.js';
import { award } from './stats.js';
import { norm } from './parse.js';
import { fmtNum, fmtDuration, fmtDay, itemHtml, escapeHtml as e } from './format.js';

const $ = (id) => document.getElementById(id);
const songItem = (lib, s) =>
  itemHtml({ title: s.track, sub: s.artist, href: songHref(s.key), badges: badges(lib, s.key), side: fmtNum(s.plays) });

export async function renderSearch() {
  const q = norm($('search-input').value);
  if (!q) {
    $('search-results').innerHTML = '<p class="muted">Tippe einen Song oder Künstler ein.</p>';
    return;
  }
  const lib = await library();
  if (norm($('search-input').value) !== q) return; // typed on meanwhile
  const artists = [...lib.artists.values()].filter((a) => a.key.includes(q)).slice(0, 10);
  const songs = [...lib.songs.values()]
    .filter((s) => norm(s.track).includes(q) || s.artist_key.includes(q))
    .slice(0, 30);
  $('search-results').innerHTML =
    (artists.length
      ? `<h2>Künstler</h2><ul class="top">${artists.map((a) => itemHtml({ title: a.artist, href: artistHref(a.key), side: fmtNum(a.plays) })).join('')}</ul>`
      : '') +
    (songs.length ? `<h2>Songs</h2><ul class="top">${songs.map((s) => songItem(lib, s)).join('')}</ul>` : '') +
    (artists.length || songs.length ? '' : '<p class="muted">Nichts gefunden.</p>');
}

const tiles = (pairs) =>
  `<div class="tiles">${pairs.map(([label, value]) => `<div class="tile"><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>`;

export async function renderSong(key) {
  const lib = await library();
  const s = lib.songs.get(key);
  if (!s) return notFound();
  const a = award(s.plays);
  const next = !a ? ['Gold', 25] : a.kind === 'gold' ? ['Platin', 50] : [awardText({ kind: 'platinum', times: a.times + 1 }), (a.times + 1) * 50];
  const c = lib.chart.get(key);
  $('detail').innerHTML = `
    <div class="card">
      <h2 class="detail-title">${e(s.track)}</h2>
      <p><a href="${artistHref(s.artist_key)}">${e(s.artist)}</a></p>
      <p class="detail-award">${badges(lib, key)}
        <span>${a ? `<b>${awardText(a)}</b><br>` : ''}<span class="muted">Noch ${fmtNum(next[1] - s.plays)} Streams bis ${next[0]}</span></span></p>
    </div>
    ${tiles([['Streams', fmtNum(s.plays)], ['Hörzeit', fmtDuration(s.ms)], ['Zum ersten Mal', fmtDay(s.first)], ['Zuletzt', fmtDay(s.last)]])}
    <div class="card">
      <h2>Wochencharts</h2>
      <p>${c
        ? `Höchste Platzierung: <b>Platz ${c.peak}</b>${c.ones ? ` (${fmtNum(c.ones)} ${c.ones === 1 ? 'Woche' : 'Wochen'} auf Platz 1)` : ''}<br>
           ${fmtNum(c.weeks)} ${c.weeks === 1 ? 'Woche' : 'Wochen'} in den Top 20`
        : '<span class="muted">War noch nicht in den Top 20 einer abgeschlossenen Woche.</span>'}</p>
    </div>`;
}

export async function renderArtist(key) {
  const lib = await library();
  const a = lib.artists.get(key);
  if (!a) return notFound();
  const songs = [...lib.songs.values()].filter((s) => s.artist_key === key);
  const charted = songs.filter((s) => lib.chart.has(s.key));
  const ones = charted.filter((s) => lib.chart.get(s.key).ones);
  $('detail').innerHTML = `
    <div class="card"><h2 class="detail-title">${e(a.artist)}</h2></div>
    ${tiles([['Streams', fmtNum(a.plays)], ['Hörzeit', fmtDuration(a.ms)], ['Songs', fmtNum(songs.length)], ['Zum ersten Mal', fmtDay(a.first)]])}
    <div class="card">
      <h2>Wochencharts</h2>
      <p>${fmtNum(charted.length)} ${charted.length === 1 ? 'Song' : 'Songs'} in den Top 20 · ${fmtNum(ones.length)} auf Platz 1</p>
    </div>
    <div class="card">
      <h2>Top-Songs</h2>
      <ol class="top">${songs.slice(0, 10).map((s, i) => itemHtml({ rank: i + 1, title: s.track, href: songHref(s.key), badges: badges(lib, s.key), side: fmtNum(s.plays) })).join('')}</ol>
    </div>`;
}

function notFound() {
  $('detail').innerHTML = '<div class="card"><p class="muted">Nicht gefunden.</p></div>';
}
