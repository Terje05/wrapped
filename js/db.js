import Dexie from '../lib/dexie.mjs';
import { makePlay, KEY_VERSION } from './parse.js';

export const db = new Dexie('wrapped');
db.version(1).stores({
  plays: 'uid, played_at, [source+played_at]',
  meta: '',
  durations: '',
});
export const getMeta = (key) => db.meta.get(key);
export const setMeta = (key, value) => db.meta.put(value, key);

const bySource = (source, from = Dexie.minKey, to = Dexie.maxKey) =>
  db.plays.where('[source+played_at]').between([source, from], [source, to], true, true);

export const firstOf = async (source) => (await bySource(source).first())?.played_at;
export const lastOf = async (source) => (await bySource(source).last())?.played_at;
export const deleteRange = (source, from, to) => bySource(source, from, to).delete();
export const countOf = (source) => bySource(source).count();

// Song keys changed (KEY_VERSION in parse.js, e.g. "FDO - Bonus" = "FDO"). The key is part of the uid,
// so all plays are rebuilt once, and the duration cache is rebuilt from the export.
export async function migrateKeys() {
  if (((await getMeta('key_version')) ?? 1) >= KEY_VERSION) return;
  await db.transaction('rw', db.plays, db.durations, db.meta, async () => {
    const plays = (await db.plays.toArray()).map((p) => makePlay(p));
    const longest = new Map();
    for (const p of plays) {
      if (p.source !== 'listenbrainz' && p.ms_played > (longest.get(p.track_key) ?? 0)) longest.set(p.track_key, p.ms_played);
    }
    await db.plays.clear();
    await db.plays.bulkPut(plays);
    await db.durations.clear();
    await db.durations.bulkPut([...longest.values()].map((ms) => ({ ms, source: 'export' })), [...longest.keys()]);
    await setMeta('key_version', KEY_VERSION);
  });
}
