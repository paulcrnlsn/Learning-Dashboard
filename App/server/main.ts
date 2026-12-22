import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { AppZustand, Auftrag, FortschrittOp } from "../shared/types";
import { alleEinheiten, aufgabeMitKey } from "../shared/logik";
import { dateibaum, scanAlles, scanModul, leseEinstellungen } from "./scan";
import { ankiReparieren, dateiHochladen, einstellungenSpeichern, fortschrittAendern, linksSpeichern, modulAnlegen, planungSpeichern } from "./schreiben";
import { ankiNormalisieren, ankiStapel } from "../shared/anki";
import os from "node:os";
import { API_MODELLE, apiKeyLesen, apiKeySpeichern, apiRunde, chatRunde } from "./chat";
import { alleAbbrechen, alleLaeufe, claudeInfo, claudeSuchen, laeufeLaden, laufAbbrechen, laufFortsetzen, laufStarten, laufVerwerfen, setMelder, setNachErfolg, ANWEISUNG_MAX } from "./claude";
import { aenderungenErmitteln, aenderungenSchreiben, planBasisSchreiben, startBasisSichern } from "./basis";
import { aktiverPlan } from "../shared/aenderungen";

import { VERSION } from "../shared/version";
const hier = path.dirname(fileURLToPath(import.meta.url));
// App/dist/lerndashboard.mjs  bzw.  App/server/main.ts  →  App/
const appDir = path.resolve(hier, "..");

/* ---------------- CLI ---------------- */

function argWert(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i !== -1 && args[i + 1]) return args[i + 1];
  const pre = args.find((a) => a.startsWith(name + "="));
  return pre?.slice(name.length + 1);
}

const args = process.argv.slice(2);
const befehl = args[0] && (!args[0].startsWith("-") || ["--version", "--help"].includes(args[0])) ? args[0] : "serve";
const root = path.resolve(argWert(args, "--root") ?? process.env.LERNDASHBOARD_ROOT ?? path.resolve(appDir, ".."));
const moduleDir = path.join(root, "Module");

if (befehl === "validate") await validieren(args.slice(1).filter((a) => !a.startsWith("--") && a !== argWert(args, "--root")));
else if (befehl === "anki") await ankiBefehl(args.slice(1).filter((a) => !a.startsWith("--") && a !== argWert(args, "--root")));
else if (befehl === "serve") await starten();
else if (befehl === "version" || befehl === "--version") console.log(VERSION);
else if (befehl === "help" || befehl === "--help") hilfe();
else {
  console.error(`Unbekannter Befehl "${befehl}".`);
  hilfe();
  process.exit(2);
}

function hilfe() {
  console.log(`Lerndashboard ${VERSION}

  node App/dist/lerndashboard.mjs serve [--port 4747] [--open] [--root <Ordner>]
  node App/dist/lerndashboard.mjs validate [Modulname|Modulpfad ...]
  node App/dist/lerndashboard.mjs anki [Modulname|Modulpfad ...]   Anki-Deck modulsicher machen

  Standard-Wurzel: Ordner über App/ (enthält Module/).`);
}

async function ankiBefehl(ziele: string[]) {
  const ids = (ziele.length ? ziele.map((t) => t.replace(/\/$/, "").split("/").pop()!) : fs.readdirSync(moduleDir)).filter((id) =>
    fs.existsSync(path.join(moduleDir, id, "Lernprogramm", "05_Anki", "deck.txt")),
  );
  if (!ids.length) {
    console.error("Kein Anki-Deck gefunden (Lernprogramm/05_Anki/deck.txt).");
    process.exit(ziele.length ? 2 : 0);
  }
  let fehler = 0;
  for (const id of ids) {
    const r = await ankiReparieren(path.join(moduleDir, id), id);
    fehler += r.doppelt.length;
    console.log(`${r.doppelt.length ? "✗" : "✓"} ${id}: ${r.karten} Karten, ${r.geaendert ? `angepasst (${r.ohnePraefix} IDs mit Präfix versehen, Stapel ${ankiStapel(id)}), alte Fassung in 99_Archiv` : "schon in Ordnung"}`);
    if (r.doppelt.length) console.log(`   FEHLER doppelte Karten-IDs: ${r.doppelt.join(", ")}`);
  }
  process.exit(fehler ? 1 : 0);
}

