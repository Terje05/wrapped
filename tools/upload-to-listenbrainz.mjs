// Uploads a Spotify export once to your ListenBrainz account, so the app loads it on every device
// by itself. Runs on the PC with Node.js; the token is read from the environment, never stored.
//
// PowerShell:
//   $env:LB_TOKEN = "<Token von https://listenbrainz.org/settings/>"
//   node tools/upload-to-listenbrainz.mjs "C:\Pfad\zum\entpackten\Spotify-Export"
//
// Accepts the unpacked export folder (all streaming history files in it and its subfolders)
// or single JSON files.
//
// Options:
//   --bis JJJJ-MM-TT  only plays before this day (e.g. older years from an extended export,
//                     when the newer ones are already on ListenBrainz)
//   --test            only shows what would be uploaded, without a token and without uploading
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { parseExport } from '../js/parse.js';
import { counts } from '../js/stats.js';

const API = 'https://api.listenbrainz.org/1/';
const BATCH = 500;

const args = process.argv.slice(2);
const test = args.includes('--test');
const untilArg = args.includes('--bis') ? args[args.indexOf('--bis') + 1] : null;
const HISTORY = /^(Streaming_History_Audio_|StreamingHistory_music_|StreamingHistory\d|endsong_).*\.json$/i;
const files = args
  .filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--bis')
  .flatMap((a) => {
    const stat = fs.statSync(a, { throwIfNoEntry: false });
    if (!stat) fail(`Nicht gefunden: ${a}`);
    return stat.isDirectory()
      ? fs.readdirSync(a, { recursive: true }).filter((f) => HISTORY.test(path.basename(f))).map((f) => path.join(a, f))
      : [a];
  });
if (!files.length) fail('Keine Spotify-Dateien gefunden. Bitte den entpackten Export-Ordner angeben, z. B.:\nnode tools/upload-to-listenbrainz.mjs "C:\\Users\\Name\\Downloads\\my_spotify_data"');
console.log('Dateien: ' + files.map((f) => path.basename(f)).join(', '));
const until = untilArg ? Date.parse(untilArg + 'T00:00:00Z') : Infinity;
if (Number.isNaN(until)) fail('--bis bitte als JJJJ-MM-TT angeben.');

// Counted plays only (30-second rule, as in the app), each play once.
const plays = new Map();
for (const f of files) for (const p of parseExport(JSON.parse(fs.readFileSync(f, 'utf8')))) if (counts(p) && p.played_at < until) plays.set(p.uid, p);

// ListenBrainz keeps one listen per track and second. The simple export only has minutes:
// the same track twice in one minute is moved on by a second, so no play gets lost.
const taken = new Set();
const listens = [...plays.values()]
  .sort((a, b) => a.played_at - b.played_at)
  .map((p) => {
    let ts = Math.floor(p.played_at / 1000);
    while (taken.has(ts + '|' + p.track_key)) ts++;
    taken.add(ts + '|' + p.track_key);
    return {
      listened_at: ts,
      track_metadata: {
        artist_name: p.artist_name,
        track_name: p.track_name,
        ...(p.album_name ? { release_name: p.album_name } : {}),
        // duration_ms = time actually listened, which the app uses as listening time
        additional_info: { duration_ms: p.ms_played, music_service: 'spotify.com', submission_client: 'Wrapped-Import' },
      },
    };
  });
if (!listens.length) fail('In den Dateien wurden keine Songs gefunden.');

const day = (ts) => new Date(ts * 1000).toLocaleDateString('de-DE');
console.log(`${listens.length.toLocaleString('de-DE')} Songs vom ${day(listens[0].listened_at)} bis ${day(listens.at(-1).listened_at)}.`);
if (test) {
  console.log('Test: es wurde nichts hochgeladen. Beispiel:', JSON.stringify(listens[0]));
  process.exit(0);
}

const token = process.env.LB_TOKEN;
if (!token) fail('Kein Token: zuerst $env:LB_TOKEN = "<dein Token>" ausführen (Token unter https://listenbrainz.org/settings/).');
// Without a client name, ListenBrainz answers with a browser check instead of data.
const headers = {
  Authorization: 'Token ' + token.trim().replace(/^"|"$/g, ''),
  'Content-Type': 'application/json',
  'User-Agent': 'Wrapped-Import/1.0 ( https://github.com/Terje05/wrapped )',
};

const check = await request('validate-token');
if (!check.valid) fail('Der Token ist ungültig.');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(`Zum ListenBrainz-Konto "${check.user_name}" hochladen? Sie sind dort öffentlich sichtbar. (j/n) `);
rl.close();
if (answer.trim().toLowerCase() !== 'j') fail('Abgebrochen, nichts hochgeladen.');

for (let i = 0; i < listens.length; i += BATCH) {
  const body = JSON.stringify({ listen_type: 'import', payload: listens.slice(i, i + BATCH) });
  await request('submit-listens', body, `Bereits hochgeladen: ${i} Songs. Erneut starten ist ohne Doppelte möglich.`);
  process.stdout.write(`\rHochgeladen: ${Math.min(i + BATCH, listens.length).toLocaleString('de-DE')} von ${listens.length.toLocaleString('de-DE')}`);
}
console.log('\nFertig. ListenBrainz braucht evtl. einige Minuten, bis alles erscheint; danach die App öffnen.');

// One API call with retries. ListenBrainz sometimes answers with a browser check page (HTML)
// instead of JSON, and with 429 when there are too many requests: both are waited out.
async function request(endpoint, body, hint = '') {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(API + endpoint, body ? { method: 'POST', headers, body } : { headers }).catch(() => null);
    const json = res?.headers.get('content-type')?.includes('application/json') ? await res.json().catch(() => null) : null;
    if (json && res.ok) return json;
    if (json && res.status !== 429 && res.status < 500) fail(`Fehler ${res.status}: ${json.error ?? ''}\n${hint}`);
    if (attempt === 10) fail(`ListenBrainz antwortet gerade nicht. Bitte später erneut versuchen.\n${hint}`);
    const wait = Number(res?.headers.get('X-RateLimit-Reset-In')) || attempt * 3;
    await new Promise((r) => setTimeout(r, (wait + 1) * 1000));
  }
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
