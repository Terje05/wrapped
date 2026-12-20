// Search over all songs and artists, and their detail pages (#song/<key>, #artist/<key>, #album/<key>).
import { library, badges, albumBadges, awardText, awardSummary, songHref, artistHref, albumHref } from './library.js';
import { award, nextAward, albumAward, nextAlbumAward } from './stats.js';
import { norm } from './parse.js';
import { fmtNum, fmtDuration, fmtDay, itemHtml, weekText, escapeHtml as e } from './format.js';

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
    .filter((s) => norm(s.track).includes(q) || s.credits.some((c) => c.key.includes(q)))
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
  const next = nextAward(s.plays);
  const c = lib.chart.get(key);
  $('detail').innerHTML = `
    <div class="card">
      <h2 class="detail-title">${e(s.track)}</h2>
      <p>${s.credits.map((c) => `<a href="${artistHref(c.key)}">${e(c.name)}</a>`).join(' · ')}</p>
      ${s.album ? `<p class="muted">Album: <a href="${albumHref(s.album.key)}">${e(s.album.album)}</a></p>` : ''}
      <p class="detail-award">${badges(lib, key)}
        <span>${a ? `<b>${awardText(a)}</b><br>` : ''}<span class="muted">Noch ${fmtNum(next.plays - s.plays)} Streams bis ${awardText(next.award)}</span></span></p>
    </div>
    ${tiles([['Streams', fmtNum(s.plays)], ['Hörzeit', fmtDuration(s.ms)], ['Zum ersten Mal', fmtDay(s.first)], ['Zuletzt', fmtDay(s.last)]])}
    <div class="card">
      <h2>Wochencharts</h2>
      <p>${c
        ? `Höchste Platzierung: <b>Platz ${c.peak}</b>${c.ones ? ` (${fmtNum(c.ones)} ${c.ones === 1 ? 'Woche' : 'Wochen'} auf Platz 1)` : ''}<br>
           ${fmtNum(c.weeks)} ${c.weeks === 1 ? 'Woche' : 'Wochen'} in den Top 20`
        : '<span class="muted">War noch nicht in den Top 20 einer abgeschlossenen Woche.</span>'}</p>
      ${c ? '<div class="chart"><canvas id="chart-song"></canvas></div>' : ''}
    </div>`;
  if (c) rankChart(lib.finished, c);
}

export async function renderAlbum(key) {
  const lib = await library();
  const al = lib.albums.get(key);
  if (!al) return notFound();
  const a = albumAward(al.plays);
  const next = nextAlbumAward(al.plays);
  const c = lib.albumChart.get(key);
  const songs = [...lib.songs.values()].filter((s) => s.album?.key === key); // sorted by streams
  $('detail').innerHTML = `
    <div class="card">
      <h2 class="detail-title">${e(al.album)}</h2>
      <p><a href="${artistHref(key.split('\u001f')[0])}">${e(al.artist)}</a></p>
      <p class="detail-award">${albumBadges(lib, key)}
        <span>${a ? `<b>${awardText(a)}</b><br>` : ''}<span class="muted">Noch ${fmtNum(next.plays - al.plays)} Streams bis ${awardText(next.award)}</span></span></p>
    </div>
    ${tiles([['Streams', fmtNum(al.plays)], ['Hörzeit', fmtDuration(al.ms)], ['Songs', fmtNum(songs.length)], ['Zum ersten Mal', fmtDay(al.first)]])}
    <div class="card">
      <h2>Album-Charts</h2>
      <p>${c
        ? `Höchste Platzierung: <b>Platz ${c.peak}</b>${c.ones ? ` (${fmtNum(c.ones)} ${c.ones === 1 ? 'Woche' : 'Wochen'} auf Platz 1)` : ''}<br>
           ${fmtNum(c.weeks)} ${c.weeks === 1 ? 'Woche' : 'Wochen'} in den Top 20`
        : '<span class="muted">War noch nicht in den Top 20 einer abgeschlossenen Woche.</span>'}</p>
      ${c ? '<div class="chart"><canvas id="chart-song"></canvas></div>' : ''}
    </div>
    <div class="card">
      <h2>Songs</h2>
      <ol class="top">${songs.map((s, i) => itemHtml({ rank: i + 1, title: s.track, href: songHref(s.key), badges: badges(lib, s.key), side: fmtNum(s.plays), cover: false })).join('')}</ol>
    </div>`;
  if (c) rankChart(lib.albumFinished, c);
}

