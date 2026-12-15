# FluencyLoop v3 – Modulare Englisch-Lern-App (A1–C2, mit 3 Open-Source-Wortschatz-Pfaden)

## Neu in v3
- **Neues Modul `catalog.js` – Wortschatz-Pfad-Assistent (`🧭 Wortschatz-Pfad`)**:
  1. **CEFR-J + Octanove (~9.500 Wörter, A1–C2)** – inkl. optionaler EN–DE-Wörterbuch-Brücke (FreeDict `.tei`, Wiktionary/Kaikki `.jsonl`, dict.cc `.tsv/.txt`, `en;de`-CSV)
  2. **Kelly Wordlist (~9.000 Wörter, A1–C2)** – sortiert nach Häufigkeit (WPM), unterstützt zweisprachige und englische Kelly-CSVs (+ Wörterbuch-Brücke)
  3. **NGSL + NAWL + BSL (~5.000+ Wörter)** – wissenschaftliches Frequenz-zu-CEFR-Mapping (häufigste Wörter = A1 bis seltene/fachspezifische = C2, Frequenzbänder anpassbar)
- **Sauberer Pfad-Wechsel ohne manuelles Löschen:** Vor jedem Wechsel legt FluencyLoop automatisch einen Backup-Slot an, übernimmt auf Wunsch den Lernfortschritt übereinstimmender Wörter und setzt die CEFR-Zielgrößen automatisch auf die realen Wortzahlen des gewählten Katalogs.
- **Nachrägliche Wörterbuch-Anreicherung:** Fehlende deutsche Übersetzungen können jederzeit per EN–DE-Wörterbuch nachgeladen werden, ohne Fortschritt zu verlieren.

## Update auf GitHub Pages einspielen
In GitHub auf **Add file → Upload files** gehen, alle **17 Dateien** aus `fluencyloop-v3-ohne-unterordner.zip` auswählen und mit **Commit changes** speichern. Nach ~60 Sekunden ist v3 aktiv (mit `?v=3` Cache-Busting).
