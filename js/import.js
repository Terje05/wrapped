import { db, getMeta, setMeta, firstOf, lastOf, deleteRange } from './db.js';
import { parseExport, planImport } from './parse.js';

export async function importFiles(files) {
  const plays = [];
  for (const file of files) {
    let json;
    try {
      json = JSON.parse(await file.text());
    } catch {
      continue;
    }
    if (Array.isArray(json)) for (const p of parseExport(json)) plays.push(p);
  }
  const read = plays.length;
  if (!read) return { read, total: await db.plays.count() };

  await db.transaction('rw', db.plays, db.meta, db.durations, async () => {
    const plan = planImport(plays, {
      extFrom: (await firstOf('export')) ?? Infinity,
      extTo: (await lastOf('export')) ?? -Infinity,
      exportFrom: (await getMeta('export_from')) ?? Infinity,
      exportTo: (await getMeta('export_to')) ?? -Infinity,
    });
    if (plan.deleteSimple) await deleteRange('export_simple', ...plan.deleteSimple);
    await db.plays.bulkPut(plan.plays);
    await setMeta('export_from', plan.exportFrom);
    await setMeta('export_to', plan.exportTo);
    await deleteRange('listenbrainz', plan.exportFrom, plan.exportTo);

    // Duration estimate for ListenBrainz: longest ms_played of the same song in the export.
    const longest = new Map();
    for (const p of plays) if (p.ms_played > (longest.get(p.track_key) ?? 0)) longest.set(p.track_key, p.ms_played);
    const keys = [...longest.keys()];
    const cached = await db.durations.bulkGet(keys);
    const updates = [], updateKeys = [];
    keys.forEach((k, i) => {
      const c = cached[i];
      if (!c || c.source !== 'export' || c.ms < longest.get(k)) {
        updates.push({ ms: longest.get(k), source: 'export' });
        updateKeys.push(k);
      }
    });
    await db.durations.bulkPut(updates, updateKeys);
  });
  navigator.storage?.persist?.();
  return { read, total: await db.plays.count() };
}