// Chart position per week, from the first chart week to the last finished week; gaps = not in the Top 20.
let songChart = null;
// finished: the finished chart weeks that c.ranks belongs to (songs or albums).
function rankChart(finished, c) {
  songChart?.destroy();
  const from = finished.findIndex((w) => w.start === c.first);
  const weeks = finished.slice(from);
  songChart = new window.Chart($('chart-song'), {
    type: 'line',
    data: {
      labels: weeks.map((w) => weekText(w.start).replace(' · ', '/')),
      datasets: [{ data: c.ranks.slice(from), borderColor: '#1ed760', backgroundColor: '#1ed760', pointRadius: 3, spanGaps: false, tension: 0 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: { padding: { top: 6, right: 6 } },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx) => `Platz ${ctx.raw}` } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#9a9a9a', maxRotation: 0, autoSkip: true, maxTicksLimit: 5 } },
        y: { reverse: true, min: 1, max: 20, grid: { color: '#2c2c2c' }, ticks: { color: '#9a9a9a', stepSize: 1, callback: (v) => ([1, 5, 10, 15, 20].includes(v) ? v : null), autoSkip: false } },
      },
    },
  });
}

export async function renderArtist(key) {
  const lib = await library();
  const a = lib.artists.get(key);
  if (!a) return notFound();
  const songs = [...lib.songs.values()].filter((s) => s.credits.some((c) => c.key === key)); // sorted by streams, incl. features
  const charted = songs.filter((s) => lib.chart.has(s.key)).sort((x, y) => lib.chart.get(x.key).first - lib.chart.get(y.key).first);
  const ones = charted.filter((s) => lib.chart.get(s.key).ones);
  const awards = songs.map((s) => award(s.plays)).filter(Boolean);
  const count = (n, one, many) => `${fmtNum(n)} ${n === 1 ? one : many}`;

  $('detail').innerHTML = `
    <div class="card">
      <h2 class="detail-title">${e(a.artist)}</h2>
      <p class="muted">Platz ${fmtNum(a.rank)} deiner Top-Künstler</p>
    </div>
    ${tiles([['Streams', fmtNum(a.plays)], ['Hörzeit', fmtDuration(a.ms)], ['Songs', fmtNum(songs.length)], ['Zum ersten Mal', fmtDay(a.first)]])}
    <div class="card">
      <h2>Auszeichnungen</h2>
      <p class="award-summary">
        <span><span class="one">1</span> ${count(ones.length, 'Nummer-1-Hit', 'Nummer-1-Hits')}</span>
        ${awardSummary(songs)}
      </p>
      ${ones.length || awards.length
        ? `<ul class="top">${songs.filter((s) => award(s.plays) || lib.chart.get(s.key)?.ones).map((s) => itemHtml({ title: s.track, href: songHref(s.key), badges: badges(lib, s.key), side: fmtNum(s.plays) })).join('')}</ul>`
        : ''}
    </div>
    <div class="card">
      <h2>Charthistorie</h2>
      ${charted.length
        ? `<ol class="top charts">${charted.map((s) => {
            const c = lib.chart.get(s.key);
            return itemHtml({
              rank: `<b>${c.peak}</b><small class="trend">Platz</small>`,
              title: s.track,
              sub: `Einstieg ${weekText(c.first)}`,
              meta: `${count(c.weeks, 'Woche', 'Wochen')}${c.ones ? ` · ${fmtNum(c.ones)}× Platz 1` : ' in den Charts'}`,
              href: songHref(s.key),
              badges: badges(lib, s.key),
              cover: false,
            });
          }).join('')}</ol>`
        : '<p class="muted">Noch kein Song in den Top 20 einer abgeschlossenen Woche.</p>'}
    </div>
    <div class="card">
      <h2>Alle Songs</h2>
      <ol class="top">${songs.map((s, i) => itemHtml({ rank: i + 1, title: s.track, href: songHref(s.key), badges: badges(lib, s.key), side: fmtNum(s.plays) })).join('')}</ol>
    </div>`;
}

function notFound() {
  $('detail').innerHTML = '<div class="card"><p class="muted">Nicht gefunden.</p></div>';
}