async function validieren(ziele: string[]) {
  const z = await scanAlles(root, moduleDir);
  let module = z.module;
  if (ziele.length) {
    module = z.module.filter((m) => ziele.some((t) => path.resolve(t) === m.ordner || t.replace(/\/$/, "").split("/").pop() === m.id));
    if (!module.length) {
      console.error(`Kein passendes Modul unter ${moduleDir} gefunden (${ziele.join(", ")}).`);
      process.exit(2);
    }
  }
  let fehler = 0;
  for (const m of module) {
    const f = m.probleme.filter((p) => p.schwere === "fehler");
    const w = m.probleme.filter((p) => p.schwere === "warnung");
    fehler += f.length;
    const plan = m.plaene.map((p) => `${p.id} (${p.einheiten.length} Einheiten)`).join(", ") || "keine Pläne";
    console.log(`\n${f.length ? "✗" : "✓"} ${m.id} — ${m.modul ? "modul.json ok" : "keine modul.json"}; ${plan}`);
    for (const p of [...f, ...w]) console.log(`   ${p.schwere === "fehler" ? "FEHLER " : "Warnung"}  ${p.datei}${p.pfad ? " " + p.pfad : ""}: ${p.meldung}`);
  }
  console.log(fehler ? `\n${fehler} Fehler.` : "\nAlles gültig.");
  process.exit(fehler ? 1 : 0);
}

/* ---------------- Server ---------------- */

