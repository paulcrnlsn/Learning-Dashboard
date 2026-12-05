import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import type { Auftrag, ClaudeInfo, Lauf, LaufEreignis } from "../shared/types";
import { PFADE } from "./scan";

/** Startet Claude Code headless (`claude -p`) im Wurzelordner und meldet den Verlauf live. */

const HOME = os.homedir();

/** Datenordner von mise (Standard ~/.local/share/mise) */
const miseDaten = () => process.env.MISE_DATA_DIR || path.join(process.env.XDG_DATA_HOME || path.join(HOME, ".local/share"), "mise");

/**
 * Suchpfad für claude und seine Werkzeuge. Der Hintergrunddienst (launchd) lädt keine Shell-Konfiguration,
 * deshalb stehen hier die üblichen Installationsorte – auch Versionsmanager wie mise und asdf (deren Shims
 * lösen die global eingestellte Version auf, auch für node/python, die claude selbst aufruft).
 */
export function suchPfad(): string {
  const extra = [
    path.dirname(process.execPath), // node für npm-installierte claude-Version
    path.join(HOME, ".local/bin"),
    path.join(miseDaten(), "shims"),
    path.join(HOME, ".asdf/shims"),
    path.join(HOME, ".bun/bin"),
    path.join(HOME, "Library/pnpm"),
    path.join(HOME, ".claude/local"),
    path.join(HOME, ".npm-global/bin"),
    path.join(HOME, ".volta/bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/Library/TeX/texbin",
    "/usr/bin",
    "/bin",
  ];
  return [...new Set([...(process.env.PATH ?? "").split(":").filter(Boolean), ...extra])].join(":");
}

let info: ClaudeInfo = { verfuegbar: false };
export const claudeInfo = () => info;

/** Direkt installierte mise-Versionen (falls keine Shims): installs/<tool mit „claude“>/<version>/[bin/]claude, neueste zuerst */
async function miseInstallationen(): Promise<string[]> {
  const basis = path.join(miseDaten(), "installs");
  const out: string[] = [];
  let tools: string[] = [];
  try {
    tools = (await fsp.readdir(basis)).filter((t) => /claude/i.test(t) && !/codex/i.test(t));
  } catch {
    return out;
  }
  const semver = (v: string) => v.split(/[.-]/).map((x) => Number(x) || 0);
  for (const t of tools) {
    let versionen: string[] = [];
    try {
      versionen = (await fsp.readdir(path.join(basis, t))).filter((v) => /^\d/.test(v));
    } catch {
      continue;
    }
    versionen.sort((a, b) => {
      const x = semver(a), y = semver(b);
      for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
      return 0;
    });
    for (const v of versionen) out.push(path.join(basis, t, v, "bin", "claude"), path.join(basis, t, v, "claude"));
  }
  return out;
}

/** Letzter Ausweg: die Login-Shell fragen (lädt .zprofile/.zshrc, also auch mise/asdf/nvm-Aktivierung) */
function ausShell(): Promise<string | null> {
  const shell = process.env.SHELL && fs.existsSync(process.env.SHELL) ? process.env.SHELL : fs.existsSync("/bin/zsh") ? "/bin/zsh" : "/bin/bash";
  return new Promise((ok) =>
    execFile(shell, ["-ilc", "command -v claude"], { timeout: 10000, env: { ...process.env, PATH: suchPfad() } }, (_err, out) => {
      const zeile = String(out ?? "")
        .split("\n")
        .map((z) => z.trim())
        .reverse()
        .find((z) => z.startsWith("/") && z.endsWith("claude"));
      ok(zeile ?? null);
    }),
  );
}

async function pruefe(k: string): Promise<string | null> {
  try {
    await fsp.access(k, fs.constants.X_OK);
  } catch {
    return null;
  }
  return new Promise<string | null>((ok) =>
    execFile(k, ["--version"], { env: { ...process.env, PATH: suchPfad() }, timeout: 15000 }, (err, out) => ok(err ? null : String(out).trim() || null)),
  );
}

/** @param festgelegt Pfad aus den Einstellungen (hat Vorrang) */
export async function claudeSuchen(festgelegt?: string): Promise<ClaudeInfo> {
  if (festgelegt?.startsWith("~/")) festgelegt = path.join(HOME, festgelegt.slice(2));
  const ausPfad = suchPfad().split(":").map((d) => path.join(d, "claude"));
  const stufen: (() => Promise<(string | undefined)[]>)[] = [
    async () => [festgelegt, process.env.LERNDASHBOARD_CLAUDE],
    async () => ausPfad,
    miseInstallationen,
    async () => [(await ausShell()) ?? undefined],
  ];
  const geprueft = new Set<string>();
  for (const stufe of stufen) {
    for (const k of await stufe()) {
      if (!k || geprueft.has(k)) continue;
      geprueft.add(k);
      const version = await pruefe(k);
      if (version) {
        info = { verfuegbar: true, pfad: k, version, ...(await anmeldung(k)) };
        return info;
      }
    }
  }
  info = {
    verfuegbar: false,
    fehler: festgelegt
      ? `Unter dem eingetragenen Pfad (${festgelegt}) und an den üblichen Orten wurde kein lauffähiges „claude“ gefunden.`
      : "Claude Code (CLI „claude“) wurde nicht gefunden – auch nicht über mise, asdf oder die Login-Shell. Pfad in den Einstellungen eintragen (Terminal: which claude).",
  };
  return info;
}

/** `claude auth status` (JSON; Exit-Code 0 = angemeldet). Ältere Versionen kennen den Befehl evtl. nicht. */
function anmeldung(pfad: string): Promise<Pick<ClaudeInfo, "anmeldung" | "angemeldet">> {
  return new Promise((ok) =>
    execFile(pfad, ["auth", "status"], { env: { ...process.env, PATH: suchPfad() }, timeout: 15000 }, (err, out) => {
      let methode: string | undefined;
      try {
        methode = JSON.parse(String(out)).authMethod;
      } catch {
        /* kein JSON */
      }
      const code = (err as any)?.code;
      ok({ angemeldet: !err ? true : code === 1 ? false : undefined, anmeldung: typeof methode === "string" ? methode : undefined });
    }),
  );
}

/* Werkzeuge, die ein unbeaufsichtigter Lauf ohne Rückfrage nutzen darf.
   Dateiänderungen im Arbeitsordner erlaubt acceptEdits; alles andere wird abgelehnt. */
const ERLAUBT = [
  "Read",
  "Write",
  "Edit",
  "MultiEdit",
  "Glob",
  "Grep",
  "LS",
  "Task",
  "Agent",
  "TodoWrite",
  "TaskCreate",
  "TaskUpdate",
  "TaskList",
  "Bash(pdftotext *)",
  "Bash(pdfinfo *)",
  "Bash(pdftoppm *)",
  "Bash(pdfimages *)",
  "Bash(ocrmypdf *)",
  "Bash(tesseract *)",
  "Bash(shasum *)",
  "Bash(node App/dist/lerndashboard.mjs *)",
  "Bash(ls *)",
  "Bash(find *)",
  "Bash(wc *)",
  "Bash(file *)",
  "Bash(head *)",
  "Bash(tail *)",
  "Bash(grep *)",
  "Bash(sort *)",
  "Bash(date *)",
  "Bash(mkdir *)",
  "Bash(cp *)",
  "Bash(mv *)",
  "Bash(python3 *)",
  "Bash(pdflatex *)",
  "Bash(latexmk *)",
];

const ZUSATZ_SYSTEMPROMPT = `Du wurdest aus dem Lerndashboard gestartet und läufst unbeaufsichtigt (claude -p).
Arbeite strikt nach Prompts/Lernprogramm-Prompt.md (vollständig lesen). Stelle keine Rückfragen –
niemand kann antworten. Triff begründete Annahmen, markiere sie und trage offene Punkte in
modul.json → analyse.hinweise bzw. plan.strategie (Abschnitt „Annahmen“) ein. Führe eine Aufgabenliste
(TodoWrite), damit der Fortschritt im Dashboard sichtbar ist. Beende den Lauf mit einer kurzen
Zusammenfassung auf Deutsch.

Shell-Regeln für diesen Lauf (sonst blockiert die Rechteprüfung den Befehl):
- Zwischendateien und Hilfsskripte nur unter Module/<Modul>/Lernprogramm/.tmp/ – nie unter /tmp.
- Keine Einzeiler mit Variablen, $(…), Schleifen oder verschachtelten Anführungszeichen. Mehrschrittige
  Logik als Skriptdatei schreiben (Write) und mit „python3 <pfad>“ ausführen.
- Arbeitsverzeichnis ist der Wurzelordner (enthält CLAUDE.md und Module/); Pfade relativ dazu angeben.

Unterbrechungen: Der Lauf kann durch ein Nutzungslimit abbrechen und wird später fortgesetzt.
- Teilaufgaben (Subagenten) im Vordergrund starten – mehrere parallel in einer Nachricht, nicht im
  Hintergrund. Beende deinen Zug nie, während noch Teilaufgaben laufen.
- Jedes Zwischenergebnis sofort als Datei sichern (Lernprogramm/.tmp/, 01_Inventar/), damit eine
  Fortsetzung darauf aufbauen kann.`;

const laeufe = new Map<string, Lauf>(); // modulId → letzter Lauf
const prozesse = new Map<string, ChildProcess>();
const timer = new Map<string, NodeJS.Timeout>();
let melde: () => void = () => {};
export const setMelder = (f: () => void) => (melde = f);
export const alleLaeufe = () => [...laeufe.values()];
let nachErfolg: (modulId: string, auftrag: Auftrag, anweisung?: string) => void = () => {};
/** Wird nach jedem erfolgreich beendeten Lauf aufgerufen (z. B. Bezugsstand für „Aktualisieren“ sichern) */
export const setNachErfolg = (f: typeof nachErfolg) => (nachErfolg = f);

export const BEFEHL_WORT: Record<Auftrag, string> = { vorbereiten: "Vorbereiten", planen: "Planen", aktualisieren: "Aktualisieren" };

const MAX_VERSUCHE = 6;
/** Freitext des Nutzers für genau diesen Lauf – Regeln dazu im Prompt, Abschnitt „Zusatzanweisung“ */
export const ANWEISUNG_MAX = 4000;
const anweisungsBlock = (anweisung?: string) =>
  anweisung
    ? `\n\nZusatzanweisung des Nutzers für genau diesen Lauf (Prompt-Abschnitt 1.1 „Zusatzanweisung“ beachten):\n<<<\n${anweisung}\n>>>`
    : "";

const FORTSETZEN_PROMPT = (befehl: string, anweisung?: string) => `Fortsetzung: Der Auftrag „${befehl}“ wurde unterbrochen (Nutzungslimit oder Fehler).
Setze ihn genau dort fort, wo er stand. Prüfe zuerst, was bereits vorliegt (Lernprogramm/.tmp/,
01_Inventar/, 02_Analyse/, modul.json, Aufgabenliste), wiederhole nichts, was schon fertig ist,
und schließe den Auftrag vollständig ab. Teilaufgaben, deren Ergebnis fehlt oder unvollständig ist,
neu starten – im Vordergrund.${anweisungsBlock(anweisung)}`;

/** Lauf-Zustand je Modul auf Platte, damit Pausen und Sessions einen Server-Neustart überleben */
const zustandsDatei = (modulOrdner: string) => path.join(modulOrdner, PFADE.laeufe, "lauf.json");
function speichere(l: Lauf, modulOrdner: string) {
  try {
    fs.mkdirSync(path.dirname(zustandsDatei(modulOrdner)), { recursive: true });
    const { ereignisse, ...rest } = l;
    const tmp = zustandsDatei(modulOrdner) + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify({ ...rest, ereignisse: ereignisse.slice(-30) }, null, 2));
    fs.renameSync(tmp, zustandsDatei(modulOrdner));
  } catch {
    /* nicht kritisch */
  }
}

