import { db, getMeta, setMeta, lastOf } from './db.js';
import { makePlay, parseListen, outsideExport } from './parse.js';

const API = 'https://api.listenbrainz.org/1/user/';
const PAGE = 1000; // maximum per request
const MIN_INTERVAL = 250; // at most 4 requests per second
const DEFAULT_MS = 210e3; // 3:30

export class SyncError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastRequest = 0;

async function call(user, params) {
  for (let attempt = 1; ; attempt++) {
    const wait = lastRequest + MIN_INTERVAL - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const res = await fetch(API + encodeURIComponent(user) + '/listens?' + new URLSearchParams(params));
    if (res.status === 429 && attempt < 5) {
      await sleep((Number(res.headers.get('X-RateLimit-Reset-In')) || 5) * 1000 + 500);
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new SyncError(res.status, data.error || `HTTP ${res.status}`);
    return data.payload.listens;
  }
}

// Fetches all listens since the last stored one. onProgress(text) reports the status.
export async function sync(onProgress = () => {}) {
  const user = await getMeta('lb_user');
  if (!user) return 0;
  const exportFrom = (await getMeta('export_from')) ?? Infinity;
  const exportTo = (await getMeta('export_to')) ?? -Infinity;
  const latest = Math.max((await lastOf('listenbrainz')) ?? 0, Number.isFinite(exportTo) ? exportTo : 0);

  // The API returns the oldest listens after min_ts (exclusive), newest first within a page.
  // Going on from the newest timestamp minus 1 s keeps listens of the same second; uid removes doubles.
  const listens = [];
  let minTs = Math.floor(latest / 1000);
  for (let page = 1; ; page++) {
    onProgress(`Lade neue Songs von ListenBrainz (${listens.length} bisher) …`);
    const batch = await call(user, { min_ts: minTs, count: PAGE });
    for (const l of batch) {
      const p = parseListen(l);
      if (p && outsideExport(p, exportFrom, exportTo)) listens.push(p);
    }
    if (batch.length < PAGE) break;
    minTs = Math.max(...batch.map((l) => l.listened_at)) - 1;
  }
  await setMeta('last_sync', Date.now());
  if (!listens.length) return 0;

  // Duration estimate: 1. track length from ListenBrainz, 2. longest ms_played in the export, 3. 3:30.
  const keys = [...new Set(listens.map((p) => p.track_key))];
  const cached = await db.durations.bulkGet(keys);
  const fromExport = new Map(keys.map((k, i) => [k, cached[i]?.ms]));
  const plays = listens.map(({ duration_ms, ...p }) =>
    makePlay({ ...p, ms_played: duration_ms || fromExport.get(p.track_key) || DEFAULT_MS, source: 'listenbrainz', is_estimated: true })
  );
  const before = await db.plays.count();
  await db.plays.bulkPut(plays);
  return (await db.plays.count()) - before;
}
