import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { claudeInfo, suchPfad } from "./claude";

export interface ChatDatei {
  pfad: string;
  label?: string;
}

const MAX_BILDER = 40;

/**
 * PDF-Seiten vorab als Bilder rendern (pdftoppm aus Poppler) und direkt anhängen: spart Codex die Werkzeug-Runden
 * zum Öffnen der PDF (gemessen ~22 s → ~8 s). Ohne pdftoppm oder bei sehr langen PDFs liest Codex die Datei selbst.
 */
async function seitenBilder(ordner: string, dateien: ChatDatei[], tmp: string): Promise<{ bilder: string[]; zeilen: string[] }> {
  const bilder: string[] = [];
  const zeilen: string[] = [];
  for (const [i, d] of dateien.entries()) {
    const name = `${d.label ? `${d.label}: ` : ""}${d.pfad}`;
    let seiten: string[] = [];
    if (d.pfad.toLowerCase().endsWith(".pdf")) {
      await new Promise<void>((ok) => execFile("pdftoppm", ["-r", "110", "-png", path.join(ordner, d.pfad), path.join(tmp, `d${i}`)], { env: { ...process.env, PATH: suchPfad() }, timeout: 60000 }, () => ok()));
      seiten = (await fsp.readdir(tmp)).filter((f) => f.startsWith(`d${i}-`)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    }
    if (seiten.length && bilder.length + seiten.length <= MAX_BILDER) {
      zeilen.push(`- ${name} – angehängt als Bild ${bilder.length + 1}${seiten.length > 1 ? `–${bilder.length + seiten.length}` : ""} (eine Seite je Bild)`);
      bilder.push(...seiten.map((f) => path.join(tmp, f)));
    } else zeilen.push(`- ${name} – nicht angehängt, bitte selbst lesen (PDF-Seiten als Bild ansehen)`);
  }
  return { bilder, zeilen };
}

const erstPrompt = (zeilen: string[], frage: string, hinweis = "Angehängte Bilder sind der vollständige Inhalt der Datei; dafür keine Werkzeuge benutzen. Bleib bei diesen Dateien.") => `Du bist Tutor in einem Lern-Dashboard und erklärst Übungsaufgaben.
Kontext sind diese Dateien (relativ zum aktuellen Ordner):
${zeilen.join("\n")}
${hinweis}
Antworte auf Deutsch in Markdown, Formeln in LaTeX mit $…$ bzw. $$…$$. Ändere keine Dateien, keine Datei-Zitate.

${frage}`;

interface Runde {
  ordner: string;
  dateien: ChatDatei[];
  frage: string;
  thread?: string;
  modell?: string;
  signal: AbortSignal;
}
type Antwort = { antwort: string; thread: string };
const CLAUDE = "claude:"; // Präfix der Thread-ID, damit Folgerunden beim selben Programm landen

/** Startet codex bzw. claude, schickt den Prompt über stdin (nie als Argument: führendes „-“) und liest die JSON-Zeilen. */
function lauf(befehl: string, args: string[], eingabe: string, o: Runde): Promise<Antwort> {
  return new Promise<Antwort>((ok, nein) => {
    const kind = spawn(befehl, args, { cwd: o.ordner, env: { ...process.env, PATH: suchPfad() }, signal: o.signal, timeout: 10 * 60 * 1000 });
    let thread = o.thread ?? "";
    let antwort = "";
    let fehler = "";
    let rest = "";
    let stderr = "";
    const zeile = (z: string) => {
      if (!z.startsWith("{")) return;
      try {
        const ev = JSON.parse(z);
        if (ev.type === "thread.started") thread = ev.thread_id;
        else if (ev.type === "item.completed" && ev.item?.type === "agent_message") antwort = ev.item.text; // Codex: die letzte Nachricht ist die Antwort
        else if (ev.type === "error" || ev.type === "turn.failed") fehler = ev.message ?? ev.error?.message ?? fehler;
        else if (ev.type === "result") {
          // Claude Code (--output-format json)
          if (ev.is_error) fehler = String(ev.result ?? "Claude Code meldet einen Fehler.");
          else [antwort, thread] = [String(ev.result ?? ""), CLAUDE + ev.session_id];
        }
      } catch {
        /* keine JSON-Zeile (Warnung o. Ä.) */
      }
    };
    kind.stdout.on("data", (d) => {
      const zeilen = (rest + d).split("\n");
      rest = zeilen.pop() ?? "";
      zeilen.forEach(zeile);
    });
    kind.stderr.on("data", (d) => (stderr = (stderr + d).slice(-2000)));
    kind.on("error", (e: NodeJS.ErrnoException) => nein(Object.assign(new Error(e.message), { code: e.code, status: 500 })));
    kind.on("close", () => {
      zeile(rest);
      if (antwort && thread && !fehler) return ok({ antwort: antwort.replace(/:codex-file-citation\{path="([^"]*)"[^}]*\}/g, (_m, p) => path.basename(p)).trim(), thread });
      nein(Object.assign(new Error(fehler || stderr.trim().split("\n").pop() || "Keine Antwort erhalten."), { status: 502 }));
    });
    kind.stdin.end(eingabe);
  });
}

/** Ersatz ohne Codex: Claude Code headless, darf nur lesen (liest PDFs selbst). */
function claudeRunde(o: Runde): Promise<Antwort> {
  const info = claudeInfo();
  if (!info.verfuegbar || !info.pfad) throw Object.assign(new Error("Weder Codex noch Claude Code wurden gefunden. Für den Chat eines von beiden installieren und anmelden (Terminal: „codex login“ bzw. „claude“)."), { status: 404 });
  const args = ["-p", "--output-format", "json", "--allowedTools", "Read", "--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Task"];
  if (o.modell) args.push("--model", o.modell);
  if (o.thread) args.push("--resume", o.thread.slice(CLAUDE.length));
  const zeilen = o.dateien.map((d) => `- ${d.label ? `${d.label}: ` : ""}${d.pfad}`);
  return lauf(info.pfad, args, o.thread ? o.frage : erstPrompt(zeilen, o.frage, "Lies sie zuerst vollständig mit dem Read-Werkzeug. Bleib bei diesen Dateien."), o);
}

/**
 * Eine Chat-Runde im Modulordner. Bevorzugt die Codex-CLI (`codex exec`, mit dem ChatGPT-Konto angemeldet, nur lesende
 * Sandbox); ist Codex nicht installiert, antwortet Claude Code. Folgerunden setzen die Unterhaltung per Thread-ID fort.
 */
export async function chatRunde(o: Runde): Promise<Antwort> {
  if (o.thread?.startsWith(CLAUDE)) return claudeRunde(o);
  if (o.thread) return lauf("codex", ["exec", "resume", "--json", "--skip-git-repo-check", o.thread, "-"], o.frage, o);
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "lerndashboard-chat-"));
  try {
    const { bilder, zeilen } = await seitenBilder(o.ordner, o.dateien, tmp);
    // -i vor den übrigen Optionen: die Bilderliste ist variabel lang und würde sonst das „-“ schlucken
    return await lauf("codex", ["exec", ...bilder.flatMap((b) => ["-i", b]), "--json", "--skip-git-repo-check", "-s", "read-only", "-"], erstPrompt(zeilen, o.frage), o);
  } catch (e: any) {
    if (e.code === "ENOENT") return claudeRunde(o);
    throw e;
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
}