/** „You've hit your session limit · resets 12:30am (Europe/Berlin)“ → Zeitpunkt (lokale Zeit des Macs) */
export function resetZeit(text: string, jetzt = new Date()): number | null {
  const m = /resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(text);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ampm = m[3]?.toLowerCase();
  if (ampm === "pm" && h < 12) h += 12;
  if (ampm === "am" && h === 12) h = 0;
  const d = new Date(jetzt);
  d.setHours(h, min, 0, 0);
  // eben erst verstrichen (Limit kurz vor dem Reset) → heute; sonst ist morgen gemeint
  if (d.getTime() < jetzt.getTime() - 15 * 60_000) d.setDate(d.getDate() + 1);
  return d.getTime();
}
const istLimit = (t: string) => /(session|usage|rate|weekly)\s+limit|limit reached|hit your .*limit/i.test(t);

interface Kontext {
  root: string;
  modulOrdner: string;
  modell?: string;
}
const kontexte = new Map<string, Kontext>();

function planeFortsetzung(l: Lauf) {
  clearTimeout(timer.get(l.modul));
  if (l.status !== "pausiert" || !l.fortsetzen_um) return;
  const warte = Math.max(3000, l.fortsetzen_um - Date.now());
  // Höchstens 1 min am Stück warten: Timer laufen im Ruhezustand des Macs nicht weiter
  if (warte > 60_000) return void timer.set(l.modul, setTimeout(() => planeFortsetzung(l), 60_000));
  timer.set(
    l.modul,
    setTimeout(() => {
      const k = kontexte.get(l.modul);
      if (!k) return;
      try {
        laufFortsetzen(l.modul);
      } catch (e) {
        console.error("Automatisches Fortsetzen fehlgeschlagen:", e);
      }
    }, warte),
  );
}

