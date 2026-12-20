import { db } from './db.js';
import { periodRange, toLocal, weekYear, DAY } from './time.js';
import { counts, summarize, topArtists, topSongs, topAlbums, newArtists, longestStreak, msPerDay, msPerHour } from './stats.js';
import { fmtNum, escapeHtml as e } from './format.js';
import { library, badges, awardIcon } from './library.js';

const view = document.getElementById('view-wrapped');
const min = (ms) => fmtNum(Math.round(ms / 60e3));
const dayText = (day, opts) => new Date(day * DAY).toLocaleDateString('de-DE', { timeZone: 'UTC', ...opts });
const slide = (label, body) => `<section class="slide"><p class="label">${label}</p>${body}</section>`;

export async function renderWrapped(year) {
  const r = periodRange(year);
  const plays = await db.plays.where('played_at').between(r.from, r.to, true, false).toArray();
  const running = year === new Date(toLocal(Date.now())).getUTCFullYear();
  const slides = plays.some(counts) ? await buildSlides(year, r, plays, running) : [slide(year, '<p class="big-text">Für dieses Jahr gibt es noch keine Daten.</p>')];

  view.innerHTML = `
    <div class="progress">${slides.map(() => '<i></i>').join('')}</div>
    <a class="close" href="#dashboard" aria-label="Schließen">×</a>
    ${slides.join('')}`;
  show(0);
}

async function buildSlides(year, r, plays, running) {
  const total = summarize(plays);
  const artists = topArtists(plays, 5);
  const songs = topSongs(plays, 5);
  const album = topAlbums(plays, 1)[0];
  const days = msPerDay(plays, Math.max(r.from, plays[0].played_at), r.to - 1);
  const bestDay = days.reduce((a, b) => (b.ms > a.ms ? b : a));
  const hours = msPerHour(plays);
  const bestHour = hours.indexOf(Math.max(...hours));
  const streak = longestStreak(plays);

  // New artists: only meaningful if there is data before this year.
  const known = new Set();
  await db.plays.where('played_at').below(r.from).each((p) => counts(p) && known.add(p.artist_key));
  const fresh = known.size ? newArtists(plays, known) : null;

  const lib = await library();
  const songList = (n) =>
    `<ol class="list">${songs.slice(0, n).map((s) => `<li><b>${e(s.track)} <span class="badges">${badges(lib, s.key)}</span></b><small>${e(s.artist)}</small></li>`).join('')}</ol>`;

  const slides = [
    slide(`Dein Jahr ${year}${running ? ' (bis heute)' : ''}`,
      `<p class="big">${min(total.ms)}</p><p class="big-text">Minuten Musik</p>
       <p class="sub">Das sind ${fmtNum(Math.round(total.ms / DAY * 10) / 10)} Tage am Stück.</p>`),
    slide('Dein Top-Künstler',
      `<p class="name">${e(artists[0].artist)}</p>
       <p class="sub">${fmtNum(artists[0].plays)} Plays · ${min(artists[0].ms)} Minuten</p>`),
    slide('Deine Top 5 Songs', songList(5)),
  ];
  slides.push(...chartSlides(lib, year));
  if (album) {
    slides.push(slide('Dein Top-Album',
      `<p class="name">${e(album.album)}</p><p class="sub">${e(album.artist)} · ${fmtNum(album.plays)} Plays</p>`));
  }
  slides.push(
    slide('Dein meistgehörter Tag',
      `<p class="name">${dayText(bestDay.day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
       <p class="sub">${min(bestDay.ms)} Minuten Musik an einem Tag</p>`),
    slide('Deine Lieblings-Uhrzeit',
      `<p class="big">${bestHour}–${bestHour + 1} Uhr</p>
       <p class="sub">Da hörst du am meisten Musik: ${min(hours[bestHour])} Minuten im Jahr.</p>`)
  );
  if (fresh) {
    slides.push(slide('Neu entdeckt',
      `<p class="big">${fmtNum(fresh.length)}</p><p class="big-text">Künstler zum ersten Mal gehört</p>
       ${fresh.length ? `<ol class="list">${fresh.slice(0, 3).map((a) => `<li><b>${e(a.artist)}</b><small>${fmtNum(a.plays)} Plays</small></li>`).join('')}</ol>` : ''}`));
  }
  slides.push(
    slide('Deine längste Serie',
      `<p class="big">${fmtNum(streak.length)}</p><p class="big-text">Tage am Stück mit Musik</p>
       <p class="sub">${dayText(streak.from, { day: 'numeric', month: 'long' })} bis ${dayText(streak.to, { day: 'numeric', month: 'long' })}</p>`),
    `<section class="slide final"><div class="final-card">
       <p class="final-title">Wrapped ${year}${running ? ' <small>bis heute</small>' : ''}</p>
       <p class="final-minutes"><b>${min(total.ms)}</b> Minuten</p>
       <div class="final-cols">
         <div><h3>Top-Künstler</h3><ol>${artists.map((a) => `<li>${e(a.artist)}</li>`).join('')}</ol></div>
         <div><h3>Top-Songs</h3><ol>${songs.map((s) => `<li>${e(s.track)}</li>`).join('')}</ol></div>
       </div>
       <p class="final-facts">${fmtNum(total.artists)} Künstler · ${fmtNum(total.songs)} Songs · ${fmtNum(streak.length)} Tage Serie${
         numberOnes(lib, year).length ? ` · ${fmtNum(numberOnes(lib, year).length)} Nr.-1-Hits` : ''}</p>
       <p class="final-credit">Daten: Spotify &amp; ListenBrainz</p>
     </div></section>`
  );
  return slides;
}

