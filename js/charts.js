// Weekly charts view: #charts (latest week) or #charts/<local day of the Monday>.
import { library, badges, songHref } from './library.js';
import { isoWeek, DAY } from './time.js';
import { fmtNum, itemHtml } from './format.js';

const $ = (id) => document.getElementById(id);
const dayText = (day, opts) => new Date(day * DAY).toLocaleDateString('de-DE', { timeZone: 'UTC', ...opts });
const weekText = (start) => {
  const { week, year } = isoWeek(start);
  return `KW ${week} · ${year}`;
};

function trend(prev, rank) {
  if (prev === 'new') return '<small class="trend new">NEU</small>';
  if (prev === 're') return '<small class="trend">RE</small>';
  if (prev === rank) return '<small class="trend">=</small>';
  return prev > rank ? `<small class="trend up">▲${prev - rank}</small>` : `<small class="trend down">▼${rank - prev}</small>`;
}

export async function renderCharts(start) {
  const lib = await library();
  const weeks = lib.weeks;
  if (!weeks.length) {
    $('charts').innerHTML = '<div class="card"><p class="muted">Noch keine Daten.</p></div>';
    return;
  }
  let i = weeks.findIndex((w) => w.start === start);
  if (i < 0) i = weeks.length - 1;
  const w = weeks[i];
  const nav = (j, label) =>
    weeks[j] ? `<a class="button small secondary" href="#charts/${weeks[j].start}">${label}</a>` : `<span class="button small secondary" aria-disabled="true">${label}</span>`;

  $('charts').innerHTML = `
    <div class="card">
      <div class="week-nav">
        ${nav(i - 1, '‹')}
        <select id="week-select" aria-label="Woche">${weeks
          .map((x, j) => `<option value="${x.start}"${j === i ? ' selected' : ''}>${weekText(x.start)}</option>`)
          .reverse()
          .join('')}</select>
        ${nav(i + 1, '›')}
      </div>
      <p class="muted">${dayText(w.start, { day: '2-digit', month: '2-digit' })}–${dayText(w.start + 6, { day: '2-digit', month: '2-digit', year: 'numeric' })}${
        w.start === lib.current ? ' · <span class="warning">läuft noch</span>' : ''}</p>
      <ol class="top charts">${w.entries
        .map((x) =>
          itemHtml({
            rank: `<b>${x.rank}</b>${trend(x.prev, x.rank)}`,
            title: x.track,
            sub: x.artist,
            meta: `Höchster Platz ${x.peak} · ${x.weeks} ${x.weeks === 1 ? 'Woche' : 'Wochen'}`,
            href: songHref(x.key),
            badges: badges(lib, x.key),
            side: fmtNum(x.plays),
            cover: false,
          })
        )
        .join('')}</ol>
    </div>`;
  $('week-select').addEventListener('change', (ev) => (location.hash = 'charts/' + ev.target.value));
}
