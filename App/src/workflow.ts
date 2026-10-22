import type { Auftrag, ModulZustand, Plan, Planung, Stufe, Termin, Zeitraum } from "../shared/types";
import { addTage, alleEinheiten, isoHeute, parseIso, tageZwischen } from "../shared/logik";
import { aenderungenBerechnen, aktiverPlan } from "../shared/aenderungen";
export { aktiverPlan };

/** Faktor auf den Themenaufwand je Selbsteinschätzung – identisch im Prompt (Abschnitt Pensum). */
export const STUFEN_FAKTOR: Record<Stufe | "offen", number> = { nie: 1, unsicher: 0.75, mit_anleitung: 0.45, sicher: 0.15, offen: 1 };

export function letzteStufe(m: ModulZustand, themaId: string): Stufe | undefined {
  return m.fortschritt.themen[themaId]?.at(-1)?.stufe;
}

/** Neuester Zeitpunkt einer Selbsteinschätzung (als Basis-Stempel für den Plan) */
export function einschaetzungStand(m: ModulZustand): string | undefined {
  let max: string | undefined;
  for (const v of Object.values(m.fortschritt.themen)) {
    const a = v.at(-1)?.am;
    if (a && (!max || a > max)) max = a;
  }
  return max;
}


export interface Schritt {
  id: "material" | "analyse" | "rahmen" | "plan";
  titel: string;
  wer: "Du" | "Claude";
  status: "offen" | "fertig" | "veraltet" | "laeuft";
  text: string;
}

/** Wie viele Aufgaben aus vergangenen Tagen noch offen sind */
export function rueckstand(m: ModulZustand): number {
  const heute = isoHeute();
  return alleEinheiten([m])
    .filter((i) => i.datum < heute)
    .reduce((s, i) => s + (i.gesamt - i.erledigt), 0);
}

/** Grund, warum der Plan aktualisiert werden sollte – oder null. Nur echte Änderungen zählen
 *  (ein erneut gespeicherter, aber gleicher Rahmen löst nichts aus). */
export function planGrund(m: ModulZustand): string | null {
  const a = aenderungenBerechnen(m, isoHeute());
  if (!a) return null;
  const mat = a.material.neu.length + a.material.geaendert.length;
  if (a.rahmen.geaendert) return a.basis_bekannt && a.rahmen.details.length === 1 ? `Rahmen geändert: ${a.rahmen.details[0]}` : "Dein Rahmen hat sich seit diesem Plan geändert";
  if (a.einschaetzung.length) return `Deine Selbsteinschätzung hat sich geändert (${a.einschaetzung.map((e) => e.thema).join(", ")})`;
  if (mat) return `${mat} ${mat === 1 ? "neue oder geänderte Datei" : "neue oder geänderte Dateien"} seit diesem Plan`;
  if (a.analyse_neuer) return "Neues Material wurde analysiert";
  const offen = a.fortschritt.rueckstand.length;
  if (offen >= 6) return `${offen} Aufgaben im Rückstand – neu verteilen lohnt sich`;
  return null;
}

/** Hat sich der Inhalt von Material/ seit der letzten Analyse geändert? */
export function materialNeu(m: ModulZustand): number {
  if (m.inventar) {
    const bekannt = new Set(m.inventar.dateien.map((d) => d.pfad));
    return m.materialPfade.filter((p) => !bekannt.has(p)).length;
  }
  const vorher = m.modul?.analyse?.material?.dateien;
  return vorher === undefined ? 0 : Math.max(0, m.materialDateien - vorher);
}

