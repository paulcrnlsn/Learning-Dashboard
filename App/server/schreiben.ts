import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { Einstellungen, Fortschritt, FortschrittOp, KursLink, Planung } from "../shared/types";
import { normalizeEinstellungen, normalizeFormelblatt, normalizeFortschritt, normalizeLinks, normalizePlanung } from "../shared/validate";
import { ankiNormalisieren } from "../shared/anki";
import type { IncomingMessage } from "node:http";
import { pipeline } from "node:stream/promises";
import { heute, jetzt, wendeOpAn } from "../shared/ops";
export { heute, jetzt };
import { PFADE } from "./scan";

/** Serialisiert Schreibzugriffe pro Datei (verhindert Lost Updates bei schnellen Klicks). */
const ketten = new Map<string, Promise<unknown>>();
export function seriell<T>(schluessel: string, fn: () => Promise<T>): Promise<T> {
  const vorher = ketten.get(schluessel) ?? Promise.resolve();
  const next = vorher.then(fn, fn);
  ketten.set(
    schluessel,
    next.catch(() => undefined),
  );
  return next;
}

export async function atomarSchreiben(datei: string, inhalt: string) {
  await fsp.mkdir(path.dirname(datei), { recursive: true });
  const tmp = path.join(path.dirname(datei), `.${path.basename(datei)}.${process.pid}.${Date.now()}.tmp`);
  await fsp.writeFile(tmp, inhalt, "utf8");
  await fsp.rename(tmp, datei);
}

export async function fortschrittAendern(modulOrdner: string, ops: FortschrittOp[]): Promise<Fortschritt> {
  const datei = path.join(modulOrdner, PFADE.fortschritt);
  return seriell(datei, async () => {
    let f: Fortschritt;
    try {
      f = normalizeFortschritt(JSON.parse(await fsp.readFile(datei, "utf8")));
    } catch (e: any) {
      if (e.code !== "ENOENT" && fs.existsSync(datei)) {
        // Kaputte Datei nie stillschweigend überschreiben: Sicherung anlegen
        await fsp.copyFile(datei, `${datei}.defekt-${Date.now()}`);
      }
      f = normalizeFortschritt(null);
    }
    for (const op of ops) wendeOpAn(f, op);
    // Stabile Reihenfolge der Schlüssel → gut lesbare Diffs für Claude
    const sortiert = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
    const aus = {
      schema: f.schema,
      hinweis: "Wird vom Lerndashboard geschrieben. Claude liest diese Datei nur (siehe Prompt, Abschnitt Dashboard-Kontrakt).",
      aktualisiert: f.aktualisiert,
      ...(f.abgeschlossen ? { abgeschlossen: f.abgeschlossen } : {}),
      aufgaben: sortiert(f.aufgaben),
      verschiebungen: sortiert(f.verschiebungen),
      themen: sortiert(f.themen),
    };
    await atomarSchreiben(datei, JSON.stringify(aus, null, 2) + "\n");
    return f;
  });
}

export async function planungSpeichern(modulOrdner: string, roh: unknown): Promise<Planung> {
  const datei = path.join(modulOrdner, PFADE.planung);
  return seriell(datei, async () => {
    const p = normalizePlanung(roh, heute());
    p.aktualisiert = jetzt();
    const aus = { ...p, hinweis_datei: "Wird vom Lerndashboard geschrieben (Tab Planung). Claude liest diese Datei nur." };
    await atomarSchreiben(datei, JSON.stringify(aus, null, 2) + "\n");
    return p;
  });
}

/** Eigene Kurs-Links (Moodle usw.) – bewusst nicht in planung.json, damit ein neuer Link keinen Neuplan auslöst */
/** Kurs-Einstellungen in links.json: Links und festgelegtes Formelblatt. Nicht übergebene Teile bleiben. */
export async function linksSpeichern(modulOrdner: string, neu: { links?: unknown; formelblatt?: unknown }): Promise<{ links: KursLink[]; formelblatt?: string }> {
  const datei = path.join(modulOrdner, PFADE.links);
  return seriell(datei, async () => {
    let alt: any = {};
    try {
      alt = JSON.parse(await fsp.readFile(datei, "utf8"));
    } catch {
      /* noch keine Datei */
    }
    const links = neu.links !== undefined ? normalizeLinks(neu.links) : normalizeLinks(alt);
    const formelblatt = neu.formelblatt !== undefined ? normalizeFormelblatt(neu.formelblatt) : normalizeFormelblatt(alt.formelblatt);
    const aus = { schema: "lerndashboard/links@1", hinweis: "Wird vom Lerndashboard geschrieben (Tab Material).", aktualisiert: jetzt(), links, ...(formelblatt ? { formelblatt } : {}) };
    await atomarSchreiben(datei, JSON.stringify(aus, null, 2) + "\n");
    return { links, formelblatt };
  });
}

