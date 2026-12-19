# FluencyLoop v7 – Audio-Fix, Echte Zahlen, Extra-Grammatik, Legacy-Loader & Peppiges Arcade-Design

## Alle Fixes & Upgrades in v7
1. **Lautsprecher-Fix für Dialog & die gesamte App (`speech.js`):** Behebt das Chromium/Android-Stummbleiben nach `cancel()`, teilt lange Dialog-Antworten in saubere Satz-Häppchen, hält Utterance-Referenzen gegen Garbage-Collection, bevorzugt lokale englische Stimmen mit automatischem Fallback, pulsiert visuell beim Vorlesen und meldet echte TTS-Probleme klar per Toast.
2. **Klare 4 Säulen-Kacheln ohne irreführendes `/600` (`scoring.js`, `views.js`):**
   - **Wortschatz (35 %):** Zeigt echte geladene & gekonnte Wörter + Prozentanteil (auch bei 1.200+ / 9.500 Wörtern).
   - **Grammatik (30 %):** Zeigt echte Übungszahlen (`66` Basis-Übungen bis `176+` mit Extra-Übungen, 22 Themen).
   - **3-Min.-Tests (20 %):** Zeigt Tests ≤90 Tage & letztes Ergebnis.
   - **Sprechen & Schreiben (15 %)** *(statt kryptisch „Aktive Prod.“)*: Erklärt direkt, dass hier **Dialoge** (Tab *Dialog*) & **Satzübersetzungen** (Tab *Lernen*) zählen – alle 4 Kacheln sind anklickbar!
3. **110 Extra-Grammatikübungen (`grammar_extra.json`) + optional KI +5:** Pro Thema (besonders bei Fehlern), für alle Fehler-Themen oder komplett auf einen Klick nachladbar (66 → 176 Übungen).
4. **Speicherstand-Manager repariert (`storage.js`, `views.js`, `app.js`):** Entfernt die Android-Dateifilter-Sperre (`accept`), liest alle älteren Single-File- & Multi-Slot-JSON-Exports inkl. BOM-Bereinigung & automatischer Wort-ID-Verknüpfung, aktiviert geladene Stände auf Wunsch sofort und bietet zusätzlich ein JSON-Einfügefeld als Fallback.
5. **Peppigeres, lebendigeres Design (`style.css`, `index.html`, `app.js`):** Farbcodierte CEFR-Stufen A1–C2, Tagesziel- & XP-Leiste im Hero, schaltbare Web-Audio-Arcade-Sounds im Header, Konfetti bei Serien & Session-Abschluss, Pop-/Shake-Antwortanimationen und farbige Poster-Kacheln in *Lernen* & *Dialog*.

## Update auf GitHub Pages einspielen
In GitHub auf **Add file → Upload files** gehen, alle **18 Dateien** aus `fluencyloop-v7-ohne-unterordner.zip` auswählen (inkl. der neuen `grammar_extra.json`) und mit **Commit changes** speichern. Nach ~60 Sekunden neu laden (`?v=7` umgeht den Browser-Cache automatisch).
