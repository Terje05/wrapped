import { isoWeek } from './time.js';

export const fmtNum = (n) => n.toLocaleString('de-DE');

export const fmtDate = (ms) =>
  new Date(ms).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });

export function fmtDuration(ms) {
  const min = Math.round(ms / 60e3);
  if (min < 60) return `${min} Min.`;
  return `${fmtNum(Math.floor(min / 60))} Std. ${min % 60} Min.`;
}

export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// One row of a list. title, sub and meta are plain text; rank, badges and side are HTML.
export function itemHtml({ rank, title, sub = '', meta = '', href, badges = '', side = '', cover = true }) {
  const inner = `${rank !== undefined ? `<span class="rank">${rank}</span>` : ''}
    ${cover ? `<span class="cover" aria-hidden="true">${escapeHtml(([...title.trim()][0] || '–').toUpperCase())}</span>` : ''}
    <span class="name"><b>${escapeHtml(title)}</b>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}${meta ? `<small>${escapeHtml(meta)}</small>` : ''}</span>
    ${badges ? `<span class="badges">${badges}</span>` : ''}
    <span class="count">${side}</span>`;
  return `<li>${href ? `<a href="${escapeHtml(href)}">${inner}</a>` : inner}</li>`;
}

export const fmtDay = (ms) => new Date(ms).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' });

// "KW 49 · 2026" for the Monday (local day) of a week
export function weekText(start) {
  const { week, year } = isoWeek(start);
  return `KW ${week} · ${year}`;
}