/** Anki-Deck modulsicher machen (siehe shared/anki.ts); alte Fassung vorher nach 99_Archiv. */
export async function ankiReparieren(modulOrdner: string, modulId: string): Promise<{ geaendert: boolean; karten: number; ohnePraefix: number; doppelt: string[] }> {
  const datei = path.join(modulOrdner, PFADE.anki);
  return seriell(datei, async () => {
    const roh = await fsp.readFile(datei, "utf8");
    const e = ankiNormalisieren(roh, modulId);
    if (e.geaendert) {
      const archiv = path.join(modulOrdner, "Lernprogramm", "99_Archiv");
      await fsp.mkdir(archiv, { recursive: true });
      let ziel = path.join(archiv, `deck_${heute()}.txt`);
      for (let n = 2; fs.existsSync(ziel); n++) ziel = path.join(archiv, `deck_${heute()}_${n}.txt`);
      await fsp.copyFile(datei, ziel);
      await atomarSchreiben(datei, e.text);
    }
    return { geaendert: e.geaendert, karten: e.karten, ohnePraefix: e.ohnePraefix, doppelt: e.doppelt };
  });
}

export async function einstellungenSpeichern(root: string, roh: unknown): Promise<Einstellungen> {
  const datei = path.join(root, PFADE.einstellungen);
  return seriell(datei, async () => {
    const e = normalizeEinstellungen(roh);
    e.aktualisiert = jetzt();
    await atomarSchreiben(datei, JSON.stringify(e, null, 2) + "\n");
    return e;
  });
}

export async function modulAnlegen(moduleDir: string, nameRoh: string) {
  // Ordnernamen wie „Mathe für Inf., WS 24/25“ bereinigen statt ablehnen (NFC: Finder liefert Umlaute zerlegt)
  const name = nameRoh
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} ._()&+-]+/gu, "-")
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .slice(0, 61)
    .trim();
  if (!name) throw new Error("Ungültiger Name – der Ordnername braucht mindestens einen Buchstaben oder eine Ziffer");
  const ordner = path.join(moduleDir, name);
  if (fs.existsSync(ordner)) return name; // existiert schon: einfach weiterverwenden (z. B. für Uploads)
  await fsp.mkdir(path.join(ordner, PFADE.material), { recursive: true });
  await fsp.mkdir(path.join(ordner, "Lernprogramm", "00_Status"), { recursive: true });
  return name;
}

const MAX_UPLOAD = 1024 * 1024 * 1024; // 1 GB pro Datei

/** Datei-Upload (roher Body) nach <Modul>/Material/<rel>; überschreibt nie. Gleich große Datei am selben Ort = schon da
 *  (z. B. denselben Ordner erneut abgelegt), sonst wird (2) angehängt. */
export async function dateiHochladen(modulOrdner: string, rel: string, req: IncomingMessage): Promise<string> {
  const teile = rel.split("/").filter((t) => t && t !== "." && t !== "..");
  if (!teile.length || teile.some((t) => t.startsWith(".") || t.length > 200)) throw Object.assign(new Error("ungültiger Dateipfad"), { status: 400 });
  const basis = path.join(modulOrdner, PFADE.material);
  let ziel = path.join(basis, ...teile);
  if (!ziel.startsWith(basis + path.sep)) throw Object.assign(new Error("Pfad außerhalb von Material/"), { status: 403 });
  const laenge = Number(req.headers["content-length"] ?? 0);
  if (laenge > MAX_UPLOAD) throw Object.assign(new Error("Datei zu groß (max. 1 GB)"), { status: 413 });
  await fsp.mkdir(path.dirname(ziel), { recursive: true });
  const vorhanden = await fsp.stat(ziel).catch(() => null);
  if (vorhanden?.isFile() && laenge > 0 && vorhanden.size === laenge) {
    req.resume(); // Body verwerfen
    return path.relative(modulOrdner, ziel).split(path.sep).join("/");
  }
  if (vorhanden) {
    const ext = path.extname(ziel);
    const stamm = ziel.slice(0, ziel.length - ext.length);
    let n = 2;
    while (fs.existsSync(`${stamm} (${n})${ext}`)) n++;
    ziel = `${stamm} (${n})${ext}`;
  }
  const tmp = path.join(path.dirname(ziel), `.${path.basename(ziel)}.${Date.now()}.upload.tmp`);
  try {
    await pipeline(req, fs.createWriteStream(tmp));
    await fsp.rename(tmp, ziel);
  } catch (e) {
    await fsp.rm(tmp, { force: true });
    throw e;
  }
  return path.relative(modulOrdner, ziel).split(path.sep).join("/");
}