async function starten() {
  const port = Number(argWert(args, "--port") ?? process.env.LERNDASHBOARD_PORT ?? process.env.PORT ?? 4747);
  const host = "127.0.0.1";
  const clientDir = path.join(appDir, "dist", "client");
  const url = `http://localhost:${port}`;

  await claudeSuchen((await leseEinstellungen(root)).claude.pfad || undefined);
  const scan = async (): Promise<AppZustand> => ({ ...(await scanAlles(root, moduleDir)), claude: claudeInfo(), laeufe: [] });
  let zustand: AppZustand = await scan();
  let stand = 1;
  const clients = new Set<http.ServerResponse>();
  const senden_alle = (ev: string, daten: string) => {
    for (const c of clients) c.write(`event: ${ev}\ndata: ${daten}\n\n`);
  };
  let laufTimer: NodeJS.Timeout | null = null;
  setMelder(() => {
    if (laufTimer) return;
    laufTimer = setTimeout(() => {
      laufTimer = null;
      senden_alle("laeufe", JSON.stringify(alleLaeufe()));
    }, 250);
  });
  laeufeLaden(root, moduleDir, zustand.einstellungen.claude.modell || undefined);
  setNachErfolg((modulId, auftrag, anweisung) => {
    if (auftrag === "vorbereiten") return;
    planBasisSchreiben(moduleDir, modulId, !!anweisung).catch((e) => console.error("Bezugsstand nicht gespeichert:", e));
  });
  // Sicherheitsnetz: ein einzelner fehlerhafter Request darf den Dienst nicht beenden
  process.on("unhandledRejection", (e) => console.error("Unbehandelter Fehler:", e));
  process.on("SIGINT", () => (alleAbbrechen(), process.exit(0)));
  process.on("SIGTERM", () => (alleAbbrechen(), process.exit(0)));

  // ---- Ordner beobachten (FSEvents auf macOS) ----
  let timer: NodeJS.Timeout | null = null;
  const neuScannen = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        zustand = await scan();
        stand++;
        senden_alle("zustand", String(stand));
      } catch (e) {
        console.error("Scan fehlgeschlagen:", e);
      }
    }, 180);
  };
  try {
    fs.watch(moduleDir, { recursive: true }, (_ev, datei) => {
      const d = String(datei ?? "");
      if (/(^|\/)\.[^/]*\.tmp$/.test(d) || d.endsWith(".DS_Store") || (d.includes("/00_Status/laeufe") && !d.endsWith("plan_basis.json"))) return;
      neuScannen();
    });
  } catch (e) {
    console.warn("Dateibeobachtung nicht verfügbar, Fallback auf 3-s-Polling:", (e as Error).message);
    setInterval(neuScannen, 3000);
  }
  try {
    fs.watch(root, (_ev, datei) => String(datei ?? "") === "einstellungen.json" && neuScannen());
  } catch {
    /* egal */
  }
  setInterval(() => {
    for (const c of clients) c.write(`: ping\n\n`);
  }, 25000);

  const modulOrdner = (id: unknown): string => {
    if (typeof id !== "string" || !id || id.includes("/") || id.includes("\\") || id.startsWith(".")) throw httpFehler(400, "ungültiges Modul");
    const o = path.join(moduleDir, id);
    if (!fs.existsSync(o)) throw httpFehler(404, "Modul nicht gefunden");
    return o;
  };
  const sichererPfad = (basis: string, rel: unknown): string => {
    if (typeof rel !== "string" || !rel) throw httpFehler(400, "Pfad fehlt");
    const abs = path.resolve(basis, rel);
    if (abs !== basis && !abs.startsWith(basis + path.sep)) throw httpFehler(403, "Pfad außerhalb des Modulordners");
    return abs;
  };

  const server = http.createServer(async (req, res) => {
    try {
      // Schutz gegen DNS-Rebinding und fremde Webseiten
      const hostHeader = (req.headers.host ?? "").split(":")[0];
      if (!["localhost", "127.0.0.1", "[::1]"].includes(hostHeader)) return senden(res, 403, { fehler: "Host nicht erlaubt" });
      if (req.method !== "GET" && req.method !== "HEAD") {
        const origin = req.headers.origin;
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return senden(res, 403, { fehler: "Origin nicht erlaubt" });
      }

      const u = new URL(req.url ?? "/", url);
      const p = u.pathname;

      if (p === "/api/zustand" && req.method === "GET") return senden(res, 200, { ...zustand, version: VERSION, claude: claudeInfo(), laeufe: alleLaeufe(), stand });
      if (p === "/api/version" && req.method === "GET") return senden(res, 200, { version: VERSION, pid: process.pid, root, dienst: process.env.LERNDASHBOARD_DIENST === "1" });

      if (p === "/api/chat/key" && req.method === "GET") return senden(res, 200, { hinterlegt: !!(await apiKeyLesen(root)), modelle: API_MODELLE });

      if (p === "/api/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
        res.write(`event: zustand\ndata: ${stand}\n\n`);
        clients.add(res);
        req.on("close", () => clients.delete(res));
        return;
      }

      if (p === "/api/baum" && req.method === "GET") {
        const o = modulOrdner(u.searchParams.get("modul"));
        return senden(res, 200, await dateibaum(o));
      }

      if (p.startsWith("/datei/") && (req.method === "GET" || req.method === "HEAD")) {
        const teile = p.slice("/datei/".length).split("/").map(decodeURIComponent);
        const o = modulOrdner(teile.shift());
        return await dateiSenden(req, res, sichererPfad(o, teile.join("/")), "no-cache", true);
      }

      if (p === "/api/kalender.ics" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-cache" });
        return res.end(ics(zustand, u.searchParams.get("modul")));
      }

      // Anki-Deck immer modulsicher ausliefern – auch wenn deck.txt selbst (noch) nicht normalisiert ist
      if (p === "/api/anki" && req.method === "GET") {
        const o = modulOrdner(u.searchParams.get("modul"));
        const id = path.basename(o);
        const roh = await fsp.readFile(path.join(o, "Lernprogramm", "05_Anki", "deck.txt"), "utf8").catch(() => {
          throw httpFehler(404, "Kein Anki-Deck in diesem Kurs");
        });
        const name = `${id}-Anki.txt`;
        res.writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
          "Cache-Control": "no-store",
        });
        return res.end(ankiNormalisieren(roh, id).text);
      }

      if (p === "/api/aenderungen" && req.method === "GET") {
        const o = modulOrdner(u.searchParams.get("modul"));
        const mz = zustand.module.find((x) => x.ordner === o);
        return senden(res, 200, mz ? await aenderungenErmitteln(o, mz) : null);
      }

      if (p === "/api/hochladen" && req.method === "PUT") {
        const o = modulOrdner(u.searchParams.get("modul"));
        const pfad = await dateiHochladen(o, String(u.searchParams.get("pfad") ?? ""), req);
        return senden(res, 200, { ok: true, pfad });
      }

      if (req.method === "POST" || req.method === "PUT") {
        const body = await jsonBody(req);
        const meldeZustand = () => {
          stand++;
          senden_alle("zustand", String(stand));
        };
        if (p === "/api/fortschritt") {
          const o = modulOrdner(body.modul);
          const ops: FortschrittOp[] = Array.isArray(body.ops) ? body.ops : [body.op];
          const f = await fortschrittAendern(o, ops);
          const idx = zustand.module.findIndex((m) => m.ordner === o);
          if (idx !== -1) zustand.module[idx] = { ...zustand.module[idx], fortschritt: f };
          meldeZustand();
          return senden(res, 200, { ok: true, fortschritt: f });
        }
        if (p === "/api/planung") {
          const o = modulOrdner(body.modul);
          const pl = await planungSpeichern(o, body.planung);
          const idx = zustand.module.findIndex((m) => m.ordner === o);
          if (idx !== -1) zustand.module[idx] = { ...zustand.module[idx], planung: pl };
          meldeZustand();
          return senden(res, 200, { ok: true, planung: pl });
        }
        if (p === "/api/links") {
          const o = modulOrdner(body.modul);
          const r = await linksSpeichern(o, { links: body.links, formelblatt: body.formelblatt });
          const idx = zustand.module.findIndex((m) => m.ordner === o);
          if (idx !== -1) zustand.module[idx] = await scanModul(moduleDir, path.basename(o));
          meldeZustand();
          return senden(res, 200, { ok: true, ...r });
        }
        if (p === "/api/anki-oeffnen") {
          // Normalisierte Kopie in einen temporären Ordner schreiben und mit Anki öffnen → Import-Dialog
          const o = modulOrdner(body.modul);
          const id = path.basename(o);
          if (process.platform !== "darwin") throw httpFehler(501, "nur macOS");
          const roh = await fsp.readFile(path.join(o, "Lernprogramm", "05_Anki", "deck.txt"), "utf8").catch(() => {
            throw httpFehler(404, "Kein Anki-Deck in diesem Kurs");
          });
          const dir = path.join(os.tmpdir(), "Lerndashboard-Anki");
          await fsp.mkdir(dir, { recursive: true });
          const datei = path.join(dir, `${id.replace(/[^\p{L}\p{N}._-]+/gu, "_")}-Anki.txt`);
          await fsp.writeFile(datei, ankiNormalisieren(roh, id).text, "utf8");
          await new Promise<void>((ok, nein) =>
            execFile("open", ["-a", "Anki", datei], (err) => (err ? nein(httpFehler(404, "Anki wurde nicht gefunden. Lade die Datei herunter und importiere sie in Anki über Datei → Importieren.")) : ok())),
          );
          return senden(res, 200, { ok: true });
        }
        if (p === "/api/einstellungen") {
          const vorher = zustand.einstellungen.claude.pfad ?? "";
          zustand.einstellungen = await einstellungenSpeichern(root, body.einstellungen);
          if ((zustand.einstellungen.claude.pfad ?? "") !== vorher) await claudeSuchen(zustand.einstellungen.claude.pfad || undefined);
          meldeZustand();
          return senden(res, 200, { ok: true, einstellungen: zustand.einstellungen });
        }
        if (p === "/api/modul") {
          const name = await modulAnlegen(moduleDir, String(body.name ?? ""));
          zustand = await scan();
          meldeZustand();
          return senden(res, 200, { ok: true, id: name });
        }
        if (p === "/api/chat") {
          const o = modulOrdner(body.modul);
          const dateien = (Array.isArray(body.dateien) ? body.dateien : []).slice(0, 8).map((d: any) => {
            const abs = sichererPfad(o, d?.pfad);
            if (!fs.existsSync(abs)) throw httpFehler(404, `Datei nicht gefunden: ${d.pfad}`);
            return { pfad: path.relative(o, abs), label: typeof d.label === "string" ? d.label.replace(/\s+/g, " ").slice(0, 60) : undefined, seite: Number.isInteger(d.seite) && d.seite > 0 ? (d.seite as number) : undefined };
          });
          const frage = String(body.frage ?? "").trim();
          if (!frage || frage.length > 20000) throw httpFehler(400, "Frage fehlt oder ist zu lang");
          const thread = body.thread == null ? undefined : String(body.thread);
          const perApi = body.weg === "api";
          if (thread !== undefined && !(perApi ? /^api:resp_[\w-]{1,200}$/ : /^(claude:)?[0-9a-f-]{36}$/i).test(thread)) throw httpFehler(400, "ungültige Unterhaltung");
          if (!thread && !dateien.length) throw httpFehler(400, "Dateien fehlen");
          const verlauf = (Array.isArray(body.verlauf) ? body.verlauf : []).slice(-40).map((n: any) => ({ von: String(n?.von), text: String(n?.text ?? "").slice(0, 20000) }));
          const ab = new AbortController();
          res.on("close", () => ab.abort()); // Tab geschlossen → Codex bzw. API-Anfrage beenden
          if (!perApi) return senden(res, 200, await chatRunde({ ordner: o, dateien, frage, thread, verlauf, modell: zustand.einstellungen.claude.modell || undefined, signal: ab.signal }));
          const key = await apiKeyLesen(root);
          if (!key) throw httpFehler(400, "Kein OpenAI-API-Key hinterlegt. Bitte in den Chat-Einstellungen (Zahnrad neben „Senden“) eintragen.");
          const modell = API_MODELLE.includes(body.modell) ? body.modell : API_MODELLE[0];
          // Antwort als JSON-Zeilen: {delta} je Textstück, am Ende {thread} oder {fehler}
          res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" });
          const zeile = (z: object) => res.write(JSON.stringify(z) + "\n");
          try {
            zeile(await apiRunde({ ordner: o, dateien, frage, thread, verlauf, modell, key, schnell: body.schnell === true, signal: ab.signal }, (delta) => zeile({ delta })));
          } catch (e: any) {
            if (!ab.signal.aborted) {
              console.error(`${new Date().toISOString()} Chat über API (${modell}${body.schnell === true ? ", Fast Mode" : ""}, ${dateien.map((d: { pfad: string }) => d.pfad).join(" + ") || "Folgefrage"}):`, e.message ?? e); // zur Fehlersuche; nie der Key
              zeile({ fehler: e.message ?? String(e) });
            }
          }
          return res.end();
        }
        if (p === "/api/chat/key") {
          await apiKeySpeichern(root, String(body.key ?? "").trim());
          return senden(res, 200, { hinterlegt: !!(await apiKeyLesen(root)) });
        }
        if (p === "/api/claude/start") {
          const o = modulOrdner(body.modul);
          // Claude Code erst nach dem Dashboard installiert? Dann jetzt noch einmal suchen statt abzulehnen
          if (!claudeInfo().verfuegbar) await claudeSuchen(zustand.einstellungen.claude.pfad || undefined);
          const mz = zustand.module.find((x) => x.ordner === o);
          let auftrag: Auftrag = body.auftrag === "planen" || body.auftrag === "aktualisieren" ? body.auftrag : "vorbereiten";
          if (auftrag === "aktualisieren" && (!mz || !aktiverPlan(mz))) auftrag = "planen"; // ohne Plan gibt es nichts zu aktualisieren
          if (auftrag !== "vorbereiten" && mz) {
            await startBasisSichern(o, mz);
            // Auch „Komplett neu planen“ bekommt die Änderungsliste – der bisherige Plan ist dort Ausgangsmaterial
            if (aktiverPlan(mz)) await aenderungenSchreiben(o, mz);
          }
          const anweisung = typeof body.anweisung === "string" && body.anweisung.trim() ? body.anweisung.trim().slice(0, ANWEISUNG_MAX) : undefined;
          const lauf = laufStarten({ root, modulId: path.basename(o), modulOrdner: o, auftrag, anweisung, modell: zustand.einstellungen.claude.modell || undefined });
          return senden(res, 200, { ok: true, lauf });
        }
        if (p === "/api/claude/fortsetzen") {
          const o = modulOrdner(body.modul);
          return senden(res, 200, { ok: true, lauf: laufFortsetzen(path.basename(o), zustand.einstellungen.claude.modell || undefined) });
        }
        if (p === "/api/claude/verwerfen") {
          return senden(res, 200, { ok: laufVerwerfen(String(body.modul ?? "")) });
        }
        if (p === "/api/claude/stopp") {
          return senden(res, 200, { ok: laufAbbrechen(String(body.modul ?? "")) });
        }
        if (p === "/api/claude/suchen") {
          const info = await claudeSuchen(zustand.einstellungen.claude.pfad || undefined);
          meldeZustand();
          return senden(res, 200, info);
        }
        if (p === "/api/oeffnen") {
          const o = modulOrdner(body.modul);
          const abs = body.pfad ? sichererPfad(o, body.pfad) : o;
          if (!fs.existsSync(abs)) throw httpFehler(404, "Datei nicht gefunden");
          if (process.platform !== "darwin") throw httpFehler(501, "Öffnen in Apps geht nur auf macOS");
          const mit = String(body.mit ?? "standard");
          const a = mit === "vorschau" ? ["-a", "Preview", abs] : mit === "finder" ? ["-R", abs] : [abs];
          await new Promise<void>((ok, nein) => execFile("open", a, (err) => (err ? nein(httpFehler(500, err.message)) : ok())));
          return senden(res, 200, { ok: true });
        }
        if (p === "/api/module-oeffnen") {
          if (process.platform !== "darwin") throw httpFehler(501, "nur macOS");
          execFile("open", [moduleDir]);
          return senden(res, 200, { ok: true });
        }
        if (p === "/api/beenden") {
          senden(res, 200, { ok: true });
          alleAbbrechen();
          setTimeout(() => {
            if (process.env.LERNDASHBOARD_DIENST === "1") {
              // Als Hintergrunddienst: über das Dienst-Skript abmelden, sonst startet launchd neu
              execFile("/bin/bash", [path.join(appDir, "scripts", "dienst.sh"), "stop"], () => process.exit(0));
            } else process.exit(0);
          }, 200);
          return;
        }
        if (p === "/api/neustart") {
          // Nur als launchd-Dienst: Exit-Code ≠ 0 → KeepAlive startet den Server mit dem aktuellen Build neu
          if (process.env.LERNDASHBOARD_DIENST !== "1") throw httpFehler(409, "Läuft nicht als Hintergrunddienst – bitte „Lerndashboard starten.command“ ausführen.");
          senden(res, 200, { ok: true });
          alleAbbrechen();
          setTimeout(() => process.exit(75), 300);
          return;
        }
        if (p === "/api/url-oeffnen") {
          const ziel = String(body.url ?? "");
          if (!/^https:\/\/claude\.ai\//.test(ziel)) throw httpFehler(400, "Nur claude.ai-Adressen");
          if (process.platform !== "darwin") throw httpFehler(501, "nur macOS");
          execFile("open", [ziel]);
          return senden(res, 200, { ok: true });
        }
      }

      if (p.startsWith("/api/")) return senden(res, 404, { fehler: "unbekannter Endpunkt" });

      // ---- statisches Frontend ----
      if (!fs.existsSync(clientDir)) {
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Frontend nicht gebaut. Im Ordner App: pnpm install && pnpm build (oder im Dev-Modus: pnpm dev → http://localhost:5173)");
      }
      let datei = sichererPfadStatic(clientDir, p);
      if (!datei || !fs.existsSync(datei) || fs.statSync(datei).isDirectory()) {
        if (p.startsWith("/pdfjs/") || p.startsWith("/assets/")) return senden(res, 404, { fehler: "nicht gefunden" });
        datei = path.join(clientDir, "index.html");
      }
      return await dateiSenden(req, res, datei, p.startsWith("/assets/") ? "public, max-age=31536000, immutable" : p.startsWith("/pdfjs/") ? "public, max-age=604800" : "no-cache");
    } catch (e: any) {
      const status = e.status ?? 500;
      if (status === 500) console.error(e);
      if (!res.headersSent) senden(res, status, { fehler: e.message ?? String(e) });
      else res.end();
    }
  });

  server.on("error", (e: any) => {
    if (e.code === "EADDRINUSE") {
      console.log(`Port ${port} ist belegt – läuft das Dashboard schon? → ${url}`);
      if (args.includes("--open") && process.platform === "darwin") execFile("open", [url]);
      process.exit(0);
    }
    throw e;
  });
  server.listen(port, host, () => {
    console.log(`Lerndashboard ${VERSION} läuft: ${url}`);
    console.log(`Wurzel: ${root}`);
    console.log(`Module: ${zustand.module.map((m) => m.id).join(", ") || "(noch keine)"}`);
    if (args.includes("--open") && process.platform === "darwin") execFile("open", [url]);
  });
}