/** Beim Serverstart: gespeicherte Läufe laden, Pausen wieder einplanen */
export function laeufeLaden(root: string, moduleDir: string, modell?: string) {
  let ids: string[] = [];
  try {
    ids = fs.readdirSync(moduleDir).filter((d) => !d.startsWith("."));
  } catch {
    return;
  }
  for (const id of ids) {
    const ordner = path.join(moduleDir, id);
    kontexte.set(id, { root, modulOrdner: ordner, modell });
    try {
      const l = JSON.parse(fs.readFileSync(zustandsDatei(ordner), "utf8")) as Lauf;
      if (l.status === "laeuft") l.status = "fehler"; // Server wurde während des Laufs beendet
      l.ereignisse = l.ereignisse ?? [];
      laeufe.set(id, l);
      planeFortsetzung(l);
    } catch {
      /* kein gespeicherter Lauf */
    }
  }
}

function kurz(s: unknown, n = 140): string {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

function werkzeugText(name: string, input: any, root: string): string {
  const rel = (p: unknown) => (typeof p === "string" ? path.relative(root, p) || p : "");
  switch (name) {
    case "Read":
      return `Liest ${rel(input?.file_path)}`;
    case "Write":
      return `Schreibt ${rel(input?.file_path)}`;
    case "Edit":
    case "MultiEdit":
      return `Bearbeitet ${rel(input?.file_path)}`;
    case "Glob":
      return `Sucht Dateien: ${kurz(input?.pattern, 80)}`;
    case "Grep":
      return `Durchsucht nach „${kurz(input?.pattern, 60)}“`;
    case "Bash":
      return `Führt aus: ${kurz(input?.command, 110)}`;
    case "Task":
    case "Agent":
      return `Startet Teilaufgabe: ${kurz(input?.description ?? input?.prompt, 100)}`;
    default:
      return `${name}`;
  }
}

export function laufStarten(opts: {
  root: string;
  modulId: string;
  modulOrdner: string;
  auftrag: Auftrag;
  modell?: string;
  anweisung?: string;
  fortsetzen?: { session_id?: string; versuch: number; start: number };
}): Lauf {
  if (!info.verfuegbar || !info.pfad) throw Object.assign(new Error("Claude Code ist nicht verfügbar"), { status: 501 });
  const alt = laeufe.get(opts.modulId);
  if (alt?.status === "laeuft" || prozesse.has(opts.modulId)) throw Object.assign(new Error("Für dieses Modul läuft bereits ein Auftrag (oder wird gerade beendet)"), { status: 409 });
  clearTimeout(timer.get(opts.modulId));
  kontexte.set(opts.modulId, { root: opts.root, modulOrdner: opts.modulOrdner, modell: opts.modell });

  const befehl = `${BEFEHL_WORT[opts.auftrag]} Module/${opts.modulId}`;
  const anweisung = opts.anweisung?.trim().slice(0, ANWEISUNG_MAX) || undefined;
  const f = opts.fortsetzen;
  const args = [
    "-p",
    f ? FORTSETZEN_PROMPT(befehl, anweisung) : befehl + anweisungsBlock(anweisung),
    ...(f?.session_id ? ["--resume", f.session_id] : []),
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    "acceptEdits",
    "--append-system-prompt",
    ZUSATZ_SYSTEMPROMPT,
    "--allowedTools",
    ...ERLAUBT,
  ];
  if (opts.modell) args.push("--model", opts.modell);

  const lauf: Lauf = {
    id: `${Date.now()}`,
    modul: opts.modulId,
    auftrag: opts.auftrag,
    start: f?.start ?? Date.now(),
    status: "laeuft",
    versuch: f ? f.versuch : 1,
    session_id: f?.session_id,
    ...(anweisung ? { anweisung } : {}),
    ereignisse: [
      ...(f && alt ? alt.ereignisse.slice(-40) : []),
      { zeit: Date.now(), art: "info", text: f ? `Fortgesetzt (Versuch ${f.versuch})${f.session_id ? "" : " – ohne alte Session, anhand der Zwischenergebnisse"}` : `Gestartet: ${befehl}${anweisung ? " (mit Zusatzanweisung)" : ""}` },
    ],
    todos: f ? alt?.todos : undefined,
  };
  laeufe.set(opts.modulId, lauf);
  speichere(lauf, opts.modulOrdner);

  const logDir = path.join(opts.modulOrdner, PFADE.laeufe);
  fs.mkdirSync(logDir, { recursive: true });
  const stempel = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const log = fs.createWriteStream(path.join(logDir, `${stempel}_${opts.auftrag}${f ? "_fortsetzung" : ""}.jsonl`));

  const kind = spawn(info.pfad, args, {
    cwd: opts.root,
    env: { ...process.env, PATH: suchPfad() },
    stdio: ["ignore", "pipe", "pipe"],
  });
  prozesse.set(opts.modulId, kind);

  const ereignis = (art: LaufEreignis["art"], text: string) => {
    lauf.ereignisse.push({ zeit: Date.now(), art, text });
    if (lauf.ereignisse.length > 400) lauf.ereignisse.splice(1, lauf.ereignisse.length - 400);
    melde();
  };

  let limitText: string | null = null;
  let puffer = "";
  kind.stdout!.on("data", (chunk: Buffer) => {
    log.write(chunk);
    puffer += chunk.toString("utf8");
    let nl: number;
    while ((nl = puffer.indexOf("\n")) !== -1) {
      const zeile = puffer.slice(0, nl).trim();
      puffer = puffer.slice(nl + 1);
      if (!zeile) continue;
      let m: any;
      try {
        m = JSON.parse(zeile);
      } catch {
        continue;
      }
      if (typeof m.session_id === "string" && m.session_id !== lauf.session_id) {
        lauf.session_id = m.session_id;
        speichere(lauf, opts.modulOrdner);
      }
      if (m.type === "system" && m.subtype === "init") {
        ereignis("info", `Modell: ${m.model ?? "?"}`);
      } else if (m.type === "assistant" && Array.isArray(m.message?.content)) {
        if (m.parent_tool_use_id) continue; // Teilaufgaben-Interna nicht einzeln anzeigen
        for (const c of m.message.content) {
          if (c.type === "text" && c.text?.trim()) {
            if (istLimit(c.text)) limitText = c.text;
            ereignis(istLimit(c.text) ? "fehler" : "text", kurz(c.text, 600));
          }
          if (c.type === "tool_use") {
            if (Array.isArray(c.input?.todos)) {
              lauf.todos = c.input.todos.map((t: any) => ({ text: kurz(t.content ?? t.activeForm ?? t.subject, 120), status: String(t.status ?? "pending") }));
              melde();
            } else if (c.name === "TaskCreate" && c.input?.subject) {
              lauf.todos = [...(lauf.todos ?? []), { text: kurz(c.input.subject, 120), status: "pending" }];
              melde();
            } else ereignis("werkzeug", werkzeugText(c.name, c.input, opts.root));
          }
        }
      } else if (m.type === "result") {
        const text = typeof m.result === "string" ? m.result : "";
        lauf.kosten_usd = typeof m.total_cost_usd === "number" ? m.total_cost_usd : lauf.kosten_usd;
        if (m.is_error && istLimit(text)) {
          limitText = text;
          // Mit erreichtem Limit kann der Prozess nichts mehr tun – sauber beenden
          setTimeout(() => kind.kill("SIGTERM"), 3000).unref();
        } else if (text) lauf.ergebnis = text;
        if (m.subtype && m.subtype !== "success") ereignis("fehler", `Lauf endete mit „${m.subtype}“`);
      }
    }
  });
  let stderr = "";
  kind.stderr!.on("data", (c: Buffer) => {
    stderr += c.toString("utf8");
    if (stderr.length > 8000) stderr = stderr.slice(-8000);
    if (istLimit(stderr)) limitText = limitText ?? kurz(stderr, 300);
  });
  kind.on("error", (e) => {
    lauf.status = "fehler";
    lauf.ende = Date.now();
    ereignis("fehler", e.message);
    speichere(lauf, opts.modulOrdner);
  });
  kind.on("close", (code, signal) => {
    log.end();
    if (prozesse.get(opts.modulId) === kind) prozesse.delete(opts.modulId);
    lauf.ende = Date.now();
    if (lauf.status === "abgebrochen") {
      ereignis("info", "Abgebrochen.");
    } else if (lauf.status === "pausiert" && !limitText) {
      // durch Server-Neustart unterbrochen – Zustand wurde bereits gesichert
    } else if (limitText) {
      // Nutzungslimit: pausieren und zur Reset-Zeit automatisch fortsetzen
      const reset = resetZeit(limitText);
      if ((lauf.versuch ?? 1) >= MAX_VERSUCHE) {
        lauf.status = "fehler";
        ereignis("fehler", `Nutzungslimit erreicht; nach ${MAX_VERSUCHE} Versuchen nicht mehr automatisch fortgesetzt.`);
      } else {
        lauf.status = "pausiert";
        lauf.limit = kurz(limitText, 200);
        lauf.fortsetzen_um = (reset ?? Date.now() + 30 * 60_000) + 2 * 60_000;
        ereignis("info", `Pausiert: Nutzungslimit erreicht. Geht automatisch um ${new Date(lauf.fortsetzen_um).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} weiter.`);
      }
    } else {
      lauf.status = signal ? "abgebrochen" : code === 0 ? "fertig" : "fehler";
      if (lauf.status === "fehler" && stderr.trim()) ereignis("fehler", kurz(stderr, 600));
      ereignis("info", lauf.status === "fertig" ? "Fertig." : `Beendet mit Code ${code}.`);
      if (lauf.status === "fertig") {
        try {
          nachErfolg(opts.modulId, opts.auftrag, anweisung);
        } catch (e) {
          console.error(e);
        }
      }
    }
    speichere(lauf, opts.modulOrdner);
    planeFortsetzung(lauf);
    melde();
  });
  melde();
  return lauf;
}

/** Unterbrochenen Lauf fortsetzen (manuell oder automatisch nach dem Limit-Reset) */
export function laufFortsetzen(modulId: string, modell?: string): Lauf {
  const alt = laeufe.get(modulId);
  const k = kontexte.get(modulId);
  if (!alt || !k) throw Object.assign(new Error("Kein unterbrochener Lauf für dieses Modul"), { status: 404 });
  if (alt.status === "laeuft") throw Object.assign(new Error("Der Lauf läuft bereits"), { status: 409 });
  return laufStarten({
    root: k.root,
    modulId,
    modulOrdner: k.modulOrdner,
    auftrag: alt.auftrag,
    modell: modell ?? k.modell,
    anweisung: alt.anweisung,
    fortsetzen: { session_id: alt.session_id, versuch: (alt.versuch ?? 1) + 1, start: alt.start },
  });
}

/** Pausierten oder fehlgeschlagenen Lauf verwerfen (kein automatisches Fortsetzen mehr) */
export function laufVerwerfen(modulId: string) {
  clearTimeout(timer.get(modulId));
  const l = laeufe.get(modulId);
  const k = kontexte.get(modulId);
  if (!l || l.status === "laeuft") return false;
  l.status = "abgebrochen";
  l.fortsetzen_um = undefined;
  if (k) speichere(l, k.modulOrdner);
  melde();
  return true;
}

export function laufAbbrechen(modulId: string) {
  const p = prozesse.get(modulId);
  const l = laeufe.get(modulId);
  if (!l) return false;
  clearTimeout(timer.get(modulId));
  l.status = "abgebrochen";
  l.fortsetzen_um = undefined;
  if (p) {
    p.kill("SIGTERM");
    setTimeout(() => p.kill("SIGKILL"), 5000).unref();
  } else {
    const k = kontexte.get(modulId);
    if (k) speichere(l, k.modulOrdner);
    melde();
  }
  return true;
}

/** Server wird beendet (Update/Neustart): laufende Läufe als pausiert sichern, nach dem Start geht es weiter */
export function alleAbbrechen() {
  for (const [id, p] of prozesse) {
    const l = laeufe.get(id);
    const k = kontexte.get(id);
    if (l && k) {
      l.status = "pausiert";
      l.fortsetzen_um = Date.now();
      speichere(l, k.modulOrdner);
    }
    p.kill("SIGTERM");
  }
}
