# Lerndashboard

Lokales Lern-Dashboard, live synchron mit diesem Ordner. Claude analysiert dein Material und erstellt
den Lernplan, du setzt im Dashboard Einschätzung und Rahmen, hakst ab und verschiebst.

## Schnellstart (macOS)

1. **Node.js ≥ 20** installieren – ein Weg genügt:
   - mit [mise](https://mise.jdx.dev): im Projektordner `mise install` (liest `mise.toml`)
   - mit Homebrew: `brew install node`
   - oder den Installer von [nodejs.org](https://nodejs.org)
2. **Claude Code** installieren und einmal anmelden (Claude-Abo oder API-Schlüssel):
   ```
   curl -fsSL https://claude.ai/install.sh | bash
   claude        # einmal starten, anmelden, wieder beenden
   ```
   (Alternativ `brew install --cask claude-code` oder `npm install -g @anthropic-ai/claude-code`.)
3. **Klonen und starten:**
   ```
   git clone https://github.com/paulcrnlsn/Learning-Dashboard.git
   cd Learning-Dashboard
   open "Lerndashboard starten.command"
   ```
   Das Dashboard öffnet sich unter <http://localhost:4747> und läuft im Hintergrund weiter (auch nach
   einem Neustart), bis du `Lerndashboard stoppen.command` ausführst. Meldet macOS „kann nicht geöffnet
   werden“: Rechtsklick → Öffnen, oder im Terminal `bash App/scripts/dienst.sh start`.
4. **Loslegen:** Ordner mit Kursmaterial auf das Plus in der Seitenleiste ziehen → Tab Planung →
   „Analyse starten“.

Ohne Hintergrunddienst (läuft nur, solange das Terminal offen ist):
`node App/dist/lerndashboard.mjs serve --open`

Optional für schnellere PDF-Extraktion und OCR: `brew install poppler ocrmypdf tesseract-lang`.
Ein Build ist nicht nötig – Server und Frontend liegen fertig in `App/dist/`. Deine Daten (`Module/`,
`einstellungen.json`) sind per `.gitignore` vom Repo ausgeschlossen.

### Anpassen

| Variable | Wirkung | Standard |
|---|---|---|
| `LERNDASHBOARD_PORT` | Port des Dashboards (Dienst, Server, Dev-Proxy) | `4747` |
| `LERNDASHBOARD_ROOT` | Wurzelordner mit `Module/` | Ordner über `App/` |
| `LERNDASHBOARD_CLAUDE` | Pfad zu `claude`, falls nicht automatisch gefunden | automatisch |
| `LERNDASHBOARD_NODE` | Pfad zu `node` für den Hintergrunddienst | automatisch |

Beispiel: `LERNDASHBOARD_PORT=4800 bash App/scripts/dienst.sh start`. Claude-Pfad und Modell lassen
sich auch unter **Einstellungen** im Dashboard festlegen.

## Ablauf

1. **Ordner hineinziehen** – auf das Plus in der Seitenleiste oder die Startseite (oder „Ordner auswählen“). Der Inhalt wird
   nach `Module/<Fach>/Material/` kopiert; alle Fächer liegen zentral in `Module/`.
2. **Analyse starten** (Tab Planung) – Claude liest alles ein, erkennt Themen, Termine und Hilfsmittel.
3. **Themen einschätzen und festlegen, wann du lernst** – Termine, Lerntage, Dauer pro Termin,
   Zeiträume ohne Lernzeit, Intensivphasen. Zeitleiste und Machbarkeitsschätzung reagieren sofort.
4. **Lernplan erstellen** – Claude füllt deine Lerntage mit dem passenden Stoff über den gesamten
   Zeitraum und erstellt Kompendium, Anki-Deck und Kurzfassungen.
5. **ToDo** zeigt, was diese Woche dran ist, was liegen geblieben ist, und alles Spätere zum
   Vorarbeiten. Abhaken, verschieben. Ändern sich Rahmen oder Einschätzung, erscheint „Lernplan
   aktualisieren" – Claude arbeitet dann auch deinen Fortschritt ein. Nach der Prüfung: „Kurs
   abschließen" nimmt ihn aus der Liste.

## Abhaken

Jede Aufgabe hat drei Knöpfe: **Verstanden**, **Verstanden, aber schwer** (kommt beim nächsten Planen
zur Wiederholung) und **Übersprungen** (hältst du für nicht prüfungsrelevant – wird nicht nachgeplant).
Ein zweiter Klick auf den aktiven Knopf setzt zurück.

## Wann aktualisieren?

Abhaken und Verschieben brauchen kein neues Planen. Unter Planung erscheint „Lernplan aktualisieren",
sobald sich seit dem Plan wirklich etwas geändert hat – darunter steht die Liste, was genau:
- neue oder geänderte Dateien im Material (z. B. das neue Übungsblatt; geänderte Dateien werden per
  Prüfsumme bestätigt),
- echte Änderungen am Rahmen (z. B. „Lerntage: Di, Do → Mo, Do"; nur erneut speichern zählt nicht),
- geänderte Selbsteinschätzungen,
- als schwer markierte oder übersprungene Aufgaben und Rückstand.

**Aktualisieren** arbeitet nur diese Änderungen ein: z. B. aktuelles Übungsblatt statt einer Archiv-
Aufgabe, ein jetzt sicheres Thema vertiefen statt wiederholen, Einheiten auf neue Lerntage verschieben.
Neue Dateien liest Claude dabei gleich mit ein. Alle anderen Einheiten bleiben exakt, wie sie sind;
geänderte tragen den Hinweis „Neu in v3: …". Was warum angepasst wurde, steht im Plan unter Strategie →
Änderungen.

**Komplett neu planen** (kleiner Knopf daneben) plant alle Einheiten ab heute neu – nur, wenn du das
wirklich willst, z. B. nach einer grundlegend neuen Semesterplanung.

Technik: Nach jedem erfolgreichen Planen/Aktualisieren speichert das Dashboard den Stand der Eingaben
(`00_Status/laeufe/plan_basis.json`: Rahmen, Einschätzung, Prüfsummen des Materials). Beim nächsten
Aktualisieren vergleicht es damit und übergibt Claude das Ergebnis als `00_Status/aenderungen.json`.
Für Pläne, die vor Version 2.7 entstanden sind, fehlt dieser Stand beim ersten Mal; dann wird über
Zeitstempel geschätzt und Claude gleicht selbst ab.

## Anki

Jedes Modul hat ein Deck in `Lernprogramm/05_Anki/deck.txt`. In der Vorschau des Decks (Tab Material)
öffnet **„In Anki importieren"** eine modulsichere Kopie direkt im Import-Dialog von Anki; das
Download-Symbol daneben liefert dieselbe Datei. Die Datei legt jedes Modul in einen eigenen Stapel
`Studium::<Modul>`, gibt jeder Karte eine modulweite ID (`TI-ANKI-T03-007`) und ein Modul-Tag. Beim
erneuten Import nach einem Plan-Update aktualisiert Anki vorhandene Karten, statt Duplikate anzulegen.
Prüfen bzw. reparieren: `node App/dist/lerndashboard.mjs anki [Module/<X>]`.

## Druckfassung

Lernplan → „Als PDF drucken" erzeugt die Druckfassung direkt aus `lernplan.plan.json` (Strategie,
Phasen, Wochenplan mit Häkchen, Aufgabenkompass, Checkliste), ohne weitere KI-Kosten. Kompendium-Kapitel
und andere Markdown-Dateien druckst du über das Drucker-Symbol in der Vorschau.

## Starten und Stoppen

- **`Lerndashboard starten.command`** (Doppelklick): startet das Dashboard als Hintergrunddienst und
  öffnet `http://localhost:4747`. Das Terminalfenster kann danach geschlossen werden – das Dashboard
  läuft weiter, auch nach einem Neustart des Macs. Läuft noch eine ältere Version, wird sie ersetzt.
  Ordner verschoben oder umbenannt? Einfach erneut doppelklicken, dann zeigt der Dienst auf den neuen Ort.
- **`Lerndashboard stoppen.command`**: beendet das Dashboard und meldet den Dienst ab. Alternativ
  Einstellungen → Dashboard-Dienst → Beenden.
- Status im Terminal: `bash App/scripts/dienst.sh status`. Protokoll: `~/Library/Logs/Lerndashboard.log`.

Der Server hat keine Abhängigkeiten und lauscht nur auf `127.0.0.1`. Hinweis: Liegt der Ordner unter
Schreibtisch, Dokumente oder iCloud Drive, kann macOS dem Hintergrunddienst den Zugriff verweigern – am
besten direkt im Benutzerordner ablegen (z. B. `~/Learning-Dashboard`).

## Module

Alle Fächer liegen zentral in `Module/`, jedes in einem eigenen Ordner. Neue Fächer entstehen, indem du
einen Ordner auf das Plus in der Seitenleiste ziehst (er wird nach `Module/<Name>/Material/` kopiert)
oder direkt im Finder einen Ordner unter `Module/` anlegst – das Ordnersymbol neben „Module“ öffnet ihn.

## Claude aus dem Dashboard starten

Die Knöpfe „Analyse starten", „Lernplan erstellen" und „Lernplan aktualisieren" rufen **Claude Code**
lokal auf (`claude -p "Vorbereiten Module/<X>"`, `"Planen Module/<X>"` bzw. `"Aktualisieren Module/<X>"`). Der Fortschritt erscheint live im
Tab Planung, abbrechen ist jederzeit möglich, Protokolle liegen in `Lernprogramm/00_Status/laeufe/`.

- Claude Code muss installiert und angemeldet sein (`claude` einmal im Terminal starten). Das
  Dashboard findet es selbst – auch über Homebrew, npm, mise, asdf, volta oder die Login-Shell; Status,
  Anmeldeart und Modellwahl unter **Einstellungen**.
- Abrechnung: Ist Claude Code mit deinem Claude-Abo angemeldet (Pro/Max), zählen Läufe zu den
  Nutzungslimits des Abos – es entstehen keine API-Kosten. Nur bei Anmeldung mit API-Schlüssel wird nach
  Verbrauch abgerechnet; die Einstellungen zeigen, welche Anmeldung aktiv ist.
- Der Lauf darf ohne Rückfrage Dateien im Projektordner bearbeiten und eine feste Liste von
  Befehlen ausführen (u. a. `pdftotext`, `ocrmypdf`, `pdflatex`, `python3`, `cp`, `mv`, der Validator);
  andere Befehle lehnt Claude Code ab. Liste: `App/server/claude.ts`. Weil `python3` dabei ist, kann ein
  Lauf faktisch beliebigen Code ausführen – lege nur Material in `Module/`, dem du vertraust.
- Ohne `poppler`/`ocrmypdf` liest Claude PDFs mit seinem eigenen Lesewerkzeug. LaTeX wird nicht benötigt.
- **Unterbrechungen:** Erreicht ein Lauf dein Nutzungslimit, wird er pausiert und zur angegebenen
  Reset-Zeit automatisch in derselben Claude-Code-Session fortgesetzt (`--resume`), ohne von vorn zu
  beginnen – bis zu 6 Versuche. Das klappt auch, wenn das Dashboard zwischendurch neu startet.
  Im Tab Planung: „Jetzt fortsetzen" oder „Nicht fortsetzen"; ein fehlgeschlagener Lauf lässt sich mit
  „Fortsetzen" wieder aufnehmen. Zustand: `Lernprogramm/00_Status/laeufe/lauf.json`.
- Ohne Claude Code: Befehl kopieren und im Claude-Projekt senden, das mit dem Ordner verbunden ist
  (Link zum Projekt in den Einstellungen hinterlegen).

## Ordnerstruktur

```
Learning-Dashboard/
├── Lerndashboard starten.command / Lerndashboard stoppen.command
├── CLAUDE.md                        ← verweist Claude auf den Prompt
├── mise.toml                        ← optional: Node/pnpm über mise
├── einstellungen.json               ← Dashboard: Claude-Einstellungen (lokal, nicht im Repo)
├── Prompts/Lernprogramm-Prompt.md   ← Arbeitsanweisung für Claude (v6)
├── Module/<Fach>/
│   ├── Material/                    ← dein Material
│   └── Lernprogramm/                ← von Claude erzeugt (plus planung.json und fortschritt.json vom Dashboard)
└── App/                             ← Dashboard
```

## Datenkontrakt

| Datei | schreibt |
|---|---|
| `Lernprogramm/00_Status/modul.json` | Claude (Themen, Analyse, Termine, Dokumente) |
| `Lernprogramm/03_Plan/lernplan.plan.json` | Claude (Plan mit Strategie, Phasen, Einheiten) |
| `Lernprogramm/00_Status/planung.json` | Dashboard (Rahmen aus dem Tab Planung) |
| `Lernprogramm/06_Fortschritt/fortschritt.json` | Dashboard (Abhaken, Verschieben, Einschätzung) |
| `Lernprogramm/00_Status/links.json` | Dashboard (eigene Kurs-Links, z. B. Moodle; Tab Material) |
| `Lernprogramm/00_Status/aenderungen.json` | Dashboard (Änderungen seit dem Plan, beim Start von „Aktualisieren") |
| `Lernprogramm/00_Status/laeufe/plan_basis.json` | Dashboard (Stand der Eingaben beim letzten Plan) |
| `einstellungen.json` | Dashboard (Modellwahl, Projekt-Link) |

Was wo gespeichert wird:

- **Abgehakt, Zeiten, Verschiebungen, Selbsteinschätzung, Kurs abgeschlossen** → `fortschritt.json` des Moduls.
- **Wie du lernen willst** (Termine, Lerntage, Dauer, Sperrzeiten, Intensivphasen, Hilfsmittel, Hinweise) → `planung.json` des Moduls.
- **Was Claude erzeugt** (Themen, Analyse, Plan, Kompendium …) → `modul.json`, `lernplan.plan.json` und die Dateien in `Lernprogramm/`.
- **Eigene Links zum Kurs** (Moodle usw.) → `links.json` des Moduls; bewusst getrennt von `planung.json`, damit ein neuer Link kein Neuplanen auslöst.
- Im Browser liegen nur Ansichtsvorlieben (Hell/Dunkel, Breite des Seitenfensters, Meilensteine auf/zu). Alles andere ist im Ordner – sicherbar, versionierbar, und Claude liest es direkt.

Spezifikation: Prompt Abschnitt 5, Typen in `App/shared/types.ts`.
Prüfen: `node App/dist/lerndashboard.mjs validate [Module/<X>]`.

## Weiterentwickeln

Braucht pnpm (`mise install` oder `npm install -g pnpm`).

```
cd App
pnpm install
pnpm dev     # Server (Port 4747 bzw. LERNDASHBOARD_PORT) + Vite (Port 5173) mit Hot Reload
pnpm build   # Typprüfung, Frontend nach dist/client, Server nach dist/lerndashboard.mjs
```

`App/dist/` ist eingecheckt, damit Nutzer nichts bauen müssen – nach Änderungen neu bauen und mit committen.

## Bekannte Grenzen

- PDFs zeigt das Dashboard mit einem eigenen Betrachter (pdf.js): startet in Seitenbreite (oder „Seite",
  wird gemerkt), springt in jedem Browser auf die richtige Seite und hält Aufgabe und Lösung gleichzeitig
  geladen. Schlägt er bei einer Datei fehl, übernimmt automatisch der eingebaute Browser-Betrachter.
  „Vorschau" (macOS-App) öffnet die Datei immer auf Seite 1.
- Der Tab „Chat" in der Vorschau beantwortet Fragen zu den gerade offenen Dateien (z. B. Aufgabe und Lösung), ohne
  Screenshots und Programmwechsel. Ist die Codex-CLI installiert und angemeldet (`codex login`), antwortet ChatGPT über
  dein ChatGPT-Konto; sonst antwortet Claude Code. Beide dürfen dabei nur lesen. Mit Poppler (`brew install poppler`)
  antwortet ChatGPT schneller, weil die PDF-Seiten vorab als Bilder mitgegeben werden. Der Verlauf bleibt pro
  Aufgabe im Browser gespeichert. Option+1, Option+2, … wechselt zwischen den Tabs der Vorschau.
  Über das Zahnrad neben „Senden" lässt sich stattdessen die OpenAI-API wählen (eigener API-Key, Abrechnung pro
  Nutzung): Die Antwort erscheint dann live Wort für Wort, Modell und „Fast Mode" sind einstellbar. Der Key liegt nur
  lokal in der Datei `.openai-key` (von Git ausgenommen) und wird im Browser nie wieder angezeigt.
  Bei langen PDFs (z. B. einem ganzen Skript) geht nur der Ausschnitt um die Seiten von Aufgabe und Lösung mit; auch
  dafür wird Poppler gebraucht.
- Stoppst du das Dashboard während eines Claude-Laufs, wird der Lauf pausiert und beim nächsten Start
  automatisch fortgesetzt. Wer das nicht will: im Tab Planung „Nicht fortsetzen“.

## Lizenz

MIT – siehe [LICENSE](LICENSE).