export function schritte(m: ModulZustand, laufend?: Auftrag): Schritt[] {
  const themen = m.modul?.themen ?? [];
  const eingeschaetzt = themen.filter((t) => letzteStufe(m, t.id)).length;
  const plan = aktiverPlan(m);
  const grund = planGrund(m);
  const neu = materialNeu(m);
  const analyse = m.modul?.analyse;
  return [
    {
      id: "material",
      titel: "Material ablegen",
      wer: "Du",
      status: m.materialDateien > 0 ? "fertig" : "offen",
      text: m.materialDateien ? `${m.materialDateien} Dateien in Material/` : "Ordner mit Skript, Übungen, Altklausuren hineinziehen",
    },
    {
      id: "analyse",
      titel: "Material analysieren",
      wer: "Claude",
      status: laufend === "vorbereiten" ? "laeuft" : analyse ? (neu ? "veraltet" : "fertig") : "offen",
      text: analyse
        ? neu
          ? `${neu} neue ${neu === 1 ? "Datei" : "Dateien"} seit der Analyse – Claude liest nur das Neue ein`
          : `${themen.length} Themen erkannt, Stand ${analyse.stand.split("-").reverse().join(".")}`
        : "Claude liest alles ein und erstellt den Themenkatalog",
    },
    {
      id: "rahmen",
      titel: "Einschätzen und Rahmen setzen",
      wer: "Du",
      status: m.planung && themen.length && eingeschaetzt === themen.length ? "fertig" : "offen",
      text: themen.length ? `${eingeschaetzt} von ${themen.length} Themen eingeschätzt${m.planung ? ", Rahmen gespeichert" : ""}` : "Nach der Analyse verfügbar",
    },
    {
      id: "plan",
      titel: plan ? "Lernplan" : "Lernplan erstellen",
      wer: "Claude",
      status: laufend === "planen" || laufend === "aktualisieren" ? "laeuft" : plan ? (grund ? "veraltet" : "fertig") : "offen",
      text: plan ? (grund ?? `Version ${plan.version ?? 1}, ${plan.einheiten.length} Einheiten, erstellt ${(plan.erstellt ?? "").slice(0, 10).split("-").reverse().join(".")}`) : "Claude plant auf Basis deiner Angaben",
    },
  ];
}

/* ---------- Zeitleiste und Machbarkeit ---------- */

export interface ZeitleistenDaten {
  start: string;
  ende: string;
  segmente: { von: string; bis: string; art: "regulaer" | "intensiv" | "sperre" | "pruefung"; titel: string }[];
  termine: Termin[];
}

export function hauptTermin(termine: Termin[]): Termin | undefined {
  const heute = isoHeute();
  const z = termine.filter((t) => t.datum >= heute);
  return z.find((t) => t.typ === "klausur" || t.typ === "muendlich") ?? z.sort((a, b) => a.datum.localeCompare(b.datum)).at(-1);
}

const gueltig = <T extends Zeitraum>(z: T[]) => z.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.von) && /^\d{4}-\d{2}-\d{2}$/.test(x.bis) && x.von <= x.bis);

export function zeitleisteAusPlanung(roh: Planung): ZeitleistenDaten | null {
  const p = { ...roh, termine: roh.termine.filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.datum)), sperrzeiten: gueltig(roh.sperrzeiten), intensivphasen: gueltig(roh.intensivphasen) };
  const haupt = hauptTermin(p.termine);
  const start = p.lernstart ?? isoHeute();
  const ende = p.lernende ?? (haupt ? addTage(haupt.datum, -1) : undefined);
  if (!ende || ende <= start) return null;
  const segmente: ZeitleistenDaten["segmente"] = [{ von: start, bis: ende, art: "regulaer", titel: "Regelmäßig" }];
  for (const z of p.intensivphasen) segmente.push({ von: z.von, bis: z.bis, art: "intensiv", titel: z.grund || "Intensivphase" });
  for (const z of p.sperrzeiten) segmente.push({ von: z.von, bis: z.bis, art: "sperre", titel: z.grund || "Keine Lernzeit" });
  return { start, ende: haupt && haupt.datum > ende ? haupt.datum : ende, segmente, termine: p.termine };
}

