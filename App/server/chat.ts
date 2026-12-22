import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { claudeInfo, suchPfad } from "./claude";

export interface ChatDatei {
  pfad: string;
  label?: string;
  /** 1-basierte PDF-Seite, auf der Aufgabe bzw. Lösung beginnt */
  seite?: number;
}

const MAX_BILDER = 40;
const LANG = 30; // ab so vielen Seiten geht statt der ganzen PDF nur der Ausschnitt um die Aufgabe mit
const poppler = (befehl: string, args: string[]) =>
  new Promise<string | null>((ok) => execFile(befehl, args, { env: { ...process.env, PATH: suchPfad() }, timeout: 60000 }, (err, out) => ok(err ? null : String(out))));

interface Teil {
  /** z. B. „Aufgabe (ab Seite 212), Lösung (ab Seite 340): Skript.pdf“ */
  name: string;
  pfad: string;
  /** Seitenzahl der PDF; fehlt ohne Poppler und bei anderen Dateien */
  gesamt?: number;
  /** nur bei langen PDFs mit Seitenangabe: die Seiten, die mitgehen */
  seiten?: number[];
}

/**
 * Fasst die offenen Dateien je Datei zusammen (Aufgabe und Lösung liegen oft im selben Skript) und wählt bei langen
 * PDFs den Ausschnitt um die angegebenen Seiten: das ganze Skript (355 Seiten) ließ die API scheitern und Codex ewig lesen.
 */
async function teile(o: Runde): Promise<Teil[]> {
  const jePfad = new Map<string, ChatDatei[]>();
  for (const d of o.dateien) jePfad.set(d.pfad, [...(jePfad.get(d.pfad) ?? []), d]);
  const out: Teil[] = [];
  for (const [pfad, ds] of jePfad) {
    const labels = [...new Set(ds.map((d) => (d.label ?? "") + (d.label && d.seite ? ` (ab Seite ${d.seite})` : "")).filter(Boolean))].join(", ");
    const t: Teil = { name: `${labels ? `${labels}: ` : ""}${path.basename(pfad)}`, pfad };
    if (pfad.toLowerCase().endsWith(".pdf")) {
      const n = Number(/^Pages:\s+(\d+)/m.exec((await poppler("pdfinfo", [path.join(o.ordner, pfad)])) ?? "")?.[1]);
      if (n) t.gesamt = n;
      const ab = ds.map((d) => d.seite).filter((x): x is number => !!x);
      // eine Seite davor (Seitenangaben sind manchmal um eins daneben) und sechs danach
      if (n > LANG && ab.length) t.seiten = [...new Set(ab.flatMap((a) => Array.from({ length: 8 }, (_, k) => a - 1 + k)))].filter((x) => x >= 1 && x <= n).sort((a, b) => a - b);
    }
    out.push(t);
  }
  return out;
}

/** [3,4,5,9] → „3–5, 9“ */
function bereich(seiten: number[]): string {
  const out: string[] = [];
  for (let k = 0; k < seiten.length; ) {
    let e = k;
    while (seiten[e + 1] === seiten[e] + 1) e++;
    out.push(e > k ? `${seiten[k]}–${seiten[e]}` : `${seiten[k]}`);
    k = e + 1;
  }
  return out.join(", ");
}