/* ---------------- Hilfsfunktionen ---------------- */

function httpFehler(status: number, meldung: string) {
  const e: any = new Error(meldung);
  e.status = status;
  return e;
}

function senden(res: http.ServerResponse, status: number, daten: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(daten));
}

async function jsonBody(req: http.IncomingMessage): Promise<any> {
  const teile: Buffer[] = [];
  let laenge = 0;
  for await (const c of req) {
    laenge += c.length;
    if (laenge > 4_000_000) throw httpFehler(413, "Anfrage zu groß");
    teile.push(c);
  }
  if (!laenge) return {};
  try {
    return JSON.parse(Buffer.concat(teile).toString("utf8"));
  } catch {
    throw httpFehler(400, "ungültiges JSON");
  }
}

function sichererPfadStatic(basis: string, p: string): string | null {
  const abs = path.resolve(basis, "." + decodeURIComponent(p));
  return abs.startsWith(basis) ? abs : null;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".tex": "text/plain; charset=utf-8",
  ".csv": "text/plain; charset=utf-8",
  ".py": "text/plain; charset=utf-8",
  ".m": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
};

/** @param material Datei aus dem Kursmaterial: HTML/SVG darin dürfen kein Skript im Ursprung des Dashboards ausführen (sonst Zugriff auf die API) */
async function dateiSenden(req: http.IncomingMessage, res: http.ServerResponse, abs: string, cache = "no-cache", material = false) {
  let st: fs.Stats;
  try {
    st = await fsp.stat(abs);
  } catch {
    throw httpFehler(404, "Datei nicht gefunden");
  }
  if (!st.isFile()) throw httpFehler(400, "Keine Datei");
  const typ = MIME[path.extname(abs).toLowerCase()] ?? "application/octet-stream";
  const headers: Record<string, string | number> = {
    "Content-Type": typ,
    "Accept-Ranges": "bytes",
    "Cache-Control": cache,
    "Last-Modified": st.mtime.toUTCString(),
    "X-Mtime": String(st.mtimeMs),
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(path.basename(abs))}`,
    ...(material && /html|svg|xml/.test(typ) ? { "Content-Security-Policy": "sandbox" } : {}),
  };
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      let start = m[1] ? Number(m[1]) : st.size - Number(m[2]);
      let ende = m[1] && m[2] ? Number(m[2]) : st.size - 1;
      if (!m[1]) ende = st.size - 1;
      start = Math.max(0, start);
      ende = Math.min(st.size - 1, ende);
      if (start > ende) {
        res.writeHead(416, { "Content-Range": `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${ende}/${st.size}`, "Content-Length": ende - start + 1 });
      if (req.method === "HEAD") return res.end();
      return void fs.createReadStream(abs, { start, end: ende }).on("error", () => res.destroy()).pipe(res);
    }
  }
  res.writeHead(200, { ...headers, "Content-Length": st.size });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(abs).on("error", () => res.destroy()).pipe(res);
}

/* ---------------- iCalendar-Feed ---------------- */

function icsText(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
function icsFalten(zeile: string) {
  // RFC 5545: max. 75 Oktette pro Zeile
  const out: string[] = [];
  let rest = zeile;
  while (Buffer.byteLength(rest) > 74) {
    let n = 74;
    while (Buffer.byteLength(rest.slice(0, n)) > 74) n--;
    out.push(rest.slice(0, n));
    rest = " " + rest.slice(n);
  }
  out.push(rest);
  return out.join("\r\n");
}

function ics(z: AppZustand, nurModul: string | null): string {
  const module = (nurModul ? z.module.filter((m) => m.id === nurModul) : z.module).filter((m) => !m.fortschritt.abgeschlossen);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const L: string[] = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lerndashboard//DE", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Lernplan", "X-PUBLISHED-TTL:PT1H"];
  const d8 = (iso: string) => iso.replace(/-/g, "");
  const naechsterTag = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return dt.toISOString().slice(0, 10);
  };
  const zeitpunkt = (iso: string, hhmm: string, plusMin = 0) => {
    const [y, m, d] = iso.split("-").map(Number);
    const [h, mi] = hhmm.split(":").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, h, mi + plusMin));
    return dt.toISOString().slice(0, 16).replace(/[-:]/g, "") + "00"; // floating local time
  };
  for (const info of alleEinheiten(module)) {
    const e = info.einheit;
    const fertig = info.erledigt === info.gesamt;
    const beschr = aufgabeMitKey(info)
      .filter((x) => x.aufgabe)
      .map((x) => `${info.modulTitel}: ${x.aufgabe!.titel}${x.aufgabe!.dauer_min ? ` (${x.aufgabe!.dauer_min} min)` : ""}`)
      .join("\n");
    L.push("BEGIN:VEVENT", `UID:${info.modulId}-${info.plan.id}-${e.id}@lerndashboard`.replace(/\s/g, "_"), `DTSTAMP:${stamp}`);
    if (e.uhrzeit) {
      L.push(`DTSTART:${zeitpunkt(info.datum, e.uhrzeit)}`, `DTEND:${zeitpunkt(info.datum, e.uhrzeit, info.minutenGeplant || 60)}`);
    } else {
      L.push(`DTSTART;VALUE=DATE:${d8(info.datum)}`, `DTEND;VALUE=DATE:${d8(naechsterTag(info.datum))}`, "TRANSP:TRANSPARENT");
    }
    L.push(icsFalten(`SUMMARY:${icsText(`${fertig ? "✓ " : ""}${info.modulTitel} · ${e.titel}`)}`));
    if (beschr) L.push(icsFalten(`DESCRIPTION:${icsText(beschr)}`));
    L.push("END:VEVENT");
  }
  for (const m of module) {
    for (const t of m.modul?.termine ?? []) {
      L.push("BEGIN:VEVENT", `UID:${m.id}-termin-${t.id}@lerndashboard`.replace(/\s/g, "_"), `DTSTAMP:${stamp}`);
      if (t.uhrzeit) L.push(`DTSTART:${zeitpunkt(t.datum, t.uhrzeit)}`, `DTEND:${zeitpunkt(t.datum, t.uhrzeit, t.dauer_min ?? 90)}`);
      else L.push(`DTSTART;VALUE=DATE:${d8(t.datum)}`, `DTEND;VALUE=DATE:${d8(naechsterTag(t.datum))}`);
      L.push(icsFalten(`SUMMARY:${icsText(`${m.modul?.titel ?? m.id}: ${t.titel}`)}`));
      if (t.ort) L.push(icsFalten(`LOCATION:${icsText(t.ort)}`));
      L.push("END:VEVENT");
    }
  }
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}