// Songs at number 1 of finished weeks of the year (week of its Thursday), most weeks at 1 first.
function numberOnes(lib, year) {
  const ones = new Map();
  for (const w of lib.finished) {
    if (weekYear(w.start) !== String(year) || !w.entries.length) continue;
    const e = w.entries[0];
    const o = ones.get(e.key) ?? { ...e, weeks: 0 };
    o.weeks++;
    ones.set(e.key, o);
  }
  return [...ones.values()].sort((a, b) => b.weeks - a.weeks);
}

// Slides about the weekly charts and new awards; each only if there is something to show.
function chartSlides(lib, year) {
  const slides = [];
  const ones = numberOnes(lib, year);
  const weeks = (n) => `${fmtNum(n)} ${n === 1 ? 'Woche' : 'Wochen'}`;
  if (ones.length) {
    slides.push(
      slide(`Deine Nummer-1-Hits ${year}`,
        `<p class="big">${fmtNum(ones.length)}</p><p class="big-text">${ones.length === 1 ? 'Song' : 'Songs'} auf Platz 1 deiner Wochencharts</p>
         <ol class="list">${ones.slice(0, 5).map((o) => `<li><b>${e(o.track)}</b><small>${e(o.artist)} · ${weeks(o.weeks)} auf Platz 1</small></li>`).join('')}</ol>`),
      slide('Am längsten auf Platz 1',
        `<p class="big">${fmtNum(ones[0].weeks)}</p><p class="big-text">${ones[0].weeks === 1 ? 'Woche' : 'Wochen'} auf Platz 1</p>
         <p class="name">${e(ones[0].track)}</p><p class="sub">${e(ones[0].artist)}</p>`)
    );
  }
  const inYear = (ev, kind) => ev.award.kind === kind && ev.award.times === 1 && new Date(toLocal(ev.at)).getUTCFullYear() === year;
  const platinum = lib.events.filter((ev) => inYear(ev, 'platinum'));
  const diamond = lib.events.filter((ev) => inYear(ev, 'diamond'));
  if (platinum.length) {
    slides.push(
      slide(`Neue Platin-Songs ${year}`,
        `<p class="big">${fmtNum(platinum.length)}</p><p class="big-text">${platinum.length === 1 ? 'Song hat' : 'Songs haben'} 50 Streams geknackt</p>
         <ol class="list">${platinum.slice(0, 5).map((ev) => `<li><b>${e(ev.track)} <span class="badges">${awardIcon('platinum')}</span></b><small>${e(ev.artist)}</small></li>`).join('')}</ol>
         ${diamond.length ? `<p class="sub">Dazu ${fmtNum(diamond.length)} neue Diamant-${diamond.length === 1 ? 'Song' : 'Songs'} ${awardIcon('diamond')}</p>` : ''}`)
    );
  }
  return slides;
}

// Navigation: tap right/left, swipe, arrow keys, Escape.
let index = 0;
function show(i) {
  const slides = view.querySelectorAll('.slide');
  index = Math.max(0, Math.min(i, slides.length - 1));
  slides.forEach((s, j) => (s.hidden = j !== index));
  view.querySelectorAll('.progress i').forEach((bar, j) => bar.classList.toggle('done', j <= index));
  view.classList.toggle('on-final', slides[index]?.classList.contains('final'));
}

let touchX = null, touchY = null, swiped = false;
view.addEventListener('touchstart', (ev) => {
  [touchX, touchY] = [ev.touches[0].clientX, ev.touches[0].clientY];
  swiped = false;
}, { passive: true });
view.addEventListener('touchend', (ev) => {
  const dx = ev.changedTouches[0].clientX - touchX, dy = ev.changedTouches[0].clientY - touchY;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
    swiped = true;
    show(index + (dx < 0 ? 1 : -1));
  }
});
view.addEventListener('click', (ev) => {
  if (swiped || ev.target.closest('.close')) return;
  show(index + (ev.clientX < innerWidth / 3 ? -1 : 1));
});
document.addEventListener('keydown', (ev) => {
  if (view.hidden) return;
  if (ev.key === 'ArrowRight') show(index + 1);
  if (ev.key === 'ArrowLeft') show(index - 1);
  if (ev.key === 'Escape') location.hash = 'dashboard';
});
