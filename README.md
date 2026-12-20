# Wrapped

Dein eigenes „Spotify Wrapped“ fürs Handy – das ganze Jahr über, nicht nur im Dezember.

Die App merkt sich, was du auf Spotify hörst, und zeigt dir Hörzeit, Lieblingskünstler, Lieblingssongs und am Jahresende dein persönliches Wrapped zum Durchwischen. Alles bleibt auf deinem Handy. Es kostet nichts.

**Link zur App:** https://terje05.github.io/wrapped/

So funktioniert es: Last.fm schreibt im Hintergrund mit, welche Songs du auf Spotify hörst – auch wenn dein Handy aus ist. Die App holt sich diese Liste beim Öffnen. Deine ältere Hör-Geschichte bekommst du einmalig direkt von Spotify.

---

## Einrichtung (einmalig, ca. 15 Minuten)

### 1. Last.fm-Konto anlegen und mit Spotify verbinden

1. Gehe auf [last.fm/join](https://www.last.fm/join) und lege ein kostenloses Konto an.
2. Öffne [last.fm/settings/applications](https://www.last.fm/settings/applications).
3. Tippe bei **„Spotify Scrobbling“** auf **„Verbinden“** und melde dich mit deinem Spotify-Konto an.

Ab jetzt schreibt Last.fm jeden Song mit, den du auf Spotify hörst.

### 2. Einen „API-Key“ bei Last.fm holen

Das ist eine Art Passwort, mit dem die App deine Songliste bei Last.fm abrufen darf.

1. Öffne [last.fm/api/account/create](https://www.last.fm/api/account/create) (du musst bei Last.fm angemeldet sein).
2. Bei **„Application name“** trägst du `Wrapped` ein. Die anderen Felder kannst du leer lassen.
3. Tippe auf **„Submit“**.
4. Du siehst jetzt einen **„API key“** – eine lange Reihe aus Buchstaben und Zahlen. Kopiere ihn oder lass die Seite offen, du brauchst ihn gleich.

### 3. Deine alte Hör-Geschichte bei Spotify anfordern

1. Öffne [spotify.com/account/privacy](https://www.spotify.com/account/privacy/) und melde dich an.
2. Scrolle nach unten zu **„Daten herunterladen“**.
3. Setze den Haken bei **„Extended streaming history“** (erweiterter Streamingverlauf) und tippe auf **„Daten anfordern“**.
4. Bestätige die E-Mail, die Spotify dir schickt.

Spotify braucht dafür **bis zu 30 Tage**. Du bekommst eine E-Mail, wenn deine Daten fertig sind. Bis dahin kannst du die App schon benutzen – Schritt 4 geht auch ohne.

### 4. Die App öffnen und einrichten

1. Öffne den **Link zur App** (oben) im Browser deines Handys:
   - **iPhone:** in **Safari**
   - **Android:** in **Chrome**
2. Leg die App auf deinen Homescreen:
   - **iPhone:** unten auf das Teilen-Symbol (Quadrat mit Pfeil nach oben) → **„Zum Home-Bildschirm“** → **„Hinzufügen“**.
   - **Android:** oben rechts auf **⋮** → **„App installieren“** oder **„Zum Startbildschirm hinzufügen“**.
3. Öffne die App ab jetzt immer über das neue Symbol auf deinem Homescreen.
4. Trag deinen **Last.fm-Benutzernamen** und den **API-Key** aus Schritt 2 ein und tippe auf **„Speichern“**.
5. Wenn deine Spotify-Daten schon da sind: Tippe auf **„Dateien auswählen“** (siehe unten). Sonst tippe auf **„Später importieren“**.

#### Spotify-Daten in die App laden

1. Lade die ZIP-Datei aus der Spotify-E-Mail auf dein Handy herunter.
2. Entpacke sie:
   - **iPhone:** In der App **„Dateien“** die ZIP-Datei antippen – daneben erscheint ein Ordner.
   - **Android:** In der App **„Dateien“** (oder „Eigene Dateien“) die ZIP-Datei antippen → **„Entpacken“**.
3. In der Wrapped-App: Zahnrad oben rechts → **„Dateien auswählen“**.
4. Wähle im Ordner alle Dateien aus, die mit **`Streaming_History_Audio_`** anfangen (mehrere auf einmal antippen).

Fertig! Podcasts und Hörbücher werden automatisch übersprungen. Wenn du aus Versehen eine Datei doppelt auswählst, ist das kein Problem.

### 5. Alle 6 Monate: Spotify bei Last.fm neu verbinden

Spotify trennt die Verbindung zu Last.fm ungefähr alle 6 Monate. Dann kommen keine neuen Songs mehr an.

Die App merkt das: Wenn seit über 3 Tagen nichts Neues kam, siehst du oben den Hinweis **„Last.fm-Verbindung zu Spotify prüfen“**. Dann:

1. Öffne [last.fm/settings/applications](https://www.last.fm/settings/applications).
2. Trenne **„Spotify Scrobbling“** und verbinde es neu.

Die Songs, die in der Zwischenzeit gefehlt haben, holt Last.fm leider nicht nach.

---

## Gut zu wissen

- **Deine Daten bleiben auf deinem Handy.** Sie werden nirgendwo hochgeladen. Wenn du Safari bzw. Chrome „Website-Daten löschen“ lässt oder das Handy wechselst, sind sie weg.
- **Mach ab und zu ein Backup:** Zahnrad → **„Backup speichern“**. Die Datei kannst du auf einem neuen Handy mit **„Backup einlesen“** wieder laden.
- **Dein Wrapped:** Auf der Startseite unter „Dein Wrapped“ das Jahr antippen. Rechts tippen = weiter, links tippen = zurück, oder wischen. Die letzte Karte ist für einen Screenshot gedacht.
- **Songs von Last.fm** haben keine genaue Hördauer. Die App schätzt sie anhand der Songlänge.
- Die App funktioniert auch ohne Internet – dann siehst du einfach den letzten Stand.
- Last.fm erlaubt die Nutzung seiner Schnittstelle laut seinen Bedingungen offiziell nur mit einem bezahlten Pro-Konto. Technisch funktioniert die App auch mit einem kostenlosen Konto.

---

## Für Entwickler

Statische Web-App ohne Build-Schritt (HTML, CSS, JavaScript-Module), Daten in IndexedDB. Bibliotheken liegen in `lib/` (Dexie.js, Chart.js).

- Lokal starten: einen beliebigen statischen Webserver im Projektordner starten, z. B. `python -m http.server 8080`, und `http://localhost:8080` öffnen.
- Tests: `node --test`
- Veröffentlichung: GitHub Pages (Branch `main`, Ordner `/`).
