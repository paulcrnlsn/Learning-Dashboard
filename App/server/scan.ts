import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { DateiEintrag, Einstellungen, Inventar, Modul, ModulZustand, Plan, PlanBasis, Planung, Problem } from "../shared/types";
import { formelblattFinden, normalizeFormelblatt, normalizeEinstellungen, normalizeFortschritt, normalizeLinks, normalizePlanung, validateInventar, validateModul, validatePlan, validatePlanIdsAcross } from "../shared/validate";
import { ankiNormalisieren } from "../shared/anki";
import { heute } from "../shared/ops";
import { sha256 } from "./hash";

export const PFADE = {
  modul: "Lernprogramm/00_Status/modul.json",
  planDir: "Lernprogramm/03_Plan",
  fortschritt: "Lernprogramm/06_Fortschritt/fortschritt.json",
  planung: "Lernprogramm/00_Status/planung.json",
  inventar: "Lernprogramm/01_Inventar/inventar.json",
  laeufe: "Lernprogramm/00_Status/laeufe",
  links: "Lernprogramm/00_Status/links.json",
  planBasis: "Lernprogramm/00_Status/laeufe/plan_basis.json",
  startBasis: "Lernprogramm/00_Status/laeufe/start_basis.json",
  aenderungen: "Lernprogramm/00_Status/aenderungen.json",
  anki: "Lernprogramm/05_Anki/deck.txt",
  material: "Material",
  einstellungen: "einstellungen.json", // relativ zur Wurzel
};

const VERSTECKT = new Set([".DS_Store", "node_modules", ".git", "Thumbs.db", ".Trash"]);
export const istVersteckt = (name: string) => name.startsWith(".") || name.startsWith("~$") || VERSTECKT.has(name);

const DOK_ENDUNGEN = new Set([".pdf", ".md", ".txt", ".png", ".jpg", ".jpeg", ".svg", ".html", ".csv", ".apkg"]);
const DOK_AUSSCHLUSS = ["Lernprogramm/01_Inventar/text", "Lernprogramm/99_Archiv", "Lernprogramm/00_Status/laeufe"];

async function leseJson(datei: string): Promise<{ daten?: unknown; fehler?: string; fehlt?: boolean }> {
  try {
    const roh = await fsp.readFile(datei, "utf8");
    try {
      return { daten: JSON.parse(roh.replace(/^﻿/, "")) };
    } catch (e: any) {
      return { fehler: `JSON nicht lesbar: ${e.message}` };
    }
  } catch (e: any) {
    if (e.code === "ENOENT") return { fehlt: true };
    return { fehler: e.message };
  }
}

