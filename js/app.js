import { getMeta, setMeta, lastOf } from './db.js';
import { importFiles } from './import.js';
import { sync } from './lastfm.js';
import { renderDashboard, fillYears, invalidate } from './dashboard.js';
import { saveBackup, loadBackup, deleteAll } from './settings.js';
import { renderWrapped } from './wrapped.js';
import { fmtNum, fmtDate } from './format.js';

const $ = (id) => document.getElementById(id);
const STALE_MS = 3 * 24 * 3600e3;
const VIEWS = ['setup', 'dashboard', 'settings'];

const isConfigured = async () => !!((await getMeta('lastfm_user')) && (await getMeta('lastfm_key')));

// Views: #dashboard (default), #settings, #setup (first start).
let synced = false;
async function route() {
  const configured = await isConfigured();
  let view = location.hash.slice(1);
  const wrappedYear = /^wrapped\/(\d{4})$/.exec(view)?.[1];
  if (!configured) view = 'setup';
  else if (wrappedYear) view = 'wrapped';
  else if (!VIEWS.includes(view)) view = 'dashboard';

  for (const v of VIEWS) $('view-' + v).hidden = v !== view;
  $('view-wrapped').hidden = view !== 'wrapped';
  document.body.classList.toggle('fullscreen', view === 'wrapped');
  if (view === 'wrapped') return renderWrapped(Number(wrappedYear));
  $('settings-link').hidden = !configured || view === 'settings';
  $('setup-lastfm').hidden = configured;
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
    for (const form of document.querySelectorAll('.lastfm-form')) {
      form.user.value = (await getMeta('lastfm_user')) ?? '';
      form.key.value = (await getMeta('lastfm_key')) ?? '';
    }
  }
}
window.addEventListener('hashchange', route);

for (const form of document.querySelectorAll('.lastfm-form')) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const first = !(await isConfigured());
    await setMeta('lastfm_user', form.user.value.trim());
    await setMeta('lastfm_key', form.key.value.trim());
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
      if (!$('view-dashboard').hidden) {
        await fillYears();
        renderDashboard();
      }
    }
  } catch (err) {
    $('sync-status').textContent = syncErrorText(err);
  }
  syncing = false;
  $('refresh').disabled = false;
  renderStatus();
}

function syncErrorText(err) {
  if (err.code === 10 || err.code === 26) return 'Der Last.fm-API-Key ist ungültig.';
  if (err.code === 6) return 'Last.fm-Benutzer nicht gefunden.';
  if (err.code) return 'Last.fm-Fehler: ' + err.message;
  return 'Keine Verbindung zu Last.fm.';
}

async function renderStatus() {
  const last = await lastOf('lastfm');
  $('last-song').textContent = last ? `Letzter Song von Last.fm: ${fmtDate(last)}` : 'Noch keine Songs von Last.fm.';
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

route();
navigator.serviceWorker?.register('sw.js');
