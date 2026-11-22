/**
 * Stand der Eingaben je Plan festhalten, damit „Aktualisieren“ exakt weiß, was sich seitdem geändert hat.
 *
 *  Start eines Planen/Aktualisieren-Laufs → laeufe/start_basis.json  (Rahmen + Einschätzung zu diesem Zeitpunkt)
 *  Start von Aktualisieren               → 00_Status/aenderungen.json (Eingabe für Claude)
 *  Lauf erfolgreich beendet              → laeufe/plan_basis.json   (start_basis + Material-Prüfsummen + Plan-Version)
 */
import fsp from "node:fs/promises";
import path from "node:path";
import { sha256 } from "./hash";
import type { Aenderungen, ModulZustand, PlanBasis, Planung, Stufe } from "../shared/types";
import { aenderungenBerechnen, aktiverPlan } from "../shared/aenderungen";
import { PFADE, scanModul } from "./scan";
import { atomarSchreiben, heute, jetzt } from "./schreiben";

interface StartBasis {
  zeit: string;
  planung: Planung | null;
  themen: Record<string, Stufe>;
}

const themenStand = (m: ModulZustand) =>
  Object.fromEntries(
    Object.entries(m.fortschritt.themen)
      .map(([id, v]) => [id, v.at(-1)?.stufe])
      .filter(([, s]) => s),
  ) as Record<string, Stufe>;

export async function startBasisSichern(modulOrdner: string, m: ModulZustand) {
  const b: StartBasis = { zeit: jetzt(), planung: m.planung, themen: themenStand(m) };
  await atomarSchreiben(path.join(modulOrdner, PFADE.startBasis), JSON.stringify(b, null, 2) + "\n");
}

/** Änderungen seit dem aktiven Plan (Material-Kandidaten sind im Scan schon per SHA-256 bereinigt) */
export async function aenderungenErmitteln(_modulOrdner: string, m: ModulZustand): Promise<Aenderungen | null> {
  return aenderungenBerechnen(m, heute(), jetzt());
}

export async function aenderungenSchreiben(modulOrdner: string, m: ModulZustand): Promise<Aenderungen | null> {
  const a = await aenderungenErmitteln(modulOrdner, m);
  if (!a) return null;
  const aus = { ...a, hinweis: "Vom Lerndashboard beim Start von „Aktualisieren“ geschrieben. Claude liest diese Datei nur (Prompt 2.3, 7.6, 7.7)." };
  await atomarSchreiben(path.join(modulOrdner, PFADE.aenderungen), JSON.stringify(aus, null, 2) + "\n");
  return a;
}

/** Nach erfolgreichem Planen/Aktualisieren: neuen Bezugsstand festschreiben */
/**
 * @param teilweise Lauf mit Zusatzanweisung (z. B. „nur die drei neuen Übungen“): Was Claude nicht
 *   bearbeitet hat, soll beim nächsten Aktualisieren weiter als Änderung erscheinen. Material zählt
 *   deshalb nur als erledigt, wenn es jetzt mit gleicher Prüfsumme im Inventar steht; Rahmen und
 *   Einschätzung bleiben auf dem alten Bezugsstand.
 */
export async function planBasisSchreiben(moduleDir: string, modulId: string, teilweise = false) {
  const ordner = path.join(moduleDir, modulId);
  let start: StartBasis | null = null;
  try {
    start = JSON.parse(await fsp.readFile(path.join(ordner, PFADE.startBasis), "utf8"));
  } catch {
    /* Lauf ohne Startstand (z. B. sehr alter Lauf) */
  }
  const m = await scanModul(moduleDir, modulId);
  const plan = aktiverPlan(m);
  if (!plan) return;
  const alt = teilweise ? m.planBasis : null;
  const inventar = new Map((m.inventar?.dateien ?? []).map((d) => [d.pfad, d.sha256 as string | undefined]));
  const nurBearbeitetes = teilweise && (!!alt || inventar.size > 0);
  const material: PlanBasis["material"] = {};
  for (const d of m.materialInfo) {
    const jetztE = { groesse: d.groesse, geaendert: d.geaendert, sha256: await sha256(path.join(ordner, d.pfad), d.groesse, d.geaendert) };
    if (!nurBearbeitetes) {
      material[d.pfad] = jetztE;
      continue;
    }
    const vorher = alt?.material[d.pfad];
    const unveraendert = vorher?.sha256 && vorher.sha256 === jetztE.sha256;
    const eingelesen = inventar.has(d.pfad) && (!inventar.get(d.pfad) || inventar.get(d.pfad) === jetztE.sha256);
    if (unveraendert || eingelesen) material[d.pfad] = jetztE;
    else if (vorher) material[d.pfad] = vorher; // bleibt „geändert“
    // sonst: bleibt „neu“
  }
  const b: PlanBasis = {
    schema: "lerndashboard/planbasis@1",
    zeit: start?.zeit ?? plan.erstellt ?? jetzt(),
    plan: { id: plan.id, version: plan.version, erstellt: plan.erstellt },
    planung: alt ? alt.planung : start ? start.planung : m.planung,
    themen: alt ? alt.themen : (start?.themen ?? themenStand(m)),
    material,
  };
  await atomarSchreiben(path.join(ordner, PFADE.planBasis), JSON.stringify(b, null, 1) + "\n");
}