export function zeitleisteAusPlan(plan: Plan, termine: Termin[]): ZeitleistenDaten {
  const segmente: ZeitleistenDaten["segmente"] = plan.phasen?.length
    ? plan.phasen.map((ph) => ({ von: ph.von, bis: ph.bis, art: ph.art, titel: ph.titel }))
    : [{ von: plan.zeitraum.start, bis: plan.zeitraum.ende, art: "regulaer", titel: plan.titel }];
  const haupt = termine.find((t) => t.id === plan.termin);
  const ende = haupt && haupt.datum > plan.zeitraum.ende ? haupt.datum : plan.zeitraum.ende;
  return { start: plan.zeitraum.start, ende, segmente, termine };
}

function tageIn(von: string, bis: string, raeume: Zeitraum[]): number {
  let n = 0;
  for (let d = von; d <= bis; d = addTage(d, 1)) if (raeume.some((r) => d >= r.von && d <= r.bis)) n++;
  return n;
}

/** Grobe Schätzung – Claude entscheidet das Pensum selbst; die Zahl dient nur der Orientierung. */
export function machbarkeit(m: ModulZustand, roh: Planung) {
  const p = { ...roh, termine: roh.termine.filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.datum)), sperrzeiten: gueltig(roh.sperrzeiten), intensivphasen: gueltig(roh.intensivphasen) };
  const themen = m.modul?.themen ?? [];
  const hatAufwand = themen.some((t) => t.aufwand_stunden);
  const basis = themen.reduce((s, t) => s + (t.aufwand_stunden ?? 0) * STUFEN_FAKTOR[letzteStufe(m, t.id) ?? "offen"], 0);
  // + 25 % verteilte Wiederholung, + 15 % Puffer/Probeklausuren
  const bedarf = hatAufwand ? basis * 1.25 * 1.15 : m.modul?.analyse?.aufwand_stunden ?? 0;

  const z = zeitleisteAusPlanung(p);
  if (!z) return { bedarf, verfuegbarMin: 0, verfuegbarMax: 0, hatAufwand, wochen: 0 };
  const sperren = p.sperrzeiten;
  const gesamtTage = tageZwischen(z.start, p.lernende ?? z.ende) + 1;
  const intensivTage = p.intensivphasen.reduce((s, ph) => s + tageZwischen(ph.von, ph.bis) + 1 - tageIn(ph.von, ph.bis, sperren), 0);
  const gesperrt = tageIn(z.start, p.lernende ?? z.ende, sperren);
  const regulaerWochen = Math.max(0, (gesamtTage - gesperrt - intensivTage) / 7);
  const proWocheMin = (p.pensum.min_dauer_min / 60) * 1; // mindestens ein Termin
  const termineProWoche = p.pensum.lerntage?.length ? Math.min(p.pensum.lerntage.length, p.pensum.max_termine_pro_woche) : p.pensum.max_termine_pro_woche;
  const proWocheMax = (p.pensum.max_dauer_min / 60) * termineProWoche;
  const intensivStunden = p.intensivphasen.reduce((s, ph) => {
    const tage = tageZwischen(ph.von, ph.bis) + 1 - tageIn(ph.von, ph.bis, sperren);
    return s + tage * ((ph.tage_pro_woche ?? 5) / 7) * (ph.stunden_pro_tag ?? 4);
  }, 0);
  return {
    bedarf,
    verfuegbarMin: regulaerWochen * proWocheMin + intensivStunden,
    verfuegbarMax: regulaerWochen * proWocheMax + intensivStunden,
    hatAufwand,
    wochen: regulaerWochen,
  };
}

export const prozentImZeitraum = (start: string, ende: string, d: string) => {
  const gesamt = parseIso(ende).getTime() - parseIso(start).getTime() || 1;
  return Math.min(100, Math.max(0, ((parseIso(d).getTime() - parseIso(start).getTime()) / gesamt) * 100));
};


/** Termine eines Moduls: deine Angaben im Tab Planung haben Vorrang vor Claudes Fund in modul.json. */
export const termineVon = (m: ModulZustand): Termin[] => (m.planung?.termine?.length ? m.planung.termine : (m.modul?.termine ?? []));
