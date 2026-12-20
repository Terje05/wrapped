import { db } from './db.js';
import { makePlay, KEY_VERSION } from './parse.js';

// Compact backup: plays as arrays; derived fields (uid, keys) are rebuilt on restore.
export async function saveBackup() {
  const [plays, metaKeys, metaValues, durKeys, durValues] = await Promise.all([
    db.plays.orderBy('played_at').toArray(),
    db.meta.toCollection().primaryKeys(),
    db.meta.toArray(),
    db.durations.toCollection().primaryKeys(),
    db.durations.toArray(),
  ]);
  const backup = {
    app: 'wrapped',
    version: 1,
    created: Date.now(),
    meta: Object.fromEntries(metaKeys.map((k, i) => [k, metaValues[i]])),
    durations: durKeys.map((k, i) => [k, durValues[i].ms, durValues[i].source]),
    plays: plays.map((p) => [p.played_at, p.track_name, p.artist_name, p.album_name, p.ms_played, p.source, p.is_estimated ? 1 : 0]),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `wrapped-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60e3);
  return plays.length;
}

// Replaces all data with the backup. Returns the number of plays, or null if cancelled.
export async function loadBackup(file) {
  const backup = JSON.parse(await file.text());
  if (backup.app !== 'wrapped' || backup.version !== 1) throw new Error('Das ist keine Backup-Datei dieser App.');
  if (!confirm('Alle aktuellen Daten werden durch das Backup ersetzt. Fortfahren?')) return null;
  const plays = backup.plays.map(([played_at, track_name, artist_name, album_name, ms_played, source, is_estimated]) =>
    makePlay({ played_at, track_name, artist_name, album_name, ms_played, source, is_estimated: !!is_estimated })
  );
  await db.transaction('rw', db.plays, db.meta, db.durations, async () => {
    await Promise.all([db.plays.clear(), db.meta.clear(), db.durations.clear()]);
    await db.plays.bulkPut(plays);
    await db.meta.bulkPut(Object.values(backup.meta), Object.keys(backup.meta));
    await db.durations.bulkPut(
      backup.durations.map(([, ms, source]) => ({ ms, source })),
      backup.durations.map(([key]) => key)
    );
    await db.meta.put(KEY_VERSION, 'key_version'); // plays were just rebuilt with the current keys
  });
  navigator.storage?.persist?.();
  return plays.length;
}

export async function deleteAll() {
  if (!confirm('Wirklich alle Daten löschen? Das lässt sich nicht rückgängig machen.')) return false;
  await db.delete();
  return true;
}
