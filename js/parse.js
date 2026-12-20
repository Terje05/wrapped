// Pure functions, no browser APIs: also used by the Node tests.

export const norm = (s) => s.trim().toLowerCase();

// Version suffixes of the same recording, e.g. "FDO - Bonus", "Song (Remastered 2011)", "Song - Deluxe Edition".
// Remixes, live and sped-up versions stay separate songs.
const VERSION_SUFFIX =
  /\s*(?:\s-\s|\(|\[)\s*(?:bonus(?: track)?|(?:\d{4} )?remaster(?:ed)?(?: \d{4})?(?: version)?|deluxe(?: edition| version)?|album version)\s*[)\]]?\s*$/i;

export function cleanTitle(title) {
  let t = title.trim();
  while (VERSION_SUFFIX.test(t)) t = t.replace(VERSION_SUFFIX, '');
  return t || title.trim();
}

export const trackKey = (artist, track) => norm(artist) + '\u001f' + norm(cleanTitle(track));
// Increase when trackKey changes: stored plays are then rebuilt once (db.js, migrateKeys).
export const KEY_VERSION = 2;

// source: 'export' (extended export), 'export_simple' (simple export) or 'listenbrainz'
export function makePlay({ played_at, track_name, artist_name, album_name = '', ms_played, source, is_estimated = false }) {
  const artist_key = norm(artist_name);
  const track_key = trackKey(artist_name, track_name);
  const uid = source === 'listenbrainz' ? `lb|${played_at}|${track_key}` : `${played_at}|${track_key}|${ms_played}`;
  return { uid, played_at, track_name, artist_name, album_name, ms_played, source, is_estimated, artist_key, track_key };
}

// Accepts the rows of one Spotify export file (extended or simple format).
// Returns music plays only; podcasts, audiobooks and videos are skipped.
export function parseExport(rows) {
  const plays = [];
  for (const r of rows) {
    let p;
    if ('ts' in r) {
      if (!r.master_metadata_track_name || !r.master_metadata_album_artist_name) continue;
      p = {
        played_at: Date.parse(r.ts),
        track_name: r.master_metadata_track_name,
        artist_name: r.master_metadata_album_artist_name,
        album_name: r.master_metadata_album_album_name || '',
        ms_played: r.ms_played,
        source: 'export',
      };
    } else if ('trackName' in r && 'artistName' in r && 'endTime' in r) {
      p = {
        played_at: Date.parse(r.endTime.replace(' ', 'T') + ':00Z'),
        track_name: r.trackName,
        artist_name: r.artistName,
        ms_played: r.msPlayed,
        source: 'export_simple',
      };
    } else continue;
    if (!Number.isFinite(p.played_at) || !Number.isFinite(p.ms_played)) continue;
    if (p.artist_name === 'Unknown Artist' && p.track_name === 'Unknown Track') continue; // Spotify placeholder
    plays.push(makePlay(p));
  }
  return plays;
}

const MINUTE = 60e3;

// Decides how an import changes the stored data. `stored` holds the ranges already in the
// database (±Infinity if empty): ext* = extended export, export* = any export.
// - The extended export replaces the simple export (minute precision) in its range.
// - ListenBrainz plays between exportFrom and exportTo must be deleted.
export function planImport(plays, { extFrom, extTo, exportFrom, exportTo }) {
  for (const p of plays) {
    if (p.source !== 'export') continue;
    if (p.played_at < extFrom) extFrom = p.played_at;
    if (p.played_at > extTo) extTo = p.played_at;
  }
  let deleteSimple = null;
  if (extFrom <= extTo) {
    const [a, b] = (deleteSimple = [extFrom - MINUTE, extTo + MINUTE]);
    plays = plays.filter((p) => p.source === 'export' || p.played_at < a || p.played_at > b);
  }
  for (const p of plays) {
    if (p.played_at < exportFrom) exportFrom = p.played_at;
    if (p.played_at > exportTo) exportTo = p.played_at;
  }
  return { plays, deleteSimple, exportFrom, exportTo };
}

// The export takes precedence: ListenBrainz plays inside its range are dropped.
export const outsideExport = (t, exportFrom, exportTo) => t.played_at < exportFrom || t.played_at > exportTo;

// One listen from the ListenBrainz API (GET /1/user/<name>/listens).
export function parseListen(l) {
  const m = l.track_metadata ?? {};
  if (!m.artist_name || !m.track_name || !l.listened_at) return null;
  const info = m.additional_info ?? {};
  return {
    played_at: l.listened_at * 1000,
    track_name: m.track_name,
    artist_name: m.artist_name,
    album_name: m.release_name || '',
    track_key: trackKey(m.artist_name, m.track_name),
    duration_ms: Number(info.duration_ms) || Number(info.duration) * 1000 || 0,
  };
}