async function walk(
  dir: string,
  basis: string,
  opts: { ausschluss?: string[]; maxTiefe?: number; filter?: (name: string) => boolean },
  tiefe = 0,
  zaehler = { n: 0 },
): Promise<DateiEintrag[]> {
  if (tiefe > (opts.maxTiefe ?? 8) || zaehler.n > 6000) return [];
  let eintraege: fs.Dirent[];
  try {
    eintraege = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out: DateiEintrag[] = [];
  for (const e of eintraege) {
    if (istVersteckt(e.name)) continue;
    const abs = path.join(dir, e.name);
    const rel = path.relative(basis, abs).split(path.sep).join("/");
    if (opts.ausschluss?.some((a) => rel === a || rel.startsWith(a + "/"))) continue;
    zaehler.n++;
    if (e.isDirectory()) {
      out.push({ pfad: rel, name: e.name, typ: "ordner", kinder: await walk(abs, basis, opts, tiefe + 1, zaehler) });
    } else if (e.isFile() || e.isSymbolicLink()) {
      if (opts.filter && !opts.filter(e.name)) continue;
      try {
        const st = await fsp.stat(abs);
        out.push({ pfad: rel, name: e.name, typ: "datei", groesse: st.size, geaendert: st.mtimeMs });
      } catch {
        /* defekter Link */
      }
    }
  }
  out.sort((a, b) => (a.typ === b.typ ? a.name.localeCompare(b.name, "de", { numeric: true }) : a.typ === "ordner" ? -1 : 1));
  return out;
}

function flach(eintraege: DateiEintrag[], out: DateiEintrag[] = []): DateiEintrag[] {
  for (const e of eintraege) {
    if (e.typ === "datei") out.push(e);
    else if (e.kinder) flach(e.kinder, out);
  }
  return out;
}

export async function scanModul(moduleDir: string, id: string): Promise<ModulZustand> {
  const ordner = path.join(moduleDir, id);
  const probleme: Problem[] = [];
  const existiert = (p: string) => fs.existsSync(path.join(ordner, p));

  let modul: Modul | null = null;
  const mj = await leseJson(path.join(ordner, PFADE.modul));
  if (mj.fehler) probleme.push({ datei: PFADE.modul, meldung: mj.fehler, schwere: "fehler" });
  else if (!mj.fehlt) {
    const pr = validateModul(mj.daten, PFADE.modul, existiert);
    probleme.push(...pr);
    // Auch bei Warnungen/kleineren Fehlern anzeigen, solange die Grundstruktur passt
    if (mj.daten && typeof mj.daten === "object" && typeof (mj.daten as any).titel === "string") modul = robustesModul(mj.daten);
  }

  const plaene: Plan[] = [];
  const planDir = path.join(ordner, PFADE.planDir);
  let planDateien: string[] = [];
  try {
    planDateien = (await fsp.readdir(planDir)).filter((f) => f.endsWith(".plan.json") && !f.startsWith("."));
  } catch {
    /* kein Plan */
  }
  for (const f of planDateien.sort()) {
    const rel = `${PFADE.planDir}/${f}`;
    const pj = await leseJson(path.join(planDir, f));
    if (pj.fehler) {
      probleme.push({ datei: rel, meldung: pj.fehler, schwere: "fehler" });
      continue;
    }
    const erwarteteId = f.replace(/\.plan\.json$/, "");
    const pr = validatePlan(pj.daten, rel, { modul, erwarteteId, dateiExistiert: existiert });
    probleme.push(...pr);
    const d = pj.daten as any;
    // Nur Pläne mit valider Grundstruktur übernehmen; fehlerhafte Einheiten werden herausgefiltert
    if (d && typeof d === "object" && Array.isArray(d.einheiten) && typeof d.id === "string") {
      const einheiten = d.einheiten
        .filter((e: any) => e && typeof e.id === "string" && typeof e.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.datum))
        .map((e: any) => ({ ...e, themen: texte(e.themen), aufgaben: objekte(e.aufgaben)?.filter((a) => typeof a.id === "string").map((a) => ({ ...a, themen: texte(a.themen) })) }));
      plaene.push({ ...d, titel: d.titel ?? d.id, zeitraum: d.zeitraum ?? { start: "", ende: "" }, einheiten });
    }
  }
  probleme.push(...validatePlanIdsAcross(plaene, PFADE.planDir));

  const fj = await leseJson(path.join(ordner, PFADE.fortschritt));
  if (fj.fehler) probleme.push({ datei: PFADE.fortschritt, meldung: fj.fehler, schwere: "fehler" });
  const fortschritt = normalizeFortschritt(fj.daten);

  let planung: Planung | null = null;
  const pj2 = await leseJson(path.join(ordner, PFADE.planung));
  if (pj2.fehler) probleme.push({ datei: PFADE.planung, meldung: pj2.fehler, schwere: "fehler" });
  else if (!pj2.fehlt) planung = normalizePlanung(pj2.daten, heute());

  const materialFlach = flach(await walk(path.join(ordner, PFADE.material), ordner, { maxTiefe: 8 }));
  const materialPfade = materialFlach.map((e) => e.pfad);
  const materialInfo = materialFlach.map((e) => ({ pfad: e.pfad, groesse: e.groesse ?? 0, geaendert: Math.round(e.geaendert ?? 0) }));
  const materialDateien = materialPfade.length;

  let inventar: Inventar | null = null;
  const ij = await leseJson(path.join(ordner, PFADE.inventar));
  if (ij.fehler) probleme.push({ datei: PFADE.inventar, meldung: ij.fehler, schwere: "fehler" });
  else if (!ij.fehlt) {
    probleme.push(...validateInventar(ij.daten, PFADE.inventar, existiert));
    const d = ij.daten as any;
    if (d && Array.isArray(d.dateien)) inventar = { ...d, dateien: d.dateien.filter((e: any) => e && typeof e.pfad === "string") };
  }
  if (inventar) {
    const bekannt = new Set(inventar.dateien.map((e) => e.pfad));
    for (const p of materialPfade)
      if (!bekannt.has(p)) probleme.push({ datei: PFADE.inventar, meldung: `Datei fehlt im Inventar (noch nicht eingelesen): ${p}`, schwere: "warnung" });
  }

  const bj = await leseJson(path.join(ordner, PFADE.planBasis));
  const bd = bj.daten as PlanBasis | undefined;
  const planBasis: PlanBasis | null = bd && bd.schema === "lerndashboard/planbasis@1" && bd.plan && bd.material ? bd : null;
  // Dateien mit anderer Größe/Zeit als beim letzten Plan, aber gleichem Inhalt (z. B. neu kopiert) → keine Änderung
  const materialGleich: string[] = [];
  if (planBasis)
    for (const d of materialInfo) {
      const b = planBasis.material[d.pfad];
      if (!b?.sha256 || (b.groesse === d.groesse && Math.abs(b.geaendert - d.geaendert) <= 1500)) continue;
      if ((await sha256(path.join(ordner, d.pfad), d.groesse, d.geaendert)) === b.sha256) materialGleich.push(d.pfad);
    }

  const lj = await leseJson(path.join(ordner, PFADE.links));
  if (lj.fehler) probleme.push({ datei: PFADE.links, meldung: lj.fehler, schwere: "warnung" });
  const links = normalizeLinks(lj.daten);
  const formelblatt = formelblattFinden(materialInfo, inventar?.dateien ?? null, normalizeFormelblatt((lj.daten as any)?.formelblatt), existiert);

  try {
    const anki = ankiNormalisieren(await fsp.readFile(path.join(ordner, PFADE.anki), "utf8"), id);
    if (anki.ohnePraefix)
      probleme.push({
        datei: PFADE.anki,
        meldung: `${anki.ohnePraefix} Karten-IDs ohne Modul-Präfix – beim Import würden Karten anderer Module überschrieben. Beheben: node App/dist/lerndashboard.mjs anki Module/${id}`,
        schwere: "warnung",
      });
    if (anki.doppelt.length) probleme.push({ datei: PFADE.anki, meldung: `Doppelte Karten-IDs: ${anki.doppelt.slice(0, 5).join(", ")}`, schwere: "fehler" });
  } catch {
    /* kein Deck */
  }

  const lp = path.join(ordner, "Lernprogramm");
  const hatLernprogramm = fs.existsSync(lp);
  const dokumenteGefunden = hatLernprogramm
    ? flach(
        await walk(lp, ordner, {
          ausschluss: DOK_AUSSCHLUSS,
          filter: (n) => DOK_ENDUNGEN.has(path.extname(n).toLowerCase()),
        }),
      ).map((e) => ({ pfad: e.pfad, groesse: e.groesse ?? 0, geaendert: e.geaendert ?? 0 }))
    : [];

  return {
    id,
    ordner,
    modul,
    plaene,
    fortschritt,
    planung,
    dokumenteGefunden,
    materialDateien,
    materialPfade,
    inventar,
    links,
    formelblatt,
    materialInfo,
    materialGleich,
    planBasis,
    hatLernprogramm,
    probleme,
  };
}

