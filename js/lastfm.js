import { db, getMeta, setMeta, lastOf } from './db.js';
import { makePlay, parseLastfmTrack, outsideExport } from './parse.js';

const API = 'https://ws.audioscrobbler.com/2.0/';
const MIN_INTERVAL = 500; // Last.fm API terms: on average at most 2 requests per second
const DEFAULT_MS = 210e3; // 3:30

export class LastfmError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastRequest = 0;

async function call(params) {
  for (let attempt = 1; ; attempt++) {
    const wait = lastRequest + MIN_INTERVAL - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const res = await fetch(API + '?' + new URLSearchParams({ ...params, format: 'json' }));
    const data = await res.json().catch(() => ({ error: -1, message: `HTTP ${res.status}` }));
    if (data.error === 29 && attempt < 5) {
      await sleep(5000 * attempt);
      continue;
    }
    if (data.error) throw new LastfmError(data.error, data.message);
    return data;
  }
}

// Fetches all new scrobbles since the last stored one. onProgress(text) reports the status.
export async function sync(onProgress = () => {}) {
  const user = await getMeta('lastfm_user');
  const api_key = await getMeta('lastfm_key');
  if (!user || !api_key) return 0;
  const exportFrom = (await getMeta('export_from')) ?? Infinity;
  const exportTo = (await getMeta('export_to')) ?? -Infinity;
  const latest = Math.max((await lastOf('lastfm')) ?? 0, Number.isFinite(exportTo) ? exportTo : 0);
  const from = Math.floor(latest / 1000) + 1;
  const to = Math.floor(Date.now() / 1000);

  const tracks = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    onProgress(`Lade neue Songs von Last.fm (Seite ${page} von ${pages}) …`);
    const { recenttracks } = await call({ method: 'user.getrecenttracks', user, api_key, limit: 200, from, to, page });
    pages = Number(recenttracks['@attr']?.totalPages) || 0;
    const list = [].concat(recenttracks.track ?? []);
    for (const t of list) {
      const p = parseLastfmTrack(t);
      if (p && outsideExport(p, exportFrom, exportTo)) tracks.push(p);
    }
  }
  if (!tracks.length) {
    await setMeta('last_sync', Date.now());
    return 0;
  }

  // Duration estimate: 1. longest ms_played in the export, 2. track.getInfo (cached), 3. 3:30.
  const byKey = new Map(tracks.map((t) => [t.track_key, t]));
  const keys = [...byKey.keys()];
  const cached = await db.durations.bulkGet(keys);
  const durations = new Map();
  const missing = [];
  keys.forEach((k, i) => (cached[i] ? durations.set(k, cached[i].ms) : missing.push(k)));
  for (const [i, k] of missing.entries()) {
    onProgress(`Hole Songlängen (${i + 1} von ${missing.length}) …`);
    const t = byKey.get(k);
    let ms = 0;
    try {
      const data = await call({ method: 'track.getInfo', artist: t.artist_name, track: t.track_name, api_key });
      ms = Number(data.track?.duration) || 0;
    } catch (e) {
      if (e.code !== 6) throw e; // 6 = track not found
    }
    await db.durations.put({ ms, source: 'getinfo' }, k);
    durations.set(k, ms);
  }

  const plays = tracks.map((t) =>
    makePlay({ ...t, ms_played: durations.get(t.track_key) || DEFAULT_MS, source: 'lastfm', is_estimated: true })
  );
  await db.plays.bulkPut(plays);
  await setMeta('last_sync', Date.now());
  return plays.length;
}
