export const fmtNum = (n) => n.toLocaleString('de-DE');

export const fmtDate = (ms) =>
  new Date(ms).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });

export function fmtDuration(ms) {
  const min = Math.round(ms / 60e3);
  if (min < 60) return `${min} Min.`;
  return `${fmtNum(Math.floor(min / 60))} Std. ${min % 60} Min.`;
}

export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
