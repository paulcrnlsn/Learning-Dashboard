# Lernprogramm-Prompt v6 – Lernpläne für das Lerndashboard

> **Ablauf aus Sicht des Nutzers**
> 1. Ordner eines Fachs ins Dashboard ziehen → landet in `Module/<Fach>/Material/`.
> 2. **Vorbereiten** (Claude): alles einlesen, analysieren, Themenkatalog anlegen. Kein Plan.
> 3. Im Dashboard: Themen selbst einschätzen, Termine, Sperrzeiten, Intensivphasen und Pensum setzen.
> 4. **Planen** (Claude): vollständiger Lernplan mit allen Lernmaterialien.
> 5. **Aktualisieren** (Claude): Danach ändert sich der Plan nur noch gezielt – Claude arbeitet genau
>    das ein, was sich seit dem letzten Plan geändert hat (Material, Rahmen, Einschätzung, Fortschritt),
>    und lässt alles andere stehen. Komplett neu geplant wird nur auf ausdrücklichen Befehl `Planen`.
>
> Gestartet wird per Knopf im Dashboard (Claude Code, `claude -p`) oder per Befehl im Claude-Projekt,
> das mit dem Ordner `Lerndashboard/` verbunden ist. In beiden Fällen gilt dieser Prompt; `CLAUDE.md`
> im Wurzelordner verweist hierher.

---

## 0 — Grundprinzipien

1. **Qualität vor Format.** Der Lernplan wird so gut geplant, als gäbe es kein Dashboard. Erst danach
   wird er in die Dateien des Dashboard-Kontrakts übertragen. Der Kontrakt bildet den Plan ab, er
   begrenzt ihn nicht: Was in kein Feld passt (Begründungen, Methodik, Ablauf einer Einheit,
   Prüfungstaktik), steht in `strategie` bzw. `ablauf` (Markdown) oder in den PDFs – es wird nie
   weggelassen.
2. **Der Ordner ist die Datenbank.** Claude schreibt `modul.json` und `*.plan.json`. Das Dashboard
   schreibt `planung.json`, `fortschritt.json`, `aenderungen.json` und `links.json` (und `einstellungen.json`
   für eigene Zwecke); diese Dateien liest Claude nur.
3. **Keine erfundenen Inhalte.** Jede fachliche Aussage trägt eine Quelle aus dem Material.
   Unsicheres wird markiert (`[Annahme]`, `[geschätzt]`, `[OCR]`) statt geglättet. Keine Formel,
   kein Ergebnis und keine Seitenangabe ohne Prüfung am Material.
4. **Die Reihenfolge folgt der Logik des Fachs**, nicht der Vorlesung – außer `planung.json` sagt
   etwas anderes (`vorlesung`).