/* Listen aus Claudes JSON so zurechtstutzen, dass die Oberfläche nie an einem Tippfehler abstürzt.
   Der Validator meldet dieselben Stellen weiterhin als Fehler, damit Claude sie korrigiert. */
const objekte = (x: unknown): any[] | undefined => (Array.isArray(x) ? x.filter((y) => y && typeof y === "object") : undefined);
const texte = (x: unknown): string[] | undefined => (Array.isArray(x) ? x.filter((y) => typeof y === "string") : undefined);
const termineMitDatum = (x: unknown) => objekte(x)?.filter((t) => typeof t.datum === "string");

function robustesModul(d: any): Modul {
  const a = d.analyse && typeof d.analyse === "object" ? d.analyse : undefined;
  return {
    ...d,
    termine: termineMitDatum(d.termine),
    themen: objekte(d.themen)
      ?.filter((t) => typeof t.id === "string")
      .map((t) => ({ ...t, voraussetzungen: texte(t.voraussetzungen), kernkompetenzen: texte(t.kernkompetenzen), dokumente: objekte(t.dokumente) })),
    dokumente: objekte(d.dokumente),
    links: objekte(d.links),
    analyse: a && { ...a, stand: typeof a.stand === "string" ? a.stand : "", termine: termineMitDatum(a.termine), hinweise: texte(a.hinweise) },
  };
}

export async function leseEinstellungen(root: string): Promise<Einstellungen> {
  const r = await leseJson(path.join(root, PFADE.einstellungen));
  return normalizeEinstellungen(r.daten);
}

export async function scanAlles(root: string, moduleDir: string) {
  await fsp.mkdir(moduleDir, { recursive: true });
  const eintraege = await fsp.readdir(moduleDir, { withFileTypes: true });
  const ids = eintraege
    .filter((e) => e.isDirectory() && !istVersteckt(e.name))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
  const module = await Promise.all(ids.map((id) => scanModul(moduleDir, id)));
  return { root, moduleDir, plattform: process.platform, module, einstellungen: await leseEinstellungen(root), erzeugt: new Date().toISOString() };
}

export async function dateibaum(ordner: string): Promise<DateiEintrag[]> {
  return walk(ordner, ordner, { ausschluss: ["Lernprogramm/01_Inventar/text"], maxTiefe: 10 });
}
