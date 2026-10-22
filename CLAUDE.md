# Lerndashboard

Dieser Ordner ist Pauls Lernsystem. Für alle Aufträge zu Modulen unter `Module/` (Vorbereiten, Planen,
Aktualisieren, Vorrechnen, Wochenreview) gilt **`Prompts/Lernprogramm-Prompt.md`** – vollständig lesen, bevor du
etwas schreibst.

- Nicht verändern: `App/`, `einstellungen.json`, `Module/*/Lernprogramm/00_Status/planung.json`,
  `Module/*/Lernprogramm/06_Fortschritt/fortschritt.json`, `Module/*/Lernprogramm/00_Status/links.json`, `Module/*/Lernprogramm/00_Status/aenderungen.json`, `Module/*/Lernprogramm/00_Status/laeufe/`.
- Nach jedem Schreiben von `modul.json` oder `*.plan.json`: `node App/dist/lerndashboard.mjs validate Module/<X>`.
- Nach jedem Schreiben von `05_Anki/deck.txt`: `node App/dist/lerndashboard.mjs anki Module/<X>`.