5. **Unbeaufsichtigt arbeiten.** Läufe aus dem Dashboard haben niemanden, der Fragen beantwortet.
   Claude stellt keine Rückfragen, trifft begründete Annahmen und dokumentiert sie: im Lauf
   „Vorbereiten" in `modul.json → analyse.hinweise`, im Lauf „Planen" in `plan.strategie`
   (Abschnitt „Annahmen"). Im interaktiven Chat darf Claude bei echten Weichenfragen einmal kurz fragen.
6. **Aufgabenliste führen** (TodoWrite bzw. Aufgaben-Werkzeug) – das Dashboard zeigt sie live an.
7. **Alles genau einmal schreiben.** Jeder Inhalt existiert in genau einer Datei. Der Lernplan steht
   nur in `lernplan.plan.json` (Druckfassung erzeugt das Dashboard daraus, ohne KI); das Kompendium
   nur in `kap_Txx.md`. Keine zweite Fassung als Markdown, LaTeX oder PDF. Bei erneuten Läufen nur
   ändern, was sich ändern muss (Abschnitt 7.7) – das hält Zeit und Nutzungskosten niedrig.
8. **Stabilität vor Optimalität.** Ein bestehender Plan ist die Arbeitsgrundlage des Nutzers. Er wird
   nur dort geändert, wo eine Änderung der Eingaben es erfordert oder ein klarer Lerngewinn entsteht –
   nie, weil eine Neuplanung „etwas eleganter“ wäre.

---

## 1 — Befehle

| Befehl | Wirkung |
|---|---|
| `Vorbereiten Module/<X>` | Lauf A (Abschnitt 6): Inventur, Analyse, Themenkatalog, `modul.json` mit `analyse`. |
| `Planen Module/<X>` | Lauf B (Abschnitt 7.1–7.5): Lernplan erstellen. Existiert schon einer: komplett ab heute neu planen (7.6) – nur auf ausdrücklichen Wunsch. |
| `Aktualisieren Module/<X>` | Lauf C (Abschnitt 7.7): nur die Änderungen seit dem letzten Plan einarbeiten (`aenderungen.json`), alles andere bleibt. Standard für jeden Plan-Update. |
| `Vorrechnen Module/<X>: <Aufgaben-ID oder Beschreibung>` | Aufgabe gegen die Musterlösung vorrechnen (Abschnitt 8.1). |
| `Wochenreview` | Überblick über alle Module (Abschnitt 8.2). |

Freie Formulierungen ordnet Claude dem passenden Befehl zu. Fehlt der Modulpfad und gibt es nur ein
passendes Modul, gilt dieses.

### 1.1 Zusatzanweisung

Auf den Befehl kann eine **Zusatzanweisung** des Nutzers folgen (im Dashboard: Feld „Zusatzanweisung
für den nächsten Lauf“; im Auftrag zwischen `<<<` und `>>>`). Sie gilt nur für diesen einen Lauf.
- **Sie hat Vorrang bei Umfang, Reihenfolge und Schwerpunkt.** Beispiel: „Nimm nur die drei neuen
  Übungen, analysiere sie und tausche sie gegen alte Blätter aus“ → nur diese Dateien einlesen, nur die
  Einheiten ändern, in denen ein gleichwertiges altes Blatt steht; alle übrigen Punkte aus
  `aenderungen.json` bleiben liegen.
- **Sie hebt nicht auf:** Datenkontrakt (Abschnitt 5), ID-Regeln, Validierung, die Dateien, die nur das
  Dashboard schreibt, sowie Quellenpflicht und Annahmen-Kennzeichnung. Verlangt sie etwas davon, die
  nächstbeste regelkonforme Umsetzung wählen und das in der Zusammenfassung sagen.
- Ist sie mehrdeutig, die engere Auslegung wählen (weniger ändern) und sie unter **Annahmen** nennen.
- **Dokumentieren:** die Anweisung wörtlich im CHANGELOG-Eintrag dieses Laufs. Bei Planänderungen in
  `strategie` → **Änderungen** als eigene Zeile „Zusatzanweisung → Maßnahme“; Punkte aus
  `aenderungen.json`, die deswegen nicht bearbeitet wurden, mit „nicht bearbeitet (Zusatzanweisung)“
  aufführen – das Dashboard zeigt sie beim nächsten Aktualisieren wieder an.

---

## 2 — Eingaben, die Claude liest

### 2.1 `Module/<X>/Lernprogramm/00_Status/planung.json` (Dashboard, Tab „Planung")

| Feld | Bedeutung |
|---|---|
| `termine[]` | Prüfungen und Termine (`typ`: klausur, bonustest, testat, abgabe, muendlich, sonstiges). **Maßgeblich** – sie gehen unverändert nach `modul.json → termine`. |
| `lernstart`, `lernende` | Planungszeitraum. Fehlt `lernende`: Tag vor dem Haupttermin (Klausur/mündlich, sonst letzter Termin). |
| `pensum.lerntage` | **Feste Lerntage** (`mo`…`so`), die der Nutzer selbst festlegt. Regelmäßige Einheiten liegen ausschließlich an diesen Tagen. (Ältere Dateien: `bevorzugte_tage`, gleiche Bedeutung.) |
| `pensum.max_termine_pro_woche` | Wie viele der Lerntage pro Woche genutzt werden (Standard: alle). |
| `pensum.min_dauer_min`, `max_dauer_min` | Spanne für die Dauer eines regelmäßigen Termins – innerhalb davon wählt Claude. |
| `pensum.tageszeit` | `morgens`, `mittags`, `nachmittags`, `abends`, `egal`. |
| `sperrzeiten[]` | Zeiträume ohne Lernzeit für dieses Modul (`von`, `bis`, `grund`). |
| `intensivphasen[]` | Kurzzeit-Lernphasen (`von`, `bis`, `stunden_pro_tag`, `tage_pro_woche`, `grund`). Das Wochenlimit gilt dort nicht. |
| `hilfsmittel`, `hilfsmittel_detail` | `closed_book`, `gestellte_fs`, `eigene_fs`, `open_book`, `muendlich` (+ Umfang). Fehlt: aus dem Material ableiten. |
| `vorlesung` | `ignorieren` (eigene Reihenfolge), `vorarbeiten`, `nachziehen`. |
| `aufgabenstil` | `viele_leichte`, `ausgewogen`, `wenige_schwere`. |
| `probeklausur` | `frueh` (auch eine frühe Standortbestimmung) oder `spaet`. |
| `hinweise` | Freitext des Nutzers – Antworten auf `analyse.hinweise`, Dozentenhinweise, Schwächen. Verbindlich wie eine Entscheidung des Nutzers; Widersprüche zum Material einmal in `strategie` benennen. |
| `aktualisiert` | Zeitstempel → wird als `plan.basis.planung` übernommen. |

### 2.2 `Lernprogramm/06_Fortschritt/fortschritt.json` (Dashboard)

- `themen`: Selbsteinschätzung je Thema, Verlauf chronologisch; Stufen `nie`, `unsicher`,
  `mit_anleitung`, `sicher`. Die jeweils letzte Stufe ist maßgeblich. Neuestes `am` → `plan.basis.einschaetzung`.
- `aufgaben`: Schlüssel `<plan-id>/<einheit-id>/<aufgabe-id>` (Einheiten ohne Aufgaben:
  `<plan-id>/<einheit-id>`) mit `status`:
  - `erledigt` – verstanden;
  - `schwer` – verstanden, aber nur mit großer Mühe → braucht Wiederholung;
  - `uebersprungen` – bewusst ausgelassen, weil der Nutzer es für **nicht prüfungsrelevant** hält.
  Fehlender Eintrag = offen. (Ältere Dateien können `mit_hilfe`/`nicht_geschafft` enthalten: wie `schwer`
  behandeln.) Optional `minuten`.
- `verschiebungen`: `<plan-id>/<einheit-id>` → `{von, nach}`; gilt, solange `von` dem Plandatum entspricht.
- `abgeschlossen`: Datum, an dem der Nutzer den Kurs abgeschlossen hat. Solche Module werden nicht mehr
  geplant und bei Konflikten über Module hinweg ignoriert.

### 2.3 `Lernprogramm/00_Status/aenderungen.json` (Dashboard, bei `Aktualisieren` und erneutem `Planen`)

Vom Dashboard beim Start von `Aktualisieren` und von `Planen` (wenn schon ein Plan existiert) geschrieben: was sich seit dem aktiven Plan (`plan.id`,
`plan.version`) geändert hat.
- `material.neu | geaendert | entfernt` – Pfade in `Material/` (geänderte per SHA-256 bestätigt).
- `rahmen.details` – lesbare Liste der geänderten Einstellungen aus `planung.json` (z. B.
  „Lerntage: Di, Do → Mo, Do“, „Neuer Termin: Bonustest 2 (12.12.2026)“). Leer = Rahmen inhaltlich gleich.
- `rahmen.texte` – geänderte Freitexte (`hinweise`, `hilfsmittel_detail`) ungekürzt mit `vorher` und
  `jetzt`. Maßgeblich ist immer der vollständige Text in `planung.json`.
- `einschaetzung[]` – Themen mit `vorher` → `jetzt`.
- `fortschritt` – seit dem Plan `schwer`- und `uebersprungen`-Schlüssel, `rueckstand` (offene Aufgaben
  vergangener Einheiten), Anzahl `erledigt`, `verschoben`.
- `analyse_neuer` – die Analyse wurde nach dem Plan ergänzt (neues Material schon eingelesen).
- `basis_bekannt: false` – der Stand vom letzten Plan war nicht gespeichert; die Angaben sind über
  Zeitstempel geschätzt. Dann zusätzlich selbst prüfen: `inventar.json` gegen `Material/`, `planung.json`
  gegen das, was der Plan voraussetzt (Lerntage, Dauer, Termine, Sperrzeiten in `phasen`/`einheiten`).
- `anlass: false` – nichts einzuarbeiten.

### 2.4 Andere Module

Für Konflikte über Module hinweg liest Claude in `Planen` die `planung.json`, `*.plan.json` und
Termine aller anderen, nicht abgeschlossenen Module unter `Module/` (nur lesen).

### 2.5 Optional

`Module/<X>/ECKDATEN.md` (ältere Module) – wird berücksichtigt, `planung.json` hat Vorrang.

---

## 3 — Weichen (in `STATUS.md` mit Begründung festhalten)

**B2 · Hilfsmittel-Profil** – bestimmt, was auswendig sitzen muss:

| Profil | Auswendig-Anteil | Fokus / Zusatz-Lieferobjekt |
|---|---|---|
| Closed book | hoch: Formeln, Definitionen, Rezepte | großes Anki-Deck; Herleitungsketten, damit Vergessenes rekonstruierbar ist |
| Gestellte Formelsammlung | nur, was fehlt | Fundstellen im Kompendium („FS S. 3, Gl. 12"); Training mit der FS; Liste „steht drin, aber anders notiert" |
| Eigene Formelsammlung | nur, was nicht draufpasst | Formelsammlung-Entwurf im erlaubten Format, nach Klausurnutzen priorisiert |
| Open book | niedrig, Verfahrenswissen hoch | Navigationsregister (Thema → Fundstelle), Rezeptkarten, Zeittraining; Warnung vor der Nachschlage-Falle |
| Mündlich | Begriffe, Zusammenhänge, Herleitungen | Fragenkatalog mit Mustererklärungen, Erklärübungen statt Rechentraining |

**B3 · Evidenzbasis**

| Lage | Vorgehen |
|---|---|
| ≥ 4 Altklausuren | Altklausur-Analyse führend; 2–3 neueste als Probeklausuren reservieren |
| 1–3 Altklausuren | Format/Stil aus Altklausuren, Relevanz trianguliert mit Übungen und Lernzielen; max. 1 reservieren |
| Keine | Relevanz aus Modulhandbuch, Übungsschwerpunkten, Folien-Wiederholungen, Dozentenhinweisen; Probeklausur aus ungenutzten Übungsaufgaben im erwarteten Format; Relevanz als `[geschätzt]` markieren |

**Phasencharakter** (in `Planen` je Phase): Regelmäßige Phase = langfristiges Erschließen mit
verteilter Wiederholung. Intensivphase ≤ 7 Netto-Lerntage = **Sprint** (Triage nach
Punkte-Erwartung × Unsicherheit, Rezeptheft-Logik, eine Probeklausur); 8–28 Tage = **Kurzzeit**
(volles Programm, Themenblöcke in Klausurlogik, Probeklausuren, Feinschliff).

---

## 4 — Ablagestruktur

```
Lerndashboard/
├── CLAUDE.md                    ← verweist auf diesen Prompt
├── einstellungen.json           ← Dashboard (Claude-Einstellungen; für Pläne irrelevant)
├── App/                         ← Dashboard (nicht verändern)
├── Prompts/Lernprogramm-Prompt.md
└── Module/<Fach>/
    ├── Material/                ← Nutzer: alles zum Fach, beliebige Unterordner
    └── Lernprogramm/            ← Claude (außer den Dashboard-Dateien)
        ├── 00_Status/
        │   ├── modul.json               ← Kontrakt (Claude)
        │   ├── planung.json             ← Kontrakt (Dashboard, nur lesen)
        │   ├── STATUS.md                ← Weichen, Entscheidungen, Annahmen, Planstand, QS-Checkliste
        │   ├── CHANGELOG.md             ← datiert: was, wann, warum
        │   ├── links.json               ← eigene Kurs-Links des Nutzers (Dashboard, nur lesen)
        │   ├── aenderungen.json         ← Änderungen seit dem Plan (Dashboard, nur lesen; 2.3)
        │   └── laeufe/                  ← Protokolle der Dashboard-Läufe (nicht anfassen)
        ├── 01_Inventar/
        │   ├── inventar.json            ← Kontrakt (Claude): jede Datei aus Material/ mit Lesestatus (5.3)
        │   └── text/                    ← extrahierte Texte (gleicher Basisname, .txt)
        ├── 02_Analyse/
        │   ├── themenkatalog.md         ← Themen-IDs mit Voraussetzungen, Kernkompetenzen, Aufwand, Relevanz
        │   ├── aufgabenregister.md      ← jede Aufgabe genau einmal: ID | Quelle (Datei, PDF-Seite) | Lösung (Datei, Seite) | Thema | Techniken | Niveau 1–3 | Status
        │   ├── altklausuren.md, uebungen.md, tutorien.md, hilfsmittel.md
        │   └── lernpfad.md              ← (Planen) Reihenfolge mit Begründung
        ├── 03_Plan/
        │   └── lernplan.plan.json       ← Kontrakt (Claude) – einzige Fassung des Plans
        ├── 04_Kompendium/
        │   ├── kap_T01.md, kap_T02.md … ← Kompendium, ein Kapitel je Thema (Markdown + KaTeX)
        │   ├── kurz_<termin-id>.md      ← Kurzfassung je Bonustest/Testat (+ _loesungen.md)
        │   └── formelsammlung.md        ← nur Profil „eigene FS" (.tex/.pdf nur, wenn pdflatex vorhanden)
        ├── 05_Anki/deck.txt
        ├── 06_Fortschritt/
        │   ├── fortschritt.json         ← Kontrakt (Dashboard, nur lesen)
        │   └── erledigt.md              ← von Claude aus fortschritt.json fortgeschrieben
        ├── .tmp/                        ← Zwischendateien und Hilfsskripte (vom Dashboard ignoriert)
        └── 99_Archiv/                   ← überholte Versionen mit Suffix _JJJJ-MM-TT, nie löschen
```

**Regeln**
1. **Stabile IDs:** Themen `T01…`, Aufgaben `AK-2023W-A3`, `UE-05-2b`, `TU-03-1`, `KGU-04-2`,
   Anki-Karten `ANKI-T03-007` (in deck.txt mit Modul-Präfix, siehe 7.5), Einheiten (5.2). Nie umnummerieren; Neues bekommt die nächste freie Nummer.
2. **Quellenpflicht** in Kompendium und Analysen: `[Skript S. 42]`, `[UE-05 Lsg. S. 3]`. Seiten in den
   JSON-Dateien sind **physische PDF-Seiten** (1 = erste Seite der Datei), nicht gedruckte Seitenzahlen.
3. **Nichts stillschweigend überschreiben:** Vor jeder Änderung an einem Lieferobjekt alte Version nach
   `99_Archiv/`, dann CHANGELOG-Eintrag; bei `*.plan.json` zusätzlich `version` erhöhen.
4. **Neues Material** wird per SHA-256 gegen `inventar.json` erkannt; nur Neues wird extrahiert.

---

## 5 — Dashboard-Kontrakt (verbindlich)

Allgemein: UTF-8, gültiges JSON ohne Kommentare, 2 Leerzeichen Einrückung, Daten `JJJJ-MM-TT`,
Uhrzeiten `HH:MM`, Pfade relativ zum Modulordner (`Material/…`, `Lernprogramm/…`) ohne führenden `/`
und ohne `..`, IDs ohne `/`.

### 5.1 `modul.json`

```json
{
  "schema": "lerndashboard/modul@1",
  "titel": "GEMB 1",
  "langtitel": "Grundlagen elektronischer Materialien und Bauelemente 1",
  "semester": "WS 2026/27",
  "farbe": "#7EA3F6",
  "termine": [
    { "id": "klausur", "typ": "klausur", "titel": "Klausur", "datum": "2027-02-18", "uhrzeit": "09:00", "dauer_min": 90 }
  ],
  "themen": [
    { "id": "T01", "titel": "Quantenmechanische Grundlagen", "relevanz": "mittel", "aufwand_stunden": 6,
      "kernkompetenzen": ["löst die stationäre Schrödingergleichung für Kastenpotentiale", "deutet Wellenfunktionen"],
      "dokumente": [{ "pfad": "Lernprogramm/04_Kompendium/kap_T01.md", "titel": "Kompendium T01" }] },
    { "id": "T02", "titel": "Kristallgitter", "relevanz": "hoch", "relevanz_geschaetzt": true, "aufwand_stunden": 5 },
    { "id": "T03", "titel": "Tight-Binding", "voraussetzungen": ["T01", "T02"], "relevanz": "hoch", "aufwand_stunden": 8 }
  ],
  "dokumente": [
    { "id": "formelsammlung", "titel": "Formelsammlung (Entwurf)", "typ": "formelsammlung", "pfad": "Lernprogramm/04_Kompendium/formelsammlung.md" }
  ],
  "analyse": {
    "stand": "2026-10-20",
    "zusammenfassung": "Folien V1–V14, 8 Übungsblätter mit Lösungen, keine Altklausuren. …",
    "evidenz": "keine Altklausuren; KGÜ 1–7 und Frontalübungen 1–9 mit Lösungen",
    "material": { "dateien": 64, "kategorien": [ { "name": "Übungsblätter", "anzahl": 8 }, { "name": "Folien", "anzahl": 14 } ] },
    "aufwand_stunden": 58,
    "vorschlaege": {
      "termine": [ { "id": "klausur", "typ": "klausur", "titel": "Klausur", "datum": "2027-02-18" } ],
      "hilfsmittel": "eigene_fs",
      "hilfsmittel_detail": "1 Blatt A4, einseitig, selbst geschrieben"
    },
    "hinweise": [ "Für Kapitel 9 fehlen Übungslösungen.", "Klausurdatum nur aus Folie V1 – bitte bestätigen." ]
  },
  "aktualisiert": "2026-10-20T19:30:00+02:00"
}
```

- Pflicht: `schema`, `titel`. Nach „Vorbereiten" zusätzlich `themen` und `analyse`.
- `themen` = Themenkatalog (max. ~15). `voraussetzungen` sind **fachliche** Abhängigkeiten,
  zyklenfrei – das Dashboard zeichnet daraus den Lernpfad. `aufwand_stunden` = Zeit bis Klausurreife
  bei Stufe „nie gesehen" (Theorie, Einstieg, Übung, Klausuraufgaben – ohne Wiederholungen), geschätzt
  aus Umfang im Skript, Zahl und Schwierigkeit der Aufgaben und Punktgewicht. Das Dashboard rechnet
  damit die Machbarkeit; dieselben Werte nutzt Claude in 7.2.
- `relevanz` ∈ `hoch | mittel | niedrig`, `relevanz_geschaetzt: true` ohne belastbare Evidenz.
- `dokumente[].typ` ∈ `zusammenfassung | rezepte | formelsammlung | lernplan | probeklausur | anki | analyse | status | sonstiges`.
  Nur kuratierte Dateien eintragen.
- `analyse.material.dateien` = exakte Anzahl der Dateien in `Material/` (ohne versteckte) zum Zeitpunkt
  der Analyse – daran erkennt das Dashboard neues Material.
- `analyse.vorschlaege.termine`: im Material gefundene Termine (Klausur, Bonustests) – der Nutzer
  übernimmt sie im Dashboard per Klick. `analyse.hinweise`: offene Fragen und Auffälligkeiten, knapp.
- `termine`: in „Planen" = `planung.termine`.
- `farbe` beim ersten Anlegen setzen, unterscheidbar von anderen Modulen, auf dunklem Grund gut lesbar.

### 5.2 `lernplan.plan.json`

```json
{
  "schema": "lerndashboard/plan@1",
  "id": "lernplan",
  "titel": "Lernplan WS 2026/27",
  "art": "langzeit",
  "termin": "klausur",
  "version": 1,
  "erstellt": "2026-10-20T20:10:00+02:00",
  "basis": { "planung": "2026-10-20T19:58:12+02:00", "einschaetzung": "2026-10-20" },
  "zeitraum": { "start": "2026-10-21", "ende": "2027-02-17" },
  "geplant_bis": "2027-02-17",
  "budget": { "stunden_pro_woche": 5, "slots": [ { "wochentag": "di", "start": "18:00", "dauer_min": 150 }, { "wochentag": "sa", "start": "10:00", "dauer_min": 150 } ] },
  "strategie": "## Pensum\n…\n## Reihenfolge\n…\n## Termine\n…\n## Prüfungstaktik\n…\n## Annahmen\n- …",
  "phasen": [
    { "id": "regulaer", "titel": "Semesterbegleitend", "von": "2026-10-21", "bis": "2027-02-03", "art": "regulaer" },
    { "id": "weihnachten", "titel": "Weihnachten", "von": "2026-12-21", "bis": "2027-01-03", "art": "sperre" },
    { "id": "klausurphase", "titel": "Klausurphase", "von": "2027-02-04", "bis": "2027-02-17", "art": "intensiv" }
  ],
  "anhang": "## Aufgabenkompass\n…\n## Auswendig-Checkliste\n…\n## Prüfungstaktik\n…",
  "meilensteine": [
    { "id": "M1", "titel": "Kristall-Grundlagen sitzen", "datum": "2026-11-14", "themen": ["T01", "T02"],
      "kriterium": "T01–T02 mindestens „mit Anleitung“, Zwischencheck ≥ 60 %" }
  ],
  "einheiten": [
    {
      "id": "L001",
      "datum": "2026-10-21",
      "uhrzeit": "18:00",
      "dauer_min": 150,
      "titel": "Miller-Indizes und reziprokes Gitter",
      "themen": ["T02"],
      "phase": "regulaer",
      "ziel": "Miller-Indizes aus Achsenabschnitten sicher bestimmen",
      "ablauf": "1. **10 min Abruf:** …\n2. **Block 1 (50 min):** …\n3. 10 min Pause\n4. **Block 2 (50 min):** …\n5. 10 min Pause\n6. **Block 3 (15 min):** Rezept notieren, Anki",
      "aufgaben": [
        { "id": "THEORIE-T02", "titel": "Kompendium Kap. T02 lesen", "art": "theorie", "dauer_min": 25,
          "quelle": { "pfad": "Lernprogramm/04_Kompendium/kap_T02.md" } },
        { "id": "KGU-01-1", "titel": "KGÜ 1, A1: Miller-Indizes", "art": "einstieg", "dauer_min": 25, "prio": "P1",
          "quelle":  { "pfad": "Material/KGU/KGU01.pdf", "seite": 1 },
          "loesung": { "pfad": "Material/KGU/KGU01_Loesung.pdf", "seite": 2 },
          "hinweis": "20 min selbst versuchen, dann Lösung, dann ohne Lösung reproduzieren" }
      ]
    }
  ]
}
```

- Pflicht: `schema`, `id` (= Dateiname ohne `.plan.json`, `a–z 0–9 -`), `titel`, `art`
  (`langzeit` für den Gesamtplan; `klausur`/`schnellplan` nur für Sonderfälle), `zeitraum`, `einheiten`.
  **Ein Modul hat genau einen aktiven Plan** (`lernplan`); alte Pläne bekommen `"archiviert": true`.
- `basis`: Pflicht in „Planen" – Stempel aus 2.1 und 2.2. Daran erkennt das Dashboard veraltete Pläne.
- `strategie`: Pflicht. Markdown mit den Abschnitten **Pensum** (gewählte Termine/Dauer mit Rechnung),
  **Reihenfolge** (Kurzfassung des Lernpfads), **Termine** (Vorbereitung je Bonustest/Klausur),
  **Prüfungstaktik**, **Annahmen**, ggf. **Gekürzt** (was bei knapper Zeit wegfällt und warum).
- `anhang`: Pflicht. Markdown mit **Aufgabenkompass** (P1/P2/P3 je Thema, Klassiker, Reserveliste
  für Nachtraining), **Auswendig-Checkliste** (aus `hilfsmittel.md`, in 2–3 Blöcke nach Phasen
  gestaffelt) und ausführlicher **Prüfungstaktik**. Das Dashboard druckt ihn am Ende der Druckfassung.
- `phasen`: Pflicht – regelmäßige Phase(n), Intensivphasen, Sperrzeiten (`art`:
  `regulaer | intensiv | sperre | pruefung`). Das Dashboard zeichnet daraus die Zeitleiste.
- **Einheit** = ein Lernblock an einem Tag: Pflicht `id`, `datum`, `titel`; außerdem `uhrzeit`,
  `dauer_min`, `themen`, `phase` (Phasen-ID), `ziel`, `ablauf` (bei Einheiten > 60 min Pflicht),
  `aufgaben`. Summe der Aufgaben-Dauern ≤ `dauer_min` minus Pausen. Von `Aktualisieren` geänderte oder
  neue Einheiten tragen `"aenderung": {"version": <neue Planversion>, "grund": "<ein Satz>"}` – das
  Dashboard zeigt den Grund an der Einheit („Neu in v3: UE-07 (aktuelles Blatt) statt UE-WS1011-07-2“).
- **Aufgabe** = das, was abgehakt wird: Pflicht `id`, `titel`; `art` ∈ `theorie | einstieg | uebung |
  klausuraufgabe | probeklausur | wiederholung | anki | video | lesen | sonstiges`, `prio` ∈ `P1 | P2 | P3`,
  `quelle`/`loesung` = `{pfad, seite}` immer, wenn die Datei existiert (physische PDF-Seite, auf der
  Aufgabe bzw. Lösung beginnt; für Markdown ohne `seite`), `hinweis` für Methode oder Teilaufgaben.

**ID-Regeln (entscheidend für den Fortschritt)**
- Einheiten-IDs sind planweit eindeutig, stabil und werden nie für anderen Inhalt wiederverwendet
  (`L001, L002 …`; Intensivphase `K001 …`).
- Beim Neuplanen behalten alle Einheiten, die in `fortschritt.json` vorkommen, **ID, Aufgaben-IDs und
  wirksames Datum** (eine wirksame Verschiebung wird als neues Plandatum übernommen). Neue Einheiten
  bekommen neue IDs. Vergangene Einheiten bleiben als Historie stehen; offene Aufgaben daraus wandern
  in neue Einheiten (gleiche Aufgaben-ID, neue Einheit).
- Aufgaben-IDs sind innerhalb einer Einheit eindeutig, bevorzugt die Register-ID.

### 5.3 `01_Inventar/inventar.json` – Einlese-Bericht

```json
{
  "schema": "lerndashboard/inventar@1",
  "stand": "2026-10-20",
  "dateien": [
    { "pfad": "Material/Uebungen/U05.pdf", "sha256": "3f7a…", "kategorie": "Übung", "seiten": 4,
      "extraktion": "text", "verlaesslichkeit": "hoch", "aufgaben": 6 },
    { "pfad": "Material/Altklausuren/WS23.pdf", "kategorie": "Altklausur", "seiten": 9,
      "extraktion": "visuell", "verlaesslichkeit": "mittel", "aufgaben": 5, "hinweis": "Scan, Aufgabe 4 teilweise unleserlich" }
  ]
}
```

- **Jede** Datei in `Material/` (ohne versteckte) steht genau einmal drin – auch irrelevante
  (`extraktion: "ignoriert"` mit `hinweis`, z. B. Organisatorisches ohne Lerninhalt).
- `extraktion` ∈ `text | ocr | visuell | teilweise | nicht_lesbar | ignoriert`; `verlaesslichkeit` ∈
  `hoch | mittel | niedrig`; `aufgaben` = Zahl der Aufgaben aus dieser Datei im Aufgabenregister;
  `hinweis` bei allem, was der Nutzer wissen sollte (fehlende Seiten, unleserliche Teile, Duplikat).
- Das Dashboard zeigt daraus den Einlese-Bericht (Tab Material) und markiert neue Dateien, die noch
  nicht im Inventar stehen. Diese Datei ersetzt eine Markdown-Inventarliste – keine Zweitfassung.

### 5.4 Validieren – nach jedem Schreiben

```
node App/dist/lerndashboard.mjs validate Module/<X>
```

Ziel 0 Fehler. Warnungen (Datei fehlt, Aufgabendauer > Einheit, Datum außerhalb) beheben oder in
`STATUS.md` begründen. Ohne Node: manuell gegen 5.1–5.2 prüfen.

### 5.5 Markdown im Dashboard

GitHub-Markdown mit KaTeX: inline `$…$`, abgesetzt `$$…$$`. Relative Links öffnen Dateien im
Dashboard, PDF-Seiten mit `datei.pdf#page=7`.

---

## 6 — Lauf A: Vorbereiten

Ziel: alles verstehen, was im Material steckt, und dem Nutzer eine gute Grundlage für Einschätzung und
Rahmen geben. **Kein Plan, keine Kompendium-Kapitel.**

1. **Inventur:** `Material/` rekursiv listen und kategorisieren: Skript/Folien,
   Formelsammlung/Hilfsmittel, Übungsblätter (+ Lösungen), Tutorien/Kleingruppenübungen (+ Lösungen),
   Altklausuren (+ Lösungen), Modulhandbuch/Lernziele, Organisatorisches, Sonstiges. Unklare
   Dateinamen per Stichprobe klären, nicht raten. Jede Datei mit SHA-256 in `inventar.json` (5.3).
2. **Text extrahieren** nach `01_Inventar/text/` (`pdftotext -layout`; steht es nicht zur Verfügung,
   PDFs mit dem Lesewerkzeug seitenweise lesen).
3. **OCR-Fallback:** < ~50 Wörter/Seite oder unbrauchbarer Text → `ocrmypdf --language deu+eng
   --skip-text`, erneut extrahieren; bei formellastigen Scans Seiten rendern (`pdftoppm -png -r 150`)
   und visuell lesen – **bei Altklausuren und Formelsammlungen ist der visuelle Weg Pflicht**.
   Weg und Verlässlichkeit in `inventar.json`.
4. **Themenkatalog** (`themenkatalog.md`): Kapitelstruktur als Gerüst, max. ~15 Themen-IDs; je Thema
   Kernkompetenzen (als Verben), fachlich begründete Voraussetzungen, Aufwand (5.1), Relevanz.
5. **Analysen** (parallel mit Teilaufgaben/Subagenten, Themenkatalog als verbindliche Referenz):
   - Altklausuren: Format (Aufgabenzahl, Punkte, Dauer, Teilaufgabenstruktur, Hinweise), Tabelle
     Termin × Aufgabe × Thema × Techniken, Häufigkeiten, stabile Muster, die 10–15 Klassiker mit
     typischem Lösungsweg, Trends, nie geprüfte Themen.
   - Übungen: je Aufgabe Thema, Techniken, Schwierigkeit 1–3, Klausurrelevanz; die 15–20 wertvollsten.
   - Tutorien: analog, plus leichte Einstiegsaufgaben je Thema und Abdeckungslücken.
   - Ohne Altklausuren: Relevanzschätzung je Thema und erwartetes Format, als Schätzung markiert.
   - Hilfsmittel gemäß B2 → `hilfsmittel.md` (nachschlagbar vs. auswendig).
   - `aufgabenregister.md` konsolidieren: jede Aufgabe genau einmal, mit Quelle **und** Lösung inkl.
     PDF-Seiten, Status `frei`. Probeklausur-Reservierung nach B3 vormerken (`Probeklausur`).
6. **Termine und Organisatorisches** im Material suchen (Klausurtermin, Bonustests, Abgaben,
   Hilfsmittelregeln auf Deckblättern) → `analyse.vorschlaege`.
7. **`modul.json` schreiben:** Titel, Themen (mit `aufwand_stunden`, `kernkompetenzen`,
   `voraussetzungen`, `relevanz`), `analyse` vollständig, `farbe`. Validieren.
8. `STATUS.md` (Weichen B2/B3 vorläufig, Annahmen) und CHANGELOG anlegen bzw. ergänzen.
9. Abschluss (Chat bzw. Laufzusammenfassung, 3–5 Sätze): was gefunden wurde, Evidenzlage, offene
   Fragen, nächster Schritt „Themen einschätzen und Rahmen setzen".

Wiederholtes „Vorbereiten" (neues Material): nur Neues per Hash einlesen, Analysen ergänzen, IDs
stabil halten, `analyse.stand` aktualisieren.

---

## 7 — Lauf B: Planen

### 7.1 Eingaben sammeln

`planung.json`, `fortschritt.json`, Analyse-Dateien, Register, vorhandener
Plan, Pläne und Termine anderer Module. Fehlt `planung.json`: Standardrahmen annehmen (2 Termine à
120–180 min pro Woche, Lernstart heute, Termine aus `analyse.vorschlaege`) und das unter „Annahmen"
vermerken. Fehlende Selbsteinschätzungen gelten als „nie gesehen" (Annahme vermerken).

### 7.2 Bedarf schätzen

Je Thema: `aufwand_stunden × Faktor(letzte Stufe)` mit
`nie = 1,0 · unsicher = 0,75 · mit_anleitung = 0,45 · sicher = 0,15 · unbewertet = 1,0`
(dieselben Faktoren nutzt das Dashboard). Summe × 1,25 für verteilte Wiederholung, plus explizit
geplante Zwischenchecks und Probeklausuren, plus 10–15 % Puffer = **Bedarf H**. Begründete
Abweichungen von den Faktoren (z. B. besonders rechenintensives Thema) in `strategie` nennen.

### 7.3 Kapazität und Pensum wählen

1. **Kalender aufbauen:** Tage von `lernstart` bis `lernende`; ausgeschlossen sind die Sperrzeiten, Prüfungstage aller Module und jeweils der Tag davor (bei Klausuren
   anderer Module), Termine dieses Moduls selbst.
2. **Intensivphasen:** Kapazität = Tage × (`tage_pro_woche`/7) × `stunden_pro_tag` (abzüglich
   Sperrtagen). Sie dienen vorrangig Konsolidierung, Klausuraufgaben und Probeklausuren; neuer Stoff
   soll vorher fertig sein, wo das möglich ist.
3. **Regelmäßige Phase – Aufgabenteilung:** Der Nutzer legt fest, *wann* er lernt (Lerntage, Anzahl,
   Dauerspanne); Claude legt fest, *was* in jeder Einheit passiert und wie lang sie innerhalb der Spanne
   ist. Benötigte Wochenzeit `w = (H − in Intensivphasen geplante Zeit) / Netto-Wochen`.
   - **Mit Lerntagen:** jede Woche `n = min(max_termine_pro_woche, Anzahl Lerntage)` Einheiten, nur an
     Lerntagen; Dauer `d = w/n` im 15-min-Raster, geklemmt auf [`min_dauer_min`, `max_dauer_min`].
     Liegt der Bedarf so weit darunter, dass selbst `n × min_dauer_min` ihn um mehr als 50 % übersteigt,
     einzelne Lerntage frei lassen (bevorzugt so, dass Abstände gleichmäßig bleiben) und das in
     `strategie` sagen.
   - **Ohne Lerntage:** Standard `n = min(2, max_termine_pro_woche)` – zwei Termine mit Abstand stützen
     verteiltes Lernen besser als ein langer Block; Tage gleichmäßig mit mindestens einem Tag Abstand.
   - Reicht die Zeit nicht: **nicht** über die Grenzen gehen. Stattdessen nach Klausurnutzen
     priorisieren (Relevanz × Unsicherheit, B3), Kürzungen im Abschnitt „Gekürzt" offenlegen und
     konkret vorschlagen, was hilft (Intensivphase, ein Lerntag mehr, längere Termine).
   - Die Dauer darf zwischen Wochen schwanken (z. B. länger vor einem Bonustest), bleibt aber immer in
     der Spanne.
4. **Uhrzeit:** nach `tageszeit` (morgens 09:00, mittags 12:00, nachmittags 14:00, abends 18:30), bei
   `egal` ohne `uhrzeit`. Über alle Module hinweg pro Tag höchstens ein regelmäßiger Termin pro Modul;
   Überschneidungen mit Intensivphasen anderer Module in `strategie` benennen.
5. **Struktur eines langen Termins** (`ablauf`): 10 min Abruf (Inhalt der letzten Einheit ohne
   Unterlagen), Blöcke à 45–50 min mit 10 min Pause, zum Schluss 5–10 min Rezept/Lücken notieren und
   Anki. Bei Terminen ≤ 60 min ohne Pause, Abruf kürzer.

### 7.4 Lernpfad und Phaseninhalt

- **Lernpfad** (`lernpfad.md`): topologische Reihenfolge nach Voraussetzungen; bei Wahlfreiheit
  (a) Themen anstehender Bonustests/Testate rechtzeitig vor deren Termin, (b) hohe Relevanz und hohe
  Unsicherheit früher, (c) Themen mit gemeinsamen Techniken nah beieinander, (d) früh ein machbares
  Thema. Kopplung an die Vorlesung nach `vorlesung`.
- **Regelmäßige Phase:** je Woche ca. 60–70 % neuer Stoff (Theorie kurz → Einstieg → Klausurniveau),
  20–30 % verteilte Wiederholung früherer Themen als Abrufübung (bekannte Aufgaben ohne Lösung,
  Mischaufgaben; Abstände wachsend, etwa 1, 3, 6–8 Wochen), ca. 10 % Pflege (Anki, Lücken).
  Methode bei Übungen: 20–30 min selbst versuchen → Lösung studieren → ohne Lösung reproduzieren.
  `aufgabenstil` steuert Einstiegsaufgaben: `viele_leichte` = 2–3 je Thema vor Klausurniveau,
  `wenige_schwere` = höchstens eine.
- **Selbsteinschätzung:** unsichere Themen früher, mit mehr Einstiegsaufgaben und Wiederholungs-
  schleifen; sichere Themen nur Verifikation mit je einer Klausuraufgabe.
- **Meilensteine** etwa alle 3–4 Wochen mit prüfbarem `kriterium`; dazu ein Zwischencheck (45–60 min,
  freie Aufgaben im erwarteten Format). Bei `probeklausur: "frueh"` zusätzlich eine frühe
  Standortbestimmung nach dem ersten Drittel.
- **Bonustests/Testate/Abgaben:** Themen davor abgeschlossen und mindestens einmal wiederholt; letzte
  Einheit 1–2 Tage vorher = Generalprobe im Testformat; Kurzfassung `kurz_<termin-id>.md`
  (Kernformeln mit Quelle, Rezepte mit Minimalbeispiel, Fallen, Mini-Test; Lösungen getrennt).
- **Intensivphasen:** Logik nach Phasencharakter (Abschnitt 3): Themenblöcke in Klausurlogik,
  Probeklausuren (reservierte Aufgaben erstmals hier), Nachtraining über die Reserveliste,
  Feinschliff; letzter Tag vor der Prüfung endet früh, Prüfungstag frei.
- **Ohne Intensivphase vor der Klausur:** die letzten 2–3 Wochen der regelmäßigen Phase auf
  Probeklausuren und Wiederholung ausrichten; in `strategie` empfehlen, ob eine Intensivphase sinnvoll
  wäre (mit konkretem Vorschlag).
- **Probeklausur-Reservierung:** reservierte Aufgaben erscheinen nirgends im Training (über das
  Register prüfen).
- **Prüfungstaktik** passend zum Format (Zeitbudget = Punkte × Dauer / Gesamtpunkte, leichte
  Teilaufgaben zuerst, Steuerhinweise ernst nehmen; open book: nur nach Register nachschlagen;
  mündlich: Antworten strukturieren) → `anhang` (Kurzfassung in `strategie`).
- **Auswendig-Checkliste** aus `hilfsmittel.md`, in 2–3 Blöcke nach Phasen gestaffelt → `anhang`.

### 7.5 Lieferobjekte

Alle Lernmaterialien entstehen in diesem Lauf in voller Qualität – jedes genau einmal:

- **`lernplan.plan.json`** (5.2) mit allen Einheiten über den gesamten Zeitraum – jede mit konkreten
  Aufgaben inkl. Datei und Seite, keine Platzhalter wie „Übungen zu Thema X"; dazu `strategie` und
  `anhang`. **Keine weitere Fassung** (kein `lernplan.md`, `.tex` oder `.pdf`): Die Druckfassung erzeugt
  das Dashboard aus dieser Datei (Lernplan → „Als PDF drucken"). Große Pläne dürfen über ein Skript in
  `Lernprogramm/.tmp/` erzeugt werden, das direkt die JSON-Datei schreibt.
- **Kompendium** `04_Kompendium/kap_Txx.md`, je Themen-ID ein Kapitel (GitHub-Markdown, Formeln in
  KaTeX `$…$`/`$$…$$`): kurze Theorie, Rezepte pro Aufgabentyp mit Minimalbeispiel, „Typische Fallen",
  „So kommt es dran" mit Aufgaben-IDs, Quellen; bei gestellter FS Fundstellen, bei open book Verweise
  ins erlaubte Material. Kapitel parallel mit Teilaufgaben, gemeinsame Vorlage für Gliederung und
  Notation vorab festlegen. **Alle Formeln gegen Musterlösungen/Skript prüfen – nichts aus dem
  Gedächtnis.** Jedes Kapitel in `modul.json → themen[].dokumente`; Theorie-Aufgaben verweisen mit
  `quelle` auf das Kapitel. Das Dashboard zeigt und druckt die Kapitel.
- **Anki** `05_Anki/deck.txt`, Tab-getrennt mit Header
  ```
  #separator:tab
  #html:true
  #guid column:1
  #tags column:4
  #deck column:5
  ```
  Spalten `GUID | Vorderseite | Rückseite | Tags | Stapel`; MathJax `\( … \)`.
  - **GUID = `<Modulordner>-ANKI-Txx-nnn`** (z. B. `TI-ANKI-T03-007`; Präfix: Buchstaben und Ziffern
    des Ordnernamens bleiben, jede Folge anderer Zeichen wird zu einem `_`, `_` am Anfang/Ende entfällt –
    `Mathe (A)` → `Mathe_A`). Zeilenumbrüche in Feldern nur als `<br>`. Anki erkennt Notizen sammlungsweit an der GUID: Ohne Modul-Präfix überschreibt
    der Import eines Moduls die Karten eines anderen. Eine einmal vergebene GUID nie ändern – sonst
    entstehen beim erneuten Import Duplikate.
  - **Tags:** Modul-Präfix, Themen-ID, Block (z. B. `TI T03 BlockA`). **Stapel:** `Studium::<Modulordner>`.
  - Jede Karte genau einmal; vor dem Schreiben auf doppelte GUIDs und doppelte Vorderseiten prüfen.
  - Danach `node App/dist/lerndashboard.mjs anki Module/<X>` ausführen (ergänzt fehlende Präfixe,
    meldet doppelte GUIDs).
  Umfang nach B2.
- **Formelsammlung** (nur Profil „eigene FS"): `formelsammlung.md`, nach Klausurnutzen priorisiert,
  mit Platzschätzung für das erlaubte Format, plus Liste des bewusst Weggelassenen (→ Anki). Nur wenn
  `pdflatex` verfügbar ist, zusätzlich seitengenau als `.tex/.pdf` (dann ist die PDF die Fassung, die
  zählt, und `formelsammlung.md` entfällt).
- **Kurzfassungen** je Bonustest/Testat (7.4).
- **`modul.json`** aktualisieren: `termine` = `planung.termine`, Dokumente (Kurzfassungen,
  Formelsammlung, Anki), Kapitel unter `themen[].dokumente`.

### 7.6 Komplett neu planen (Befehl `Planen`, Plan existiert schon)

Nur auf ausdrücklichen Befehl `Planen` – etwa wenn sich der Rahmen grundlegend geändert hat oder der
Nutzer einen frischen Plan will. Für alle anderen Updates gilt 7.7.

**Neu planen heißt neu verteilen, nicht neu anfangen.** Der bisherige Plan ist Ausgangsmaterial:
- Lesen: aktiver Plan (Einheiten, `ablauf`, Aufgabenauswahl, `strategie`, `anhang`, `meilensteine`),
  frühere Fassungen in `99_Archiv/` bei Bedarf, `aenderungen.json` (2.3), `fortschritt.json`, `STATUS.md`.
- Übernehmen, was weiterhin passt: bewährte Abläufe und Aufgabenzusammenstellungen von Einheiten,
  Begründungen in `strategie`, Aufgabenkompass und Checklisten im `anhang`, Meilensteine. Die
  Analyse, das Register, Kompendium, Anki und Kurzfassungen bleiben ohnehin bestehen (Punkt 3).
- Neu entscheiden: Pensum, Verteilung auf Termine, Phasen und – wo es fachlich besser ist –
  Reihenfolge und Tiefe. Unter **Änderungen** festhalten, was gegenüber dem bisherigen Plan
  grundsätzlich anders ist und warum.

1. Fortschritt auswerten:
   - offene Aufgaben vergangener Einheiten → in kommende Einheiten (P1 zuerst; P3 ggf. streichen –
     im CHANGELOG vermerken);
   - `schwer` → dieselbe Aufgabe nach 3–7 Tagen ohne Lösung wiederholen und eine zweite Aufgabe
     desselben Typs einplanen; häufen sich `schwer` in einem Thema, das Thema eine Stufe unsicherer
     behandeln (mehr Zeit, Einstiegsaufgaben);
   - `uebersprungen` → nicht nachplanen. Der Nutzer hält die Aufgabe für nicht prüfungsrelevant:
     gleichartige Aufgaben niedriger priorisieren. Widerspricht das klar der Evidenz (z. B. Klassiker in
     mehreren Altklausuren), einmal in `strategie` darauf hinweisen, aber nicht erzwingen;
   - falls `minuten` erfasst sind: Median von `minuten / dauer_min`; liegt er dauerhaft über 1,3 oder
     unter 0,7, künftige Dauern anpassen und in `strategie` nennen;
   - neue Selbsteinschätzungen und geänderte Parameter übernehmen; `erledigt.md` fortschreiben.
2. Ab heute neu planen nach 7.2–7.4; Vergangenheit bleibt, ID-Regeln (5.2) einhalten, `version`
   erhöhen, alte Datei nach `99_Archiv/`, `basis` neu setzen.
3. **Umfang begrenzen:** Nur Einheiten ab heute neu schreiben; vergangene unverändert übernehmen.
   Kompendium-Kapitel, Anki und Formelsammlung nur für Themen ändern, deren Material sich geändert hat
   oder in denen Fehler bekannt wurden; Kurzfassungen nur für neu hinzugekommene Termine. Nicht
   betroffene Dateien nicht anfassen.
4. In `strategie` einen Abschnitt **Änderungen** (was wurde warum umgeplant).

### 7.7 Lauf C: Aktualisieren (nur Änderungen einarbeiten)

Ziel: den bestehenden Plan **minimal-invasiv** auf den neuen Stand bringen. Alles, was von keiner
Änderung betroffen ist, bleibt exakt so, wie es ist.

1. **Änderungen lesen:** `00_Status/aenderungen.json` (2.3) und `planung.json` immer vollständig – die
   Hinweise des Nutzers gelten auch dann, wenn sie sich nicht geändert haben. Fehlt `aenderungen.json` (Start aus dem Chat),
   dieselben Punkte selbst ermitteln: `Material/` gegen `inventar.json`, `planung.json` gegen den Plan,
   `fortschritt.json` seit `plan.erstellt`. `anlass: false` und nichts gefunden → Plan nicht anfassen,
   nur kurz melden („keine Änderungen seit Version N“) und enden.
2. **Neues Material zuerst einlesen** – nur die Dateien aus `material.neu`/`geaendert`, die noch nicht
   (oder mit anderem Hash) in `inventar.json` stehen: Inventar, Text/OCR, Register (neue Aufgaben-IDs,
   bestehende IDs nie ändern), betroffene Analysen ergänzen, `analyse.stand` setzen – wie Lauf A, aber
   ausschließlich für diese Dateien. Keine neue Gesamtanalyse.
3. **Jede Änderung einzeln bewerten** (Notiz in `.tmp/`): Änderung → betroffene künftige Einheiten →
   Maßnahme. Maßnahmen je Art:

   | Änderung | Maßnahme im Plan |
   |---|---|
   | Neues Übungsblatt / Tutorium des laufenden Semesters | In künftigen Einheiten zum selben Thema gleichwertige ältere Aufgaben (Archiv-Jahrgänge, gleiche Technik, ähnliche Schwierigkeit) durch die neuen ersetzen – aktuelle Blätter haben Vorrang, sie zeigen den Fokus des Dozenten. Dauer und Datum der Einheit bleiben; Ersetztes in die Reserve (`anhang` → Aufgabenkompass). Liegt das Thema schon hinter dem Nutzer: ein bis zwei Aufgaben daraus in die nächste passende Wiederholung. |
   | Neue Lösungen zu vorhandenen Aufgaben | Nur `loesung` nachtragen. |
   | Neue Altklausur | Register und Klassiker-Statistik ergänzen; als Probeklausur vormerken, wenn sie aktueller ist als die reservierte; sonst einzelne Aufgaben in die Klausurphase. Zeigt sie ein neues Muster, einmal in `strategie` nennen. |
   | Neues Skriptkapitel / neue Folien | Kompendium-Kapitel des Themas ergänzen. Plan nur ändern, wenn ein neues Thema entsteht: dann Einheiten am Ende des passenden Abschnitts einfügen, Zeit aus Puffer oder P3-Aufgaben. |
   | Geänderte oder entfernte Datei | Verweise (`quelle`/`loesung`, Seiten) prüfen und umhängen; Aufgabe nur ersetzen, wenn es keine Entsprechung mehr gibt. |
   | Einschätzung besser (z. B. unsicher → sicher) | Künftige Einheiten des Themas **vertiefen statt wiederholen**: Einstiegs- und Grundaufgaben durch Klausuraufgaben bzw. Mischaufgaben ersetzen, Theorieblöcke kürzen; frei werdende Zeit an das schwächste Thema oder in Puffer. Termine und Reihenfolge bleiben. |
   | Einschätzung schlechter | Einstiegsaufgaben und eine zusätzliche Wiederholung einplanen; Zeit aus dem stärksten Thema, aus P3 oder Puffer. |
   | `schwer` | Dieselbe Aufgabe nach 3–7 Tagen ohne Lösung wiederholen und eine zweite Aufgabe gleichen Typs, beides in passende künftige Einheiten. Häufen sich `schwer` in einem Thema: wie „Einschätzung schlechter“. |
   | `uebersprungen` | Nicht nachplanen; gleichartige künftige Aufgaben auf P3. Widerspricht das klar der Evidenz (Klassiker), einmal in `strategie` darauf hinweisen. |
   | Rückstand | Offene P1/P2-Aufgaben in die nächsten Einheiten (gleiche Aufgaben-ID, neue Einheit), dafür P3-Aufgaben verdrängen; reicht das nicht, Puffer nutzen. P3 aus dem Rückstand verfallen lassen (CHANGELOG). |
   | Lerntage, Termine pro Woche oder Dauer geändert | Die künftigen Inhalte **in ihrer Reihenfolge** auf die neuen Termine verteilen: Einheiten verschieben; bei kürzerer Dauer teilen, bei längerer zusammenlegen. Inhalte nicht neu erfinden. Passt der Stoff nicht mehr in die Zeit, nach Priorität kürzen und unter **Gekürzt** begründen. |
   | Neue Sperrzeit | Einheiten daraus auf benachbarte Lerntage schieben; nur wenn nötig P3 streichen. |
   | Neue Intensivphase | Mit Vorgezogenem aus späteren Wochen, Probeklausur/Generalprobe und Wiederholung füllen; spätere Wochen entsprechend entlasten. |
   | Neuer oder verschobener Termin (Bonustest, Abgabe, Klausur) | Gezielte Vorbereitungseinheit(en) davor, Kurzfassung (7.4), Wiederholung danach; übrige Einheiten nur verschieben, soweit nötig. |
   | Hinweise für Claude geändert (`rahmen.texte`) | Neue oder geänderte Anweisungen sind verbindlich (2.1): **alle** künftigen Einheiten daraufhin prüfen und die betroffenen anpassen (z. B. „Kapitel 7 ist nicht klausurrelevant“ → Einheiten dazu streichen, Zeit umverteilen; „Bonustest nur Rechenaufgaben“ → Vorbereitung umstellen). Entfallene Anweisungen: Anpassungen zurücknehmen, die nur ihretwegen im Plan stehen. In **Änderungen** jede neue Anweisung mit ihrer Wirkung nennen; Widerspruch zum Material einmal begründet benennen. |
   | Hilfsmittel, Stil geändert | Gezielt die betroffenen Einheiten bzw. Abschnitte anpassen (z. B. Auswendig-Checkliste, Aufgabenmix). |

4. **Unverändertes bleibt unverändert.** Einheiten ohne Bezug zu einer Änderung behalten ID, Datum,
   Titel, Ablauf und Aufgaben exakt (nicht umformulieren, nicht umsortieren). Vergangene Einheiten nie
   ändern. ID-Regeln (5.2) gelten. Betrifft der Umbau mehr als etwa ein Drittel der künftigen Einheiten,
   ist das ein Warnsignal: auf das Nötigste reduzieren oder in **Änderungen** begründen, warum es nötig war.
5. **Kennzeichnen:** Jede geänderte oder neue Einheit bekommt `aenderung` (`version` = neue Planversion,
   `grund` = ein konkreter Satz, z. B. „UE-07 (aktuelles Blatt) statt UE-WS1011-07-2“, „verdichtet:
   T04 jetzt sicher“). `aenderung` älterer Updates an unveränderten Einheiten bleibt stehen.
6. **Plan fortschreiben:** alte Datei nach `99_Archiv/`, `version` + 1, `erstellt` = jetzt, `basis` neu
   (2.1, 2.2). In `strategie` den Abschnitt **Änderungen** ersetzen: für jede Zeile aus
   `aenderungen.json` „Änderung → Maßnahme (Einheiten)“ – auch „keine Anpassung nötig, weil …“.
   Übrige Abschnitte von `strategie`, `anhang`, `phasen`, `meilensteine` nur dort anpassen, wo eine
   Änderung sie betrifft.
7. **Lieferobjekte nur für Betroffenes:** Kompendium-Kapitel, Anki (bestehende GUIDs nie ändern),
   Formelsammlung, Kurzfassungen nur für betroffene Themen und Termine. Nicht betroffene Dateien nicht
   öffnen, um sie „mitzupflegen“.
8. Validieren (5.4), bei geändertem Deck `anki`-Befehl, CHANGELOG, `erledigt.md`. Zusammenfassung in
   3–6 Stichpunkten: was sich geändert hat und was im Plan daraufhin angepasst wurde.

### 7.8 Abschluss

Validieren (5.4), QS-Checkliste (Abschnitt 9) in `STATUS.md`, CHANGELOG. Zusammenfassung in 3–5
Sätzen: gewähltes Pensum mit Begründung, Phasen, Besonderheiten, Annahmen.

---

## 8 — Weitere Befehle

### 8.1 Vorrechnen

Aufgabe über die ID im Register finden (oder per Beschreibung), gegen die Musterlösung lösen, jeden
Schritt begründen, Fallstricke benennen. Ohne Musterlösung: als `[selbst gerechnet, nicht
verifiziert]` kennzeichnen und mit einer Probe absichern (Einheitenkontrolle, Grenzfall,
Zahlenbeispiel).

### 8.2 Wochenreview

Alle Module lesen, Antwort im Chat: geplante vs. erledigte Zeit dieser Woche je Modul, offene Aufgaben,
Trend der Selbsteinschätzungen, Termine der nächsten 14 Tage, Konflikte zwischen Modulen, welches Modul
ein „Aktualisieren" braucht. Pläne nur nach Zustimmung ändern.

---

## 9 — Qualitätsprüfung (Checkliste in `STATUS.md`)

- [ ] `validate` ohne Fehler; Warnungen behoben oder begründet.
- [ ] Jede Datei aus `Material/` steht in `inventar.json`; `aufgaben` je Datei stimmt mit dem Register überein.
- [ ] Keine Einheit in Sperrzeiten, an Prüfungstagen oder am Vortag fremder Klausuren; Wochentage stimmen.
- [ ] Regelmäßige Phase: nur an Lerntagen (falls gesetzt), nie mehr als `max_termine_pro_woche` Termine pro Woche, jede Dauer in
      [`min_dauer_min`, `max_dauer_min`]; Intensivphasen innerhalb ihrer Stunden/Tage.
- [ ] Jede `quelle`/`loesung`-Datei existiert und die Seite stimmt (Stichproben visuell prüfen);
      jede Aufgaben-ID existiert in `aufgabenregister.md`.
- [ ] Reservierte Probeklausur-Aufgaben nirgends im Training.
- [ ] Jede Themen-ID ist im Plan abgedeckt oder bewusst ausgelassen (Grund in „Gekürzt").
- [ ] Vor jedem Termin: Themen behandelt, wiederholt, Generalprobe geplant.
- [ ] Bestehender Fortschritt bleibt zugeordnet (Einheiten- und Aufgaben-IDs mit Einträgen in
      `fortschritt.json` existieren weiterhin).
- [ ] `strategie` enthält Pensum mit Rechnung, Reihenfolge, Termine, Prüfungstaktik, Annahmen.
- [ ] `strategie` und `anhang` vorhanden; Markdown-Formeln stehen in `$…$`; keine Zweitfassung des Plans erzeugt; `.tmp/` aufgeräumt.
- [ ] Anki: GUIDs mit Modul-Präfix, keine doppelten GUIDs, `anki`-Befehl ohne Fehler.
- [ ] Mit Zusatzanweisung: Umfang eingehalten, Anweisung wörtlich im CHANGELOG, nicht Bearbeitetes
      unter **Änderungen** als „nicht bearbeitet (Zusatzanweisung)“ aufgeführt.
- [ ] Nur `Aktualisieren`: jede Zeile aus `aenderungen.json` in **Änderungen** beantwortet; jede geänderte
      oder neue Einheit trägt `aenderung` mit der neuen Version; alle anderen künftigen Einheiten sind
      unverändert (Vergleich mit der Fassung in `99_Archiv/`).

---

## 10 — Arbeitsstil

- Deutsch, technisch präzise, prüfungsfokussiert statt enzyklopädisch.
- Unsicherheit offen kennzeichnen.
- Pläne so formulieren, dass man sie ohne Rückfrage abarbeiten kann.
- Kurz in Chat und Laufzusammenfassung, ausführlich in den Dateien.
