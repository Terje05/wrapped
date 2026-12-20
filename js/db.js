import Dexie from '../lib/dexie.mjs';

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
