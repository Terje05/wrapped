import { db, getMeta, setMeta, lastOf, migrateKeys } from './db.js';
import { importFiles } from './import.js';
import { sync } from './listenbrainz.js';
import { renderDashboard, fillYears } from './dashboard.js';
import { invalidate } from './library.js';
import { renderCharts } from './charts.js';
import { renderHall } from './hall.js';
import { renderSearch, renderSong, renderArtist, renderAlbum } from './search.js';
import { saveBackup, loadBackup, deleteAll } from './settings.js';
import { renderWrapped, renderMonthReview } from './wrapped.js';
import { fmtNum, fmtDate, fmtDay } from './format.js';

const $ = (id) => document.getElementById(id);
const STALE_MS = 3 * 24 * 3600e3;
const VIEWS = ['setup', 'dashboard', 'charts', 'hall', 'search', 'detail', 'settings'];

const isConfigured = async () => !!(await getMeta('lb_user'));

// Views: #dashboard (default), #charts[/…] (see charts.js), #ruhmeshalle, #search, #song/<key>, #artist/<key>, #album/<key>, #wrapped/<year> or /<yyyy-mm> (monthly review),
// #settings, #setup (first start).
let synced = false;
async function route() {
  const configured = await isConfigured();
  const hash = location.hash.slice(1);
  const slash = hash.indexOf('/');
  const [name, arg] = slash < 0 ? [hash, ''] : [hash.slice(0, slash), decodeURIComponent(hash.slice(slash + 1))];
  const wrappedYear = name === 'wrapped' && /^\d{4}(-\d{2})?$/.test(arg) ? arg : null; // year or month (review)
  let view = name;
  if (!configured) view = 'setup';
  else if (wrappedYear) view = 'wrapped';
  else if (name === 'song' || name === 'artist' || name === 'album') view = 'detail';
  else if (name === 'ruhmeshalle') view = 'hall';
  else if (!VIEWS.includes(view)) view = 'dashboard';

  for (const v of VIEWS) $('view-' + v).hidden = v !== view;
  $('view-wrapped').hidden = view !== 'wrapped';
  document.body.classList.toggle('fullscreen', view === 'wrapped');
  if (view === 'wrapped') return wrappedYear.length > 4 ? renderMonthReview(wrappedYear) : renderWrapped(Number(wrappedYear));
  $('settings-link').hidden = !configured || view === 'settings';
  $('nav').hidden = !configured || view === 'settings';
  for (const a of $('nav').querySelectorAll('a')) a.classList.toggle('active', a.dataset.view === view);
  if (view !== 'setup' && view !== 'settings') scrollTo(0, 0);
  if (view === 'charts') renderCharts(arg);
  if (view === 'search') renderSearch();
  if (view === 'hall') renderHall();
  if (view === 'detail') ({ song: renderSong, artist: renderArtist, album: renderAlbum })[name](arg);
  $('setup-user').hidden = configured;
  $('setup-import').hidden = !configured;

  if (view === 'dashboard') {
    await fillYears();
    renderDashboard();
    renderStatus();
    if (!synced) {
      synced = true; // sync once per app start; before that the export may still be imported
      runSync();
    }
  }
  if (view === 'settings') {
    const [count, first, last] = await Promise.all([db.plays.count(), db.plays.orderBy('played_at').first(), db.plays.orderBy('played_at').last()]);
    $('data-status').textContent = count
      ? `Gespeichert: ${fmtNum(count)} Songs vom ${fmtDay(first.played_at)} bis ${fmtDay(last.played_at)}.`
      : 'Noch keine Songs gespeichert.';
    for (const form of document.querySelectorAll('.user-form')) form.user.value = (await getMeta('lb_user')) ?? '';
  }
}
window.addEventListener('hashchange', route);

for (const form of document.querySelectorAll('.user-form')) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const first = !(await isConfigured());
    await setMeta('lb_user', form.user.value.trim());
    navigator.storage?.persist?.();
    synced = false;
    location.hash = first ? 'setup' : 'dashboard';
    route();
  });
}

for (const input of document.querySelectorAll('.import-files')) {
  input.addEventListener('change', async () => {
    const files = [...input.files];
    const status = input.closest('.card').querySelector('.import-status');
    if (!files.length) return;
    status.textContent = 'Importiere …';
    try {
      const { read, total } = await importFiles(files);
      status.textContent = read
        ? `${fmtNum(read)} Songs gelesen, insgesamt ${fmtNum(total)} gespeichert.`
        : 'In diesen Dateien wurden keine Songs gefunden.';
    } catch (err) {
      status.textContent = 'Fehler beim Import: ' + err.message;
    }
    input.value = '';
    invalidate();
  });
}

$('period').addEventListener('change', renderDashboard);
$('search-input').addEventListener('input', renderSearch);
// Back from a detail page; the installed app has no browser back button.
$('back').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = 'search')));
$('refresh').addEventListener('click', () => runSync());

let syncing = false;
async function runSync() {
  if (syncing) return;
  syncing = true;
  $('refresh').disabled = true;
  try {
    const added = await sync((text) => ($('sync-status').textContent = text));
    $('sync-status').textContent = added ? `${fmtNum(added)} neue Songs.` : 'Keine neuen Songs.';
    if (added) {
      invalidate();
      if ($('view-settings').hidden && $('view-wrapped').hidden) route();
    }
  } catch (err) {
    $('sync-status').textContent = syncErrorText(err);
  }
  syncing = false;
  $('refresh').disabled = false;
  renderStatus();
}

function syncErrorText(err) {
  if (err.status === 404) return 'ListenBrainz-Benutzer nicht gefunden.';
  if (err.status) return 'ListenBrainz-Fehler: ' + err.message;
  return 'Keine Verbindung zu ListenBrainz.';
}

async function renderStatus() {
  const last = await lastOf('listenbrainz');
  $('last-song').textContent = last ? `Letzter Song von ListenBrainz: ${fmtDate(last)}` : 'Noch keine Songs von ListenBrainz.';
  $('stale').hidden = !!last && Date.now() - last < STALE_MS;
}

$('backup-save').addEventListener('click', async () => {
  $('backup-status').textContent = 'Erstelle Backup …';
  try {
    const n = await saveBackup();
    $('backup-status').textContent = `Backup mit ${fmtNum(n)} Songs erstellt.`;
  } catch (err) {
    $('backup-status').textContent = 'Fehler: ' + err.message;
  }
});

$('backup-load').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const n = await loadBackup(file);
    if (n === null) return;
    location.hash = 'dashboard';
    location.reload();
  } catch (err) {
    $('backup-status').textContent = 'Fehler beim Einlesen: ' + err.message;
  }
});

$('delete-all').addEventListener('click', async () => {
  if (!(await deleteAll())) return;
  location.hash = '';
  location.reload();
});

// Updates: the service worker loads a new version completely in the background. If one is ready
// at start, switch to it and reload once, so the app never runs with a mix of old and new files.
const sw = navigator.serviceWorker;
const registration = await sw?.getRegistration().catch(() => null);
if (registration?.waiting && sw.controller) {
  sw.addEventListener('controllerchange', () => location.reload());
  registration.waiting.postMessage('skipWaiting');
} else {
  await migrateKeys();
  route();
  sw?.register('sw.js').catch(() => {});
}
