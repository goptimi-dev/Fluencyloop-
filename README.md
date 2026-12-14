# FluencyLoop – Modulare Englisch-Lern-App (DE → EN, A1–C2)

Sauber getrennte, direkt im Browser lauffähige Web-App ohne Build-Tool, ohne Node.js und ohne Installation.

## Dateistruktur
- `index.html` – App-Grundgerüst & globaler Fehlerfänger
- `style.css` – Modernes UI + Dark Mode + mobile Tab-Leiste
- `data/vocab.json` – 300 kuratierte CEFR/EVP-Vokabeln & Idioms (50 je Stufe A1–C2)
- `data/grammar.json` – 6 Cluster, 22 Grammatik-Themen, 66 Übungen
- `data/scenarios.json` – 6 Konversations-Szenarien + 15 strenge Einstufungstest-Fragen
- `js/utils.js` – Formatierung, Normalisierung, Wort-Diff, Satz-Ähnlichkeit
- `js/storage.js` – 3 feste Speicher-Slots + eigene Slots + Migration älterer Versionen
- `js/speech.js` – Web Speech API (Vorlesen 0.75x/1.0x/1.15x & Spracherkennung)
- `js/srs.js` – Strenges 5-Stufen-SRS, Vokabel-Archiv, Nachziehen ohne 20er-Limit
- `js/scoring.js` – Strenge 90-Tage-Einstufung (4 Säulen & 5 Aufstiegs-Bremsen)
- `js/session.js` – Lerneinheiten (5/10/15/30 Min.), ganze Sätze DE↔EN, Blind-Mix
- `js/dialog.js` – Konversations-Studio (Lokal + optionaler BYOK API-Key) + Bewertung
- `js/importer.js` – Einzel- & Datei-Import (CSV/TSV/TXT/JSON) für Training oder Pool
- `js/views.js` – Reine Render-Funktionen für alle Tabs & Modals
- `js/app.js` – Einstiegspunkt & zentrale Event-Steuerung

## In 5 Minuten kostenlos auf GitHub Pages starten (ohne Installation)
1. Kostenloses Konto auf **github.com** anlegen (oder einloggen).
2. Oben rechts **+ → New repository** klicken, Namen `fluencyloop` eingeben, auf **Public** lassen und **Create repository** klicken.
3. Auf **uploading an existing file** klicken und den Inhalt dieses entpackten Ordners (`index.html`, `style.css`, `README.md` sowie die Ordner `data/` und `js/`) per Drag & Drop hineinziehen → **Commit changes**.
4. Im Repository auf **Settings → Pages** gehen, unter **Branch** `main` (Ordner `/ (root)`) auswählen und **Save** klicken.
5. Nach ~60 Sekunden erscheint oben deine feste URL: `https://<dein-name>.github.io/fluencyloop/` – im Smartphone-Chrome öffnen und über das Menü **„Zum Startbildschirm hinzufügen“** wie eine echte App nutzen!

## Künftige Updates
Willst du später z. B. nur die Bewertung anpassen oder 1.000 weitere Vokabeln ergänzen, ersetzt du in GitHub nur noch die einzelne Datei (`js/scoring.js` oder `data/vocab.json`) – alle anderen Dateien bleiben unangetastet.
