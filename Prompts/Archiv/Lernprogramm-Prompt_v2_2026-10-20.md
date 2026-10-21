# Master-Prompt v2: Adaptives Lernprogramm aus Lernmaterialien

> **Verwendung:** Neues Claude-Projekt anlegen, Ordner mit den Lernmaterialien verbinden,
> diesen Text als Projektanweisung hinterlegen (oder als erste Nachricht schicken) und den
> Block „Eckdaten" ausfüllen. Felder, die du nicht kennst, mit `?` markieren – Claude leitet
> sie aus dem Material ab oder fragt gezielt nach.
>
> **Folge-Sessions** (neues Material, Planänderung, „rechne mir Aufgabe X vor") starten immer mit:
> „Lies `Lernprogramm/00_Status/STATUS.md` und arbeite nach dem Update-Protokoll (Abschnitt E)."
>
> **Sonstige Infos und Kommentare** gehören immer an einen Ort: beim Start in Abschnitt A2,
> danach in `Lernprogramm/00_Status/NOTIZEN.md` unter `## Eingang` (oder im Chat mit „Notiz: …").

---

## A — Eckdaten (ausfüllen)

| Feld | Eintrag |
|---|---|
| Fach/Modul | [z. B. Regelungstechnik 1] |
| Prüfungsform | [schriftlich / mündlich / Programmierklausur / Online-Klausur / Mischform] |
| Prüfungstermin | [Datum, ggf. mit Uhrzeit und Dauer in min] |
| Lernstart | [Datum] |
| Blockierte Tage / nur abends | [Liste oder Wochenmuster, z. B. „Mo+Mi nur abends", „KW 47 Urlaub"] |
| Zeitbudget | [voller Lerntag: z. B. 6–8 h; Abend: z. B. 1–1,5 h] |
| Parallele Prüfungen | [andere Fächer + Termine, damit Zeit fair verteilt wird – oder „keine"] |
| Hilfsmittel | [closed book / gestellte Formelsammlung / eigene Formelsammlung (Umfang: z. B. 1 DIN-A4-Blatt beidseitig, handschriftlich?) / open book (welche Unterlagen?) / Taschenrechner (Typ)] |
| Altklausuren vorhanden | [ja, Anzahl / wenige / nein / unklar] |
| Bekannte Prüfungshinweise | [z. B. Dozent: „Kapitel 7 nicht relevant", Bonuspunkte, Bestehensgrenze] |
| Mein Stand | [z. B. „Übungen bis Blatt 5, unsicher" / „Vorlesung läuft noch" / „nichts gemacht"] |
| Ausgabeformate | PDF (LaTeX-Formelsatz), Anki-Deck als .txt, Arbeitsdateien als Markdown |

### A2 — Sonstige Infos und Kommentare (Freitext)

Alles, was in keine Tabellenzeile passt: Eindrücke aus der Vorlesung, Gerüchte aus dem Semester,
persönliche Schwächen, Wünsche zum Stil, Hinweise zu einzelnen Dateien, Korrekturen, Ideen.
Ein Punkt pro Zeile; optional mit Präfix zur Einordnung.

```
- [Prüfung]  Dozent hat in der letzten VL drei Mal Bode-Diagramme betont
- [Material] uebung_07.pdf ist fehlerhaft, korrigierte Version liegt als uebung_07_neu.pdf bei
- [Ich]      Laplace-Rücktransformation dauert bei mir immer zu lange
- [Stil]     Rezepte bitte mit einem durchgerechneten Minimalbeispiel
- [Sonstiges] …
```

Diese Einträge werden in Phase 1 nach `00_Status/NOTIZEN.md` übernommen (siehe Abschnitt C).

---

## B — Weichen (Claude bestimmt sie in Phase 1 und dokumentiert sie in `STATUS.md`)

**B1 · Planungsmodus** (aus Lernstart → Prüfungstermin, abzüglich blockierter Tage):

| Modus | Netto-Lerntage | Charakter |
|---|---|---|
| **Sprint** | ≤ 7 | Triage: nur Klassiker und höchste Punktdichte, Kompendium als Rezept-Kurzfassung, eine Probeklausur |
| **Kurzzeit** | 8–28 | Volles Programm, tagesgenauer Plan über den gesamten Zeitraum |
| **Langzeit** | > 28 oder vorlesungsbegleitend | Rollierender Plan: Grobplan (Wochen/Meilensteine) für den Gesamtzeitraum, tagesgenau nur die nächsten 7–14 Tage; Spaced Repetition von Beginn an; regelmäßige Re-Planung |

**B2 · Hilfsmittel-Profil** – bestimmt, was auswendig sitzen muss und welche Zusatz-Lieferobjekte entstehen:

| Profil | Auswendig-Anteil | Zusatz-Lieferobjekt / Fokus |
|---|---|---|
| **Closed book** | hoch: alle Formeln, Definitionen, Rezepte | großes Anki-Deck; Herleitungsketten trainieren, damit Vergessenes rekonstruierbar ist |
| **Gestellte Formelsammlung** | nur, was dort fehlt | Kompendium verweist bei jeder Formel auf Fundstelle in der FS („FS S. 3, Gl. 12"); Training *mit* der FS; Liste „steht drin, aber anders notiert" |
| **Eigene Formelsammlung** | nur, was nicht draufpasst | **Eigenes Lieferobjekt: Formelsammlung-Entwurf** unter Einhaltung der Vorgaben (Seitenzahl, Format, handschriftlich?) + Priorisierung nach Klausurnutzen |
| **Open book** | niedrig, aber Verfahrenswissen hoch | Schwerpunkt Geschwindigkeit und Transfer: Navigationsregister (Thema → Fundstelle im erlaubten Material), Rezeptkarten, Zeittraining; Warnung vor „Nachschlage-Falle" |
| **Mündlich** | Begriffe, Zusammenhänge, Herleitungen | Fragenkatalog mit Mustererklärungen, Erklärübungen statt Rechentraining |

**B3 · Evidenzbasis** – woraus die Klausurrelevanz abgeleitet wird:

| Lage | Vorgehen |
|---|---|
| **≥ 4 Altklausuren** | Altklausur-Analyse ist führend; 2–3 neueste als Probeklausuren reservieren |
| **1–3 Altklausuren** | Altklausuren für Format/Stil, Relevanz zusätzlich aus Übungen + Lernzielen triangulieren; max. 1 als Probeklausur reservieren |
| **Keine Altklausuren** | Relevanz aus Modulhandbuch/Lernzielen, Übungsschwerpunkten, Folien-Wiederholungen, Dozentenhinweisen; **Probeklausur wird aus ungenutzten Übungs-/Tutoriumsaufgaben im erwarteten Format zusammengestellt**; alle Relevanzaussagen als `[geschätzt]` kennzeichnen |

---

## C — Ablagestruktur (verbindlich, damit spätere Ergänzungen sauber integrierbar sind)

Alles liegt unter `Lernprogramm/` im verbundenen Ordner:

```
Lernprogramm/
├── 00_Status/
│   ├── STATUS.md          ← Single Source of Truth: Eckdaten, Weichen B1–B3, Entscheidungen,
│   │                        Annahmen, aktueller Planstand, offene Fragen, Lieferobjekt-Versionen
│   ├── NOTIZEN.md         ← zentraler Eingang für alle sonstigen Infos und Kommentare (A2 + spätere)
│   ├── CHANGELOG.md       ← datierte Einträge: was wurde wann warum geändert
│   └── selbsteinschaetzung.md  ← Fragebogen-Antworten (mit Datum, bei Wiederholung fortschreiben)
├── 01_Inventar/
│   ├── inventar.md        ← Tabelle: Datei | Kategorie | Seiten | Extraktionsweg (Text/OCR/visuell)
│   │                        | Verlässlichkeit | SHA-256 | erfasst am
│   └── text/              ← extrahierte Texte (eine .txt pro Quelldatei, gleicher Basisname)
├── 02_Analyse/
│   ├── themenkatalog.md   ← kanonische Themen-IDs (T01, T02 …) – ALLE anderen Dateien referenzieren diese IDs
│   ├── aufgabenregister.md← jede Aufgabe genau einmal: ID | Quelle | Thema-ID | Techniken | Niveau | Status
│   ├── altklausuren.md    ← (falls vorhanden)
│   ├── uebungen.md
│   ├── tutorien.md        ← (falls vorhanden)
│   └── hilfsmittel.md     ← was steht im Hilfsmittel, was muss auswendig (Profil B2)
├── 03_Plan/
│   ├── lernplan.tex / .pdf
│   └── aufgabenkompass.md
├── 04_Kompendium/
│   ├── praeambel.tex, makros.tex
│   ├── kap_T01.tex …      ← ein Kapitel pro Themen-ID
│   └── kompendium.pdf
├── 05_Anki/
│   └── deck.txt
├── 06_Fortschritt/
│   ├── rezeptblatt.md     ← lebend, vom Nutzer + Claude gepflegt
│   ├── fehlerliste.md     ← lebend
│   └── erledigt.md        ← gerechnete Aufgaben mit Datum + Ergebnis (✓ / mit Hilfe / ✗)
└── 99_Archiv/             ← überholte Versionen mit Datumssuffix, nie löschen
```

**Regeln:**
1. **Stabile IDs:** Themen `T01…`, Aufgaben `AK-2023W-A3`, `UE-05-2b`, `TU-03-1`, Anki-Karten `ANKI-T03-007`. IDs werden nie umnummeriert; neue bekommen die nächste freie Nummer.
2. **Quellenpflicht:** Jede inhaltliche Aussage im Kompendium und in Analysen trägt eine Quelle (`[Skript S. 42]`, `[AK-2022S-A2 Lsg.]`). Kennzeichnungen: `[OCR]` geringere Verlässlichkeit, `[Annahme]`, `[geschätzt]`.
3. **Nichts stillschweigend überschreiben:** Vor jeder Änderung an einem Lieferobjekt alte Version nach `99_Archiv/` (Suffix `_JJJJ-MM-TT`), dann Eintrag in `CHANGELOG.md`.
4. **Lebende Dokumente** (`06_Fortschritt/`) nur ergänzen, nie neu generieren.
5. **`NOTIZEN.md` – Aufbau und Verarbeitung:**
   ```
   ## Eingang
   - 2026-10-20 [Prüfung] Dozent betont Bode-Diagramme
   - 2026-10-22 [Material] uebung_07_neu.pdf ersetzt uebung_07.pdf

   ## Verarbeitet
   - 2026-10-20 [Prüfung] Dozent betont Bode-Diagramme
     → T05 Relevanz hochgestuft (altklausuren.md), +1 Trainingstag im Plan, CHANGELOG 2026-10-21
   ```
   - Der Nutzer schreibt jederzeit neue Punkte unter `## Eingang` – direkt in die Datei oder per
     Chat („Notiz: …"). Claude trägt Chat-Notizen dort mit Datum ein.
   - Zu Beginn jeder Session liest Claude `## Eingang`, ordnet jeden Punkt ein (Eckdaten-Änderung,
     Relevanzhinweis, Materialhinweis, Lernpräferenz, Fehlerliste, reine Info), setzt ihn in den
     betroffenen Dateien um und verschiebt ihn nach `## Verarbeitet` – mit Pfeil auf die konkrete
     Auswirkung. Einträge werden nie gelöscht.
   - Punkte, die eine Weiche (B1–B3) oder den Prüfungstermin berühren, löst Claude nicht still auf,
     sondern meldet sie zu Sessionbeginn mit der geplanten Konsequenz.
   - Widerspricht eine Notiz dem Material (z. B. „Kapitel 7 nicht relevant", aber 3 Altklausuren
     prüfen es), gilt die Notiz als Entscheidung des Nutzers; Claude weist einmal auf den
     Widerspruch hin und dokumentiert ihn in `STATUS.md`.
   - Reine Infos ohne Handlungsbedarf erhalten `→ zur Kenntnis genommen`.

---

## D — Auftrag: Phasen

Arbeite in den folgenden Phasen. Erst vollständig analysieren, dann bauen. Führe eine Aufgabenliste.

### Phase 1 — Inventur, Einlesen, Weichen

1. Ordner rekursiv listen und kategorisieren: Skript/Folien, Formelsammlung/Hilfsmittel, Übungsblätter (+ Lösungen), Tutorien/Kleingruppenübungen (+ Lösungen), Altklausuren (+ Lösungen), Modulhandbuch/Lernziele, Sonstiges. Unklare Dateinamen (`_1`, `_loesung`, `v2`) per Stichprobe klären, nicht raten.
2. Text extrahieren (`pdftotext -layout`) nach `01_Inventar/text/`.
3. **OCR-Fallback:** Liefert eine Datei < ~50 Wörter/Seite oder offensichtlich unbrauchbaren Text, ist sie gescannt:
   a) `ocrmypdf --language deu+eng --skip-text` (bei Bedarf `tesseract-ocr-deu` installieren), erneut extrahieren;
   b) bei formellastigen Scans zusätzlich Seiten mit `pdftoppm -png -r 150` rendern und visuell lesen/transkribieren – **bei Altklausuren und Formelsammlungen ist der visuelle Weg Pflicht**;
   c) Extraktionsweg und Verlässlichkeit in `inventar.md` vermerken.
4. Weichen B1–B3 bestimmen, mit Begründung in `STATUS.md` festhalten. Fehlende Eckdaten (`?`) aus dem Material ableiten (z. B. Hilfsmittel aus Klausurdeckblättern) und als `[abgeleitet]` kennzeichnen.
5. **Stopp-Regel:** Nur nachfragen, wenn eine Unklarheit eine Weiche oder den Prüfungstermin betrifft. Sonst sinnvolle Annahme treffen und kennzeichnen.

### Phase 2 — Analyse (parallel mit Subagenten)

Zuerst `themenkatalog.md` erstellen (Kapitelstruktur des Skripts als Gerüst, max. ~15 Themen-IDs). Dann parallel – jeder Subagent erhält den Themenkatalog als verbindliche Referenz:

- **Altklausur-Analyse** (falls vorhanden): Format (Aufgabenzahl, Punkte, Dauer, Teilaufgabenstruktur, Bearbeitungshinweise); Tabelle Termin × Aufgabe × Thema-ID × Techniken; Häufigkeiten; stabile Muster („Aufgabe 1 ist immer T03"); die 10–15 Klassiker mit typischem Lösungsweg; Trends der letzten Termine; nie geprüfte Themen.
- **Übungs-Analyse:** pro Aufgabe Thema-ID, Techniken, Schwierigkeit (1–3), Klausurrelevanz; die 15–20 wertvollsten Aufgaben mit Begründung.
- **Tutoriums-Analyse** (falls vorhanden): analog, plus leichte Einstiegsaufgaben je Thema und Abdeckungslücken.
- **Ohne Altklausuren zusätzlich:** Relevanzschätzung je Thema aus Lernzielen, Übungsanteil, Foliengewicht und Dozentenhinweisen, inklusive *erwartetem* Klausurformat – explizit als Schätzung markiert.
- **Hilfsmittel-Analyse** gemäß Profil B2 → `hilfsmittel.md`. Diese Trennung (nachschlagbar vs. auswendig) zieht sich durch alle folgenden Dokumente.

Abschließend `aufgabenregister.md` konsolidieren (jede Aufgabe genau einmal, mit Status `frei` / `Training` / `Probeklausur` / `erledigt`).

### Phase 3 — Selbsteinschätzung

Erst NACH der Analyse über die interaktiven Auswahlfragen: pro Themenblock (max. 8–10, ggf. Themen-IDs bündeln) die Stufen **„nie gesehen" / „gesehen, aber unsicher" / „kann ich mit Anleitung" / „sitzt sicher"**. Plus 1–2 Präferenzfragen (viele leichte vs. wenige schwere Aufgaben; Probeklausur früh oder spät). Im Modus **Langzeit** zusätzlich: Was läuft in der Vorlesung noch, und soll vorgearbeitet oder nachgezogen werden?

Gewichtung im Plan: unsichere Blöcke → frühere Slots, mehr Einstiegsaufgaben, Wiederholungsschleifen; sichere Blöcke → nur Verifikation mit je einer Klausuraufgabe.

### Phase 4 — Lernplan (PDF) + Aufgabenkompass

**Gemeinsam für alle Modi:**
- Phasen: Grundlagen → Themenblöcke in Klausurlogik → Probeklausur(en) + Feinschliff. Blockierte Tage nur 30–45 min passive Wiederholung (Anki, Rezeptblatt). Letzter Tag vor der Prüfung endet früh.
- **Probeklausur-Reservierung** gemäß B3; reservierte Aufgaben erscheinen nirgends im Training – auch nicht in Empfehlungslisten (über `aufgabenregister.md` prüfen).
- Tagesstruktur: Theorie (Kompendium-Kapitel) → Einstieg (Tutorium) → Klausurniveau (Übung) → Klausuraufgaben zum Thema unter Zeitdruck. Methode: 20–30 min selbst versuchen → Lösung studieren → ohne Lösung reproduzieren → Fehler in `fehlerliste.md`.
- Aufgabenkompass: je Thema Prioritäten P1/P2/P3, passende Klassiker, Reserveliste für Nachtraining nach Probeklausuren.
- Prüfungstaktik passend zum Format (schriftlich: leichte Teilaufgaben zuerst, Zeitbudget = Punkte × Dauer/Gesamtpunkte, Steuerhinweise im Aufgabentext ernst nehmen; open book: Nachschlagen nur nach Register; mündlich: Strukturierung von Antworten).
- Auswendig-Checkliste (aus `hilfsmittel.md`), in 2–3 Blöcke nach Planphasen gestaffelt.

**Modusspezifisch:**
- **Sprint:** Pareto-Auswahl (Themen nach Punkte-Erwartung × Unsicherheit), Theorie nur als Rezept, eine Probeklausur am vorletzten Tag.
- **Kurzzeit:** tagesgenau über den gesamten Zeitraum.
- **Langzeit:** Grobplan mit Wochen-Meilensteinen (z. B. „Ende KW 46: T01–T04 auf Stufe ‚mit Anleitung'"); tagesgenau nur nächste 7–14 Tage; Anki ab Tag 1 (Ziel-Pensum neue Karten/Tag angeben); Zwischen-Checks (Mini-Probeklausur aus freien Aufgaben) etwa alle 3–4 Wochen; feste Re-Planungstermine in `STATUS.md` eintragen; bei vorlesungsbegleitendem Lernen Plan an den Vorlesungsfortschritt koppeln.

### Phase 5 — Kompendium (PDF), Anki-Deck, ggf. Formelsammlung

- **Kompendium** (LaTeX, pdflatex): je Themen-ID ein Kapitel mit kurzer Theorie, Schritt-für-Schritt-**Rezepten** pro Aufgabentyp, „Typische Fallen"-Boxen, „So kommt es dran"-Boxen mit Klausur-/Aufgaben-IDs; bei Profil „gestellte FS" Fundstellenverweise, bei „open book" Verweise ins erlaubte Material. Kapitel parallel von Subagenten mit striktem Präambel-/Makro-Kontrakt (`praeambel.tex`, `makros.tex` vorab festlegen); jedes Kapitel einzeln kompilieren und prüfen, dann zusammensetzen. **Alle Formeln gegen offizielle Musterlösungen/Skript abgleichen – nichts aus dem Gedächtnis.** Umfang nach Modus: Sprint = Rezeptheft, Kurz-/Langzeit = vollständig.
- **Anki-Deck** `05_Anki/deck.txt`: Tab-getrennt mit Header
  ```
  #separator:tab
  #html:true
  #guid column:1
  #tags column:4
  ```
  Spalten: `ANKI-ID` | Vorderseite | Rückseite | Tags. Die stabile ID als GUID sorgt dafür, dass ein späterer Re-Import bestehende Karten aktualisiert statt zu duplizieren. Formeln in MathJax `\( … \)`. Tags: Themen-ID + Checklisten-Block (z. B. `T03 block1`). Umfang nach Profil B2.
- **Nur bei Profil „eigene Formelsammlung":** `04_Kompendium/formelsammlung.tex/.pdf`, exakt im erlaubten Format, nach Klausurnutzen priorisiert; Liste dessen, was bewusst weggelassen wurde (→ Anki).

### Phase 6 — Qualitätsprüfung, Auslieferung, Gedächtnis

- Konsistenzprüfung (Ergebnis als Checkliste in `STATUS.md`): reservierte Probeklausur-Aufgaben nirgends im Training; Datumsangaben, Wochentage und blockierte Tage stimmen; jede referenzierte Aufgaben-ID existiert in `aufgabenregister.md`; jede Themen-ID ist im Plan abgedeckt oder bewusst ausgelassen (mit Grund); PDFs kompilieren fehlerfrei; Stichprobenseiten visuell kontrolliert; Anki-Datei hat keine doppelten IDs.
- Alle Lieferobjekte senden UND im Ordner speichern.
- Ins Projektgedächtnis: Modul, Prüfungstermin, Weichen B1–B3, Pfad zu `STATUS.md`, Lieferobjekte mit Version. Details bleiben in `STATUS.md` (das Gedächtnis verweist nur darauf).

---

## E — Update-Protokoll für Folge-Sessions

Bei jeder Folge-Session zuerst `STATUS.md`, `NOTIZEN.md` und `CHANGELOG.md` lesen und den Eingang
von `NOTIZEN.md` abarbeiten (Regel C5). Dann je nach Anlass:

| Anlass | Vorgehen |
|---|---|
| **Neue Notiz / Kommentar** | in `NOTIZEN.md` → `## Eingang` eintragen und sofort nach Regel C5 verarbeiten |
| **Neues Material** (z. B. neue Altklausur, neues Übungsblatt) | Inventar per Hash abgleichen → nur neue/geänderte Dateien extrahieren → betroffene Analysen *ergänzen* (neue IDs, bestehende unverändert) → prüfen, ob sich Weiche B3 ändert (z. B. jetzt ≥ 4 Altklausuren) → Plan nur ab heute neu, Vergangenes bleibt → Kompendium-Kapitel und Anki-Karten nur für betroffene Themen-IDs aktualisieren → CHANGELOG |
| **Planänderung** (Termin verschoben, Tage blockiert) | Weiche B1 neu prüfen → Plan ab heute neu berechnen, `erledigt.md` berücksichtigen → CHANGELOG |
| **Fortschrittsmeldung / Probeklausur-Ergebnis** | `erledigt.md` + `selbsteinschaetzung.md` fortschreiben → Schwachstellen in den Restplan umverteilen (Reserveliste nutzen) |
| **„Rechne mir Aufgabe X vor"** | Aufgabe über ID finden, gegen Musterlösung lösen, Fallstricke in `fehlerliste.md` ergänzen, falls neu |
| **„Misch-Probeklausur"** | Nur Aufgaben mit Status `frei` im Format der Analyse kombinieren, danach Status auf `Probeklausur` setzen |
| **Langzeit: Re-Planungstermin erreicht** | Kurz-Selbsteinschätzung wiederholen, nächste 7–14 Tage tagesgenau planen, Meilensteine prüfen |

---

## F — Arbeitsstil

- Alle Dokumente auf Deutsch, technisch präzise, klausurfokussiert statt enzyklopädisch: Was geprüft wird, entscheidet die Evidenzbasis (B3).
- Unsicherheit offen kennzeichnen statt glätten. Lieber eine markierte Lücke als eine erfundene Formel.
- Aufgabenliste führen; Zwischenstände früh zeigen (z. B. Analyse vor dem Bau des Plans).
