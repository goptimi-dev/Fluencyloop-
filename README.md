# FluencyLoop v2 – Modulare Englisch-Lern-App (DE → EN, A1–C2, ohne Unterordner)

## Neu in v2
- **600 kuratierte Basis-Vokabeln & Idioms** (100 pro Niveau A1–C2) in `vocab.json`
- **Großspeicher (IndexedDB + kompaktes LocalStorage)** in `storage.js`: speichert problemlos **1.500 bis 15.000+ Wörter** über 3+ Speicher-Slots ohne 5-MB-Limit (mit 500-ms-Timeout, damit die App nie einfriert)
- **Vorwahlen bis 1.500 & Alle offenen:** `10 / 25 / 50 / 100 / 250 / 500 / 1500 / Alle offenen` + freies Feld bis `50.000`
- **Groß-Import (CSV/TSV/TXT/JSON)** für 1.500–15.000+ Wörter inkl. Standard-Niveau & Option „Sofort ins aktive Training laden“
- **Seitenumbruch („＋ 100 weitere anzeigen / Alle anzeigen“)** für große Wortlisten
- **Optionaler KI-Pool-Nachschub (`✨ +50 KI`)** je Stufe bei hinterlegtem Gemini- oder OpenAI-API-Key
- **Privatsphäre:** `noindex, nofollow` in `index.html` + Cache-Busting (`?v=2`)

## Update auf GitHub Pages einspielen
Öffne dein Repository auf GitHub, tippe auf **Add file → Upload files**, wähle alle Dateien aus dem entpackten ZIP aus (GitHub überschreibt die älteren Dateien automatisch) und speichere mit **Commit changes**. Nach ca. 60 Sekunden ist v2 live.