/** Rendert die Seiten als PNG (pdftoppm aus Poppler) nach tmp; leer, wenn Poppler fehlt */
async function rendern(o: Runde, t: Teil, seiten: number[], tmp: string, nr: number): Promise<string[]> {
  for (let k = 0; k < seiten.length; ) {
    let e = k;
    while (seiten[e + 1] === seiten[e] + 1) e++;
    await poppler("pdftoppm", ["-r", "110", "-png", "-f", String(seiten[k]), "-l", String(seiten[e]), path.join(o.ordner, t.pfad), path.join(tmp, `d${nr}`)]);
    k = e + 1;
  }
  return (await fsp.readdir(tmp)).filter((f) => f.startsWith(`d${nr}-`)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((f) => path.join(tmp, f));
}

/**
 * Für Codex: PDF-Seiten vorab als Bilder anhängen – spart die Werkzeug-Runden zum Öffnen der PDF (gemessen ~22 s → ~8 s).
 * Ohne Poppler oder bei zu vielen Seiten liest Codex die Datei selbst.
 */
async function seitenBilder(o: Runde, tmp: string): Promise<{ bilder: string[]; zeilen: string[] }> {
  const bilder: string[] = [];
  const zeilen: string[] = [];
  for (const [i, t] of (await teile(o)).entries()) {
    const seiten = t.seiten ?? Array.from({ length: t.gesamt ?? 0 }, (_, k) => k + 1);
    const neu = seiten.length && bilder.length + seiten.length <= MAX_BILDER ? await rendern(o, t, seiten, tmp, i) : [];
    if (neu.length) {
      zeilen.push(`- ${t.name} (${t.pfad}) – angehängt als Bild ${bilder.length + 1}${neu.length > 1 ? `–${bilder.length + neu.length}` : ""}: ${t.seiten ? `Seiten ${bereich(seiten)} von ${t.gesamt}; nur wenn das nicht reicht, weitere Seiten selbst nachlesen` : "alle Seiten"}`);
      bilder.push(...neu);
    } else zeilen.push(`- ${t.name} (${t.pfad}) – nicht angehängt, bitte selbst lesen (PDF-Seiten als Bild ansehen${t.seiten ? `; relevant sind die Seiten ${bereich(seiten)}` : ""})`);
  }
  return { bilder, zeilen };
}

const ROLLE = "Du bist Tutor in einem Lern-Dashboard und erklärst Übungsaufgaben.";
const FORMAT = "Antworte auf Deutsch in Markdown, Formeln in LaTeX mit $…$ bzw. $$…$$.";

export interface ChatNachricht {
  von: string;
  text: string;
}
/** Wechselt man mitten im Gespräch den Weg (Codex ↔ API), kennt das neue Modell den Verlauf nur als Text */
const verlaufText = (v?: ChatNachricht[]) => (v?.length ? `Bisheriges Gespräch:\n${v.map((n) => `${n.von === "ich" ? "Frage" : "Antwort"}: ${n.text}`).join("\n\n")}\n\nNeue Frage:\n` : "");

const erstPrompt = (o: Runde, zeilen: string[], hinweis = "Für angehängte Bilder keine Werkzeuge benutzen. Bleib bei diesen Dateien.") => `${ROLLE}
Kontext sind diese Dateien (relativ zum aktuellen Ordner):
${zeilen.join("\n")}
${hinweis}
${FORMAT} Ändere keine Dateien, keine Datei-Zitate.

${verlaufText(o.verlauf)}${o.frage}`;

interface Runde {
  ordner: string;
  dateien: ChatDatei[];
  frage: string;
  thread?: string;
  verlauf?: ChatNachricht[];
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
async function claudeRunde(o: Runde): Promise<Antwort> {
  const info = claudeInfo();
  if (!info.verfuegbar || !info.pfad) throw Object.assign(new Error("Weder Codex noch Claude Code wurden gefunden. Für den Chat eines von beiden installieren und anmelden (Terminal: „codex login“ bzw. „claude“)."), { status: 404 });
  const args = ["-p", "--output-format", "json", "--allowedTools", "Read", "--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Task"];
  if (o.modell) args.push("--model", o.modell);
  if (o.thread) args.push("--resume", o.thread.slice(CLAUDE.length));
  const zeilen = (await teile(o)).map((t) => `- ${t.name} (${t.pfad})${t.seiten ? ` – relevant sind die Seiten ${bereich(t.seiten)} von ${t.gesamt}, lies nur diese` : ""}`);
  return lauf(info.pfad, args, o.thread ? o.frage : erstPrompt(o, zeilen, "Lies sie zuerst mit dem Read-Werkzeug. Bleib bei diesen Dateien."), o);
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
    const { bilder, zeilen } = await seitenBilder(o, tmp);
    // -i vor den übrigen Optionen: die Bilderliste ist variabel lang und würde sonst das „-“ schlucken
    return await lauf("codex", ["exec", ...bilder.flatMap((b) => ["-i", b]), "--json", "--skip-git-repo-check", "-s", "read-only", "-"], erstPrompt(o, zeilen), o);
  } catch (e: any) {
    if (e.code === "ENOENT") return claudeRunde(o);
    throw e;
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
}

/* ---------- Weg 2: OpenAI-API mit eigenem Schlüssel – Antwort kommt Wort für Wort ---------- */

export const API = "api:"; // Präfix der Thread-ID (= ID der letzten API-Antwort)
export const API_MODELLE = ["gpt-6.2-sol", "gpt-6.3-astra", "gpt-6.1-terra", "gpt-6-luna"];
const TEXT_ENDUNGEN = /\.(md|txt|tex|csv|json|py|m|log)$/i;

/** Schlüssel liegt neben einstellungen.json, nur für den Besitzer lesbar und von Git ausgenommen; der Browser bekommt ihn nie zurück */
const keyDatei = (root: string) => path.join(root, ".openai-key");
export const apiKeyLesen = (root: string) => fsp.readFile(keyDatei(root), "utf8").then((k) => k.trim(), () => "");
export async function apiKeySpeichern(root: string, key: string): Promise<void> {
  if (!key) return fsp.rm(keyDatei(root), { force: true });
  if (/\s/.test(key) || key.length > 400) throw Object.assign(new Error("Das sieht nicht nach einem API-Key aus."), { status: 400 });
  await fsp.writeFile(keyDatei(root), key + "\n", { mode: 0o600 });
  await fsp.chmod(keyDatei(root), 0o600); // mode greift nur beim Anlegen
}

/** Dateien als Anhang der ersten Nachricht: PDFs direkt, bei langen PDFs nur der Seitenausschnitt als Bilder, Textdateien als Text */
async function apiAnhang(o: Runde): Promise<unknown[]> {
  const out: unknown[] = [];
  let bytes = 0;
  const lesen = async (datei: string) => {
    const roh = await fsp.readFile(datei);
    if ((bytes += roh.length) > 30_000_000) throw Object.assign(new Error("Die Dateien sind zusammen zu groß für die API (über 30 MB)."), { status: 413 });
    return roh;
  };
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "lerndashboard-chat-"));
  try {
    for (const [i, t] of (await teile(o)).entries()) {
      const abs = path.join(o.ordner, t.pfad);
      if (t.seiten) {
        out.push({ type: "input_text", text: `Datei „${t.name}“ – Ausschnitt: Seiten ${bereich(t.seiten)} von ${t.gesamt}, je Seite ein Bild. Reicht der Ausschnitt nicht, sag, welche Seiten fehlen.` });
        for (const b of await rendern(o, t, t.seiten, tmp, i)) out.push({ type: "input_image", image_url: `data:image/png;base64,${(await lesen(b)).toString("base64")}` });
      } else if (t.pfad.toLowerCase().endsWith(".pdf")) {
        if ((t.gesamt ?? 0) > 150) throw Object.assign(new Error(`„${path.basename(t.pfad)}“ hat ${t.gesamt} Seiten und keine Seitenangabe – das ist zu viel für eine Chat-Anfrage.`), { status: 413 });
        out.push({ type: "input_file", filename: path.basename(t.pfad), file_data: `data:application/pdf;base64,${(await lesen(abs)).toString("base64")}` }, { type: "input_text", text: `Die Datei oben ist „${t.name}“.` });
      } else if (TEXT_ENDUNGEN.test(t.pfad)) out.push({ type: "input_text", text: `Datei „${t.name}“:\n${(await lesen(abs)).toString("utf8")}` });
    }
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
  return out;
}

/** Eine Runde über die Responses-API; `stueck` bekommt jedes Textstück sofort. Folgerunden hängen per previous_response_id an. */
export async function apiRunde(o: Runde & { key: string; schnell: boolean }, stueck: (text: string) => void): Promise<{ thread: string }> {
  // OPENAI_BASE_URL: übliche Variable für Proxys/Gateways; auch der Selbsttest nutzt sie
  const res = await fetch(`${process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"}/responses`, {
    method: "POST",
    signal: o.signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${o.key}` },
    body: JSON.stringify({
      model: o.modell,
      stream: true,
      instructions: `${ROLLE} Die angehängten Dateien sind der Kontext; bleib dabei. ${FORMAT}`, // wird nicht mit der Unterhaltung gespeichert, daher jede Runde
      ...(o.schnell ? { service_tier: "fast" } : {}),
      ...(o.thread ? { previous_response_id: o.thread.slice(API.length) } : {}),
      input: [{ role: "user", content: [...(o.thread ? [] : await apiAnhang(o)), { type: "input_text", text: (o.thread ? "" : verlaufText(o.verlauf)) + o.frage }] }],
    }),
  });
  if (!res.ok || !res.body) {
    const meldung = await res.json().then((j: any) => j?.error?.message, () => null);
    throw Object.assign(new Error(res.status === 401 ? "OpenAI lehnt den API-Key ab. Bitte in den Chat-Einstellungen prüfen." : `OpenAI: ${meldung ?? `HTTP ${res.status}`}`), { status: 502 });
  }
  let id = "";
  let rest = "";
  const dekoder = new TextDecoder();
  for await (const teil of res.body as unknown as AsyncIterable<Uint8Array>) {
    const zeilen = (rest + dekoder.decode(teil, { stream: true })).split("\n");
    rest = zeilen.pop() ?? "";
    for (const z of zeilen) {
      if (!z.startsWith("data:")) continue;
      let ev: any;
      try {
        ev = JSON.parse(z.slice(5));
      } catch {
        continue; // z. B. „[DONE]“
      }
      if (ev.type === "response.created") id = ev.response?.id ?? "";
      else if (ev.type === "response.output_text.delta") stueck(String(ev.delta ?? ""));
      else if (ev.type === "error" || ev.type === "response.failed") throw Object.assign(new Error(`OpenAI: ${ev.message ?? ev.error?.message ?? ev.response?.error?.message ?? ev.response?.incomplete_details?.reason ?? JSON.stringify(ev).slice(0, 400)}`), { status: 502 });
      else if (ev.type === "response.incomplete") throw Object.assign(new Error(`OpenAI hat die Antwort abgebrochen (${ev.response?.incomplete_details?.reason ?? "ohne Angabe"}).`), { status: 502 });
    }
  }
  if (!id) throw Object.assign(new Error("OpenAI hat keine Antwort geliefert."), { status: 502 });
  return { thread: API + id };
}
