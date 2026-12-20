# Wrapped

Dein eigenes „Spotify Wrapped“ fürs Handy – das ganze Jahr über, nicht nur im Dezember.

Die App merkt sich, was du auf Spotify hörst, und zeigt dir Hörzeit, Lieblingskünstler, Lieblingssongs und am Jahresende dein persönliches Wrapped zum Durchwischen. Alles bleibt auf deinem Handy. Es kostet nichts.

**Link zur App:** https://terje05.github.io/wrapped/

So funktioniert es: Der kostenlose Dienst ListenBrainz schreibt im Hintergrund mit, welche Songs du auf Spotify hörst – auch wenn dein Handy aus ist. Die App holt sich diese Liste beim Öffnen. Deine ältere Hör-Geschichte bekommst du einmalig direkt von Spotify.

---

## Einrichtung (einmalig, ca. 10 Minuten)

### 1. ListenBrainz-Konto anlegen und mit Spotify verbinden

1. Öffne [listenbrainz.org](https://listenbrainz.org) und tippe auf **„Sign in“**.
2. ListenBrainz nutzt ein Konto von **MusicBrainz** (gehört zum selben gemeinnützigen Projekt). Wenn du noch keins hast, tippe auf **„Create account“** bzw. **„Account erstellen“** und leg eins an. Merk dir deinen **Benutzernamen**.
3. Melde dich danach bei ListenBrainz an und bestätige, dass ListenBrainz dein MusicBrainz-Konto nutzen darf.
4. Öffne [listenbrainz.org/settings/music-services/details](https://listenbrainz.org/settings/music-services/details/).
5. Wähle bei **Spotify** die Option, die das Mithören erlaubt (z. B. **„Record listening“**), und melde dich mit deinem Spotify-Konto an.

Ab jetzt schreibt ListenBrainz die Songs mit, die du auf Spotify hörst. Zur Kontrolle: Hör ein paar Songs und schau nach einer Weile auf deinem ListenBrainz-Profil nach, ob sie dort auftauchen.

### 2. Deine alte Hör-Geschichte bei Spotify anfordern

1. Öffne [spotify.com/account/privacy](https://www.spotify.com/account/privacy/) und melde dich an.
2. Scrolle nach unten zu **„Daten herunterladen“**.
3. Setze den Haken bei **„Extended streaming history“** (erweiterter Streamingverlauf) und tippe auf **„Daten anfordern“**.
4. Bestätige die E-Mail, die Spotify dir schickt.

Spotify braucht dafür **bis zu 30 Tage**. Du bekommst eine E-Mail, wenn deine Daten fertig sind. Bis dahin kannst du die App schon benutzen.

### 3. Die App öffnen und einrichten

1. Öffne den **Link zur App** (oben) im Browser deines Handys:
   - **iPhone:** in **Safari**
   - **Android:** in **Chrome**
2. Leg die App auf deinen Homescreen:
   - **iPhone:** unten auf das Teilen-Symbol (Quadrat mit Pfeil nach oben) → **„Zum Home-Bildschirm“** → **„Hinzufügen“**.
   - **Android:** oben rechts auf **⋮** → **„App installieren“** oder **„Zum Startbildschirm hinzufügen“**.
3. Öffne die App ab jetzt immer über das neue Symbol auf deinem Homescreen.
4. Trag deinen **ListenBrainz-Benutzernamen** ein und tippe auf **„Speichern“**.
Fertig. Deine alte Hör-Geschichte kommt in Schritt 4 dazu, sobald Spotify sie geschickt hat.

### 4. Alte Hör-Geschichte hochladen (einmalig, am PC)

Statt Dateien aufs Handy zu schieben, lädst du deinen Spotify-Verlauf einmal am PC zu ListenBrainz hoch. Danach holt die App ihn auf jedem Gerät von selbst – am Handy musst du nichts auswählen.

**Wichtig:** Dein Verlauf ist danach auf ListenBrainz öffentlich sichtbar, genau wie deine neuen Songs.

1. Lade die ZIP-Datei aus der Spotify-E-Mail am PC herunter und entpacke sie (Rechtsklick → **„Alle extrahieren“**).
2. Installiere **Node.js** von [nodejs.org](https://nodejs.org) (Version „LTS“, einfach durchklicken).
3. Lade den Code der App herunter: [github.com/Terje05/wrapped](https://github.com/Terje05/wrapped) → **„Code“** → **„Download ZIP“**, und entpacke ihn.
4. Hol deinen Token: [listenbrainz.org/settings](https://listenbrainz.org/settings/) → bei **„User token“** kopieren. Gib ihn niemandem.
5. Öffne den entpackten Code-Ordner, klick mit Rechtsklick auf eine freie Stelle → **„Im Terminal öffnen“**, und gib ein (Token und Pfad zum Spotify-Ordner einsetzen):

   ```powershell
   $env:LB_TOKEN = "dein-token"
   node tools/upload-to-listenbrainz.mjs "C:\Users\DeinName\Downloads\my_spotify_data"
   ```

6. Das Skript zeigt, wie viele Songs aus welchem Zeitraum es gefunden hat, und fragt nach. Mit **`j`** bestätigen.
7. Nach ein paar Minuten die App öffnen – sie lädt alles automatisch.

Mehrmals starten schadet nicht: Doppelte Songs speichert ListenBrainz nicht. Kommt später ein Export mit **älteren** Jahren dazu, lade nur die Zeit vor dem schon Hochgeladenen hoch, z. B. mit `--bis 2025-12-03` am Ende der Zeile.

Ohne PC geht es auch: In der App Zahnrad → **„Dateien auswählen“** und die Dateien `Streaming_History_Audio_…` aus dem entpackten Export auswählen. Dann sind die Daten aber nur auf diesem einen Gerät.

### 5. Wenn nichts Neues mehr ankommt: Spotify neu verbinden

Spotify trennt verbundene Dienste ab und zu (ungefähr alle 6 Monate). Dann kommen keine neuen Songs mehr an.

Die App merkt das: Wenn seit über 3 Tagen nichts Neues kam, siehst du oben den Hinweis **„ListenBrainz-Verbindung zu Spotify prüfen“**. Dann:

1. Öffne [listenbrainz.org/settings/music-services/details](https://listenbrainz.org/settings/music-services/details/).
2. Trenne Spotify und verbinde es neu.

Songs, die in der Zwischenzeit gefehlt haben, werden leider nicht nachgeholt.

---

## Gut zu wissen

- **Deine Daten bleiben auf deinem Handy.** Die App selbst lädt nichts hoch (nur das Skript aus Schritt 4, und nur wenn du es startest). Wenn du Safari bzw. Chrome „Website-Daten löschen“ lässt oder das Handy wechselst, sind sie weg.
- **Mach ab und zu ein Backup:** Zahnrad → **„Backup speichern“**. Die Datei kannst du auf einem neuen Handy mit **„Backup einlesen“** wieder laden.
- **Dein Wrapped:** Auf der Startseite unter „Dein Wrapped“ das Jahr antippen. Rechts tippen = weiter, links tippen = zurück, oder wischen. Die letzte Karte ist für einen Screenshot gedacht.
- **Neue Songs von ListenBrainz** haben keine genaue Hördauer. Die App rechnet mit der Songlänge. Beim hochgeladenen Verlauf stimmt die Hördauer.
- **Deine Hör-Liste bei ListenBrainz ist öffentlich** – jeder, der deinen Benutzernamen kennt, kann sie dort ansehen. Deshalb braucht die App auch kein Passwort.
- Die App funktioniert auch ohne Internet – dann siehst du einfach den letzten Stand.

---

## Für Entwickler

Statische Web-App ohne Build-Schritt (HTML, CSS, JavaScript-Module), Daten in IndexedDB. Bibliotheken liegen in `lib/` (Dexie.js, Chart.js). Laufende Daten kommen über die öffentliche [ListenBrainz-API](https://listenbrainz.readthedocs.io/) (`GET /1/user/<name>/listens`, ohne Token).

- Lokal starten: einen beliebigen statischen Webserver im Projektordner starten, z. B. `python -m http.server 8080`, und `http://localhost:8080` öffnen.
- Tests: `node --test`
- `tools/upload-to-listenbrainz.mjs`: lädt einen Spotify-Export als `import`-Listens zu ListenBrainz hoch (Token über `LB_TOKEN`, `--test` ohne Upload). Die App lädt alles neu, wenn ListenBrainz mehr Listens meldet, als sie kennt (`listen-count`).
- Veröffentlichung: GitHub Pages (Branch `main`, Ordner `/`).
- Bei jeder Veröffentlichung `CACHE` in `sw.js` ändern, sonst bekommen installierte Apps die neue Version nicht.
- Wenn sich die Bildung von `trackKey` ändert, `KEY_VERSION` in `js/parse.js` erhöhen: gespeicherte Plays werden dann beim nächsten Start einmal neu aufgebaut.
