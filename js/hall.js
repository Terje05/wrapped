// Hall of fame (#ruhmeshalle): all songs with an award, highest award first, and the newest awards.
import { library, badges, awardText, awardSummary, eventItems, songHref } from './library.js';
import { award } from './stats.js';
import { fmtNum, fmtDay, itemHtml } from './format.js';

export async function renderHall() {
  const lib = await library();
  const reached = new Map(lib.events.map((e) => [e.key, e.at])); // last event = current award
  const songs = [...lib.songs.values()].filter((s) => award(s.plays)); // sorted by streams = by award
  const section = (kind, title) => {
    const list = songs.filter((s) => award(s.plays).kind === kind);
    if (!list.length) return '';
    return `<h2 class="records-title">${title}</h2><ol class="top">${list
      .map((s, i) =>
        itemHtml({
          rank: i + 1,
          title: s.track,
          sub: s.artist,
          meta: `${awardText(award(s.plays))} seit ${fmtDay(reached.get(s.key))}`,
          href: songHref(s.key),
          badges: badges(lib, s.key),
          side: fmtNum(s.plays),
          cover: false,
        })
      )
      .join('')}</ol>`;
  };
  document.getElementById('hall').innerHTML = `
    <div class="card">
      <h2>Ruhmeshalle</h2>
      <p class="award-summary">${awardSummary(songs)}</p>
      <p class="muted">Gold ab 25 Streams, Platin ab 50, Diamant ab 500.</p>
      ${songs.length ? '' : '<p class="muted">Noch kein Song ausgezeichnet.</p>'}
      ${section('diamond', 'Diamant')}${section('platinum', 'Platin')}${section('gold', 'Gold')}
    </div>
    ${lib.events.length ? `<div class="card"><h2>Neueste Auszeichnungen</h2><ul class="top">${eventItems(lib.events.slice(-10).reverse())}</ul></div>` : ''}`;
}
