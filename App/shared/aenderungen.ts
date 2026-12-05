/**
 * Was hat sich seit dem aktiven Lernplan geändert? Grundlage für „Aktualisieren“ (Delta-Planung):
 * Claude arbeitet nur diese Änderungen ein, statt den Plan neu zu erzeugen.
 *
 * Reine Funktion – läuft im Browser (Vorschau im Tab Planung, Hinweis „Plan aktualisieren“) und im
 * Server (schreibt beim Start 00_Status/aenderungen.json; dort werden Material-Änderungen zusätzlich
 * per SHA-256 bestätigt).
 */
import type { Aenderungen, ModulZustand, Plan, PlanBasis, Planung, Stufe, Termin, Zeitraum } from "./types";
import { alleEinheiten } from "./logik";

export function aktiverPlan(m: Pick<ModulZustand, "plaene">): Plan | undefined {
  return m.plaene.filter((p) => !p.archiviert).sort((a, b) => (b.erstellt ?? "").localeCompare(a.erstellt ?? ""))[0];
}

/** Basis gilt nur, wenn sie zu genau diesem Plan gehört (sonst wurde der Plan außerhalb des Dashboards geändert) */
export function gueltigeBasis(m: ModulZustand, plan: Plan): PlanBasis | null {
  const b = m.planBasis;
  if (!b || b.plan.id !== plan.id) return null;
  if ((b.plan.erstellt ?? "") !== (plan.erstellt ?? "") || (b.plan.version ?? 0) !== (plan.version ?? 0)) return null;
  return b;
}

const STUFE_TEXT: Record<Stufe, string> = { nie: "nie gesehen", unsicher: "unsicher", mit_anleitung: "mit Anleitung", sicher: "sicher" };
const TAGE: Record<string, string> = { mo: "Mo", di: "Di", mi: "Mi", do: "Do", fr: "Fr", sa: "Sa", so: "So" };
const dt = (d?: string) => (d ? d.split("-").reverse().join(".") : "–");
const kurz = (s: string, n = 120) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Lesbare Unterschiede zweier Rahmen-Stände (leer = inhaltlich gleich, auch wenn neu gespeichert) */
export function rahmenDiff(alt: Planung, neu: Planung): string[] {
  const out: string[] = [];
  // Termine
  const tAlt = new Map(alt.termine.map((t) => [t.id, t]));
  const tNeu = new Map(neu.termine.map((t) => [t.id, t]));
  const tName = (t: Termin) => `${t.titel || t.typ} (${dt(t.datum)})`;
  for (const t of neu.termine) {
    const a = tAlt.get(t.id);
    if (!a) out.push(`Neuer Termin: ${tName(t)}`);
    else if (a.datum !== t.datum) out.push(`Termin verschoben: ${t.titel || t.typ} ${dt(a.datum)} → ${dt(t.datum)}`);
    else if (a.titel !== t.titel || a.typ !== t.typ || (a.uhrzeit ?? "") !== (t.uhrzeit ?? "")) out.push(`Termin geändert: ${tName(t)}`);
  }
  for (const t of alt.termine) if (!tNeu.has(t.id)) out.push(`Termin entfernt: ${tName(t)}`);
  // Zeitraum
  if ((alt.lernstart ?? "") !== (neu.lernstart ?? "")) out.push(`Lernstart: ${dt(alt.lernstart)} → ${dt(neu.lernstart)}`);
  if ((alt.lernende ?? "") !== (neu.lernende ?? "")) out.push(`Lernende: ${dt(alt.lernende)} → ${dt(neu.lernende)}`);
  // Pensum
  const tage = (p: Planung) => (p.pensum.lerntage ?? []).map((t) => TAGE[t] ?? t).join(", ") || "frei";
  if (tage(alt) !== tage(neu)) out.push(`Lerntage: ${tage(alt)} → ${tage(neu)}`);
  if (alt.pensum.max_termine_pro_woche !== neu.pensum.max_termine_pro_woche) out.push(`Termine pro Woche: ${alt.pensum.max_termine_pro_woche} → ${neu.pensum.max_termine_pro_woche}`);
  if (alt.pensum.min_dauer_min !== neu.pensum.min_dauer_min || alt.pensum.max_dauer_min !== neu.pensum.max_dauer_min)
    out.push(`Dauer pro Termin: ${alt.pensum.min_dauer_min}–${alt.pensum.max_dauer_min} min → ${neu.pensum.min_dauer_min}–${neu.pensum.max_dauer_min} min`);
  if ((alt.pensum.tageszeit ?? "egal") !== (neu.pensum.tageszeit ?? "egal")) out.push(`Tageszeit: ${alt.pensum.tageszeit ?? "egal"} → ${neu.pensum.tageszeit ?? "egal"}`);
  // Zeiträume
  const zr = (art: string, a: Zeitraum[], n: Zeitraum[], extra?: (z: any) => string) => {
    const am = new Map(a.map((z) => [z.id, z]));
    const nm = new Map(n.map((z) => [z.id, z]));
    const txt = (z: Zeitraum) => `${z.grund ? z.grund + " " : ""}${dt(z.von)}–${dt(z.bis)}${extra ? extra(z) : ""}`;
    for (const z of n) {
      const x = am.get(z.id);
      if (!x) out.push(`Neue ${art}: ${txt(z)}`);
      else if (x.von !== z.von || x.bis !== z.bis || (extra && extra(x) !== extra(z))) out.push(`${art} geändert: ${txt(x)} → ${txt(z)}`);
    }
    for (const z of a) if (!nm.has(z.id)) out.push(`${art} entfernt: ${txt(z)}`);
  };
  zr("Sperrzeit", alt.sperrzeiten, neu.sperrzeiten);
  zr("Intensivphase", alt.intensivphasen, neu.intensivphasen, (z) => (z.stunden_pro_tag || z.tage_pro_woche ? ` (${z.stunden_pro_tag ?? "?"} h/Tag, ${z.tage_pro_woche ?? "?"} Tage/Woche)` : ""));
  // Stil und Hinweise
  const feld = (name: string, a?: string, n?: string) => (a ?? "") !== (n ?? "") && out.push(`${name}: ${a || "–"} → ${n || "–"}`);
  feld("Hilfsmittel", alt.hilfsmittel, neu.hilfsmittel);
  if ((alt.hilfsmittel_detail ?? "") !== (neu.hilfsmittel_detail ?? "")) out.push(`Hilfsmittel-Details: ${kurz(neu.hilfsmittel_detail || "–")}`);
  feld("Vorlesung", alt.vorlesung, neu.vorlesung);
  feld("Aufgabenstil", alt.aufgabenstil, neu.aufgabenstil);
  feld("Probeklausur", alt.probeklausur, neu.probeklausur);
  if ((alt.hinweise ?? "").trim() !== (neu.hinweise ?? "").trim()) out.push(`Hinweise geändert: „${kurz((neu.hinweise ?? "").trim() || "–", 200)}“`);
  return out;
}

export function aenderungenBerechnen(m: ModulZustand, heute: string, jetzt = new Date().toISOString()): Aenderungen | null {
  const plan = aktiverPlan(m);
  if (!plan) return null;
  const basis = gueltigeBasis(m, plan);
  const seitIso = basis?.zeit ?? plan.erstellt ?? "";
  const seitMs = seitIso ? Date.parse(seitIso) : 0;
  const seitTag = seitIso.slice(0, 10);

  // ---- Material ----
  const neu: string[] = [];
  const geaendert: string[] = [];
  const entfernt: string[] = [];
  if (basis) {
    const jetztSet = new Set<string>();
    const gleich = new Set(m.materialGleich ?? []);
    for (const d of m.materialInfo) {
      jetztSet.add(d.pfad);
      const b = basis.material[d.pfad];
      if (!b) neu.push(d.pfad);
      else if ((b.groesse !== d.groesse || Math.abs(b.geaendert - d.geaendert) > 1500) && !gleich.has(d.pfad)) geaendert.push(d.pfad);
    }
    for (const p of Object.keys(basis.material)) if (!jetztSet.has(p)) entfernt.push(p);
  } else {
    // Ohne gespeicherten Stand: nicht im Inventar oder nach dem Plan verändert
    const inv = m.inventar ? new Set(m.inventar.dateien.map((d) => d.pfad)) : null;
    for (const d of m.materialInfo) {
      if (inv && !inv.has(d.pfad)) neu.push(d.pfad);
      else if (seitMs && d.geaendert > seitMs) (inv ? geaendert : neu).push(d.pfad);
    }
    if (inv) {
      const da = new Set(m.materialPfade);
      for (const p of inv) if (!da.has(p)) entfernt.push(p);
    }
  }

  // ---- Rahmen ----
  let rahmenDetails: string[] = [];
  let rahmenGeaendert = false;
  const texte: NonNullable<Aenderungen["rahmen"]["texte"]> = [];
  if (basis?.planung && m.planung) {
    rahmenDetails = rahmenDiff(basis.planung, m.planung);
    rahmenGeaendert = rahmenDetails.length > 0;
    for (const feld of ["hinweise", "hilfsmittel_detail"] as const) {
      const vorher = (basis.planung[feld] ?? "").trim();
      const jetztT = (m.planung[feld] ?? "").trim();
      if (vorher !== jetztT) texte.push({ feld, vorher, jetzt: jetztT });
    }
  } else if (m.planung?.aktualisiert && spaeter(m.planung.aktualisiert, plan.basis?.planung ?? plan.erstellt)) {
    rahmenGeaendert = true;
    rahmenDetails = ["Rahmen nach dem Plan gespeichert – frühere Werte unbekannt, bitte mit dem Plan abgleichen"];
  }

  // ---- Selbsteinschätzung ----
  const titel = new Map((m.modul?.themen ?? []).map((t) => [t.id, t.titel]));
  const einschaetzung: Aenderungen["einschaetzung"] = [];
  for (const [id, verlauf] of Object.entries(m.fortschritt.themen)) {
    const jetztE = verlauf.at(-1);
    if (!jetztE) continue;
    let vorher: Stufe | undefined;
    if (basis) vorher = basis.themen[id];
    else {
      const grenze = plan.basis?.einschaetzung ?? seitTag;
      if (!(jetztE.am > grenze)) continue;
      vorher = [...verlauf].reverse().find((e) => e.am <= grenze)?.stufe;
    }
    if (vorher !== jetztE.stufe) einschaetzung.push({ thema: id, titel: titel.get(id), vorher, jetzt: jetztE.stufe });
  }
  einschaetzung.sort((a, b) => a.thema.localeCompare(b.thema));

  // ---- Fortschritt seit dem Plan ----
  let erledigt = 0;
  const schwer: string[] = [];
  const uebersprungen: string[] = [];
  for (const [k, a] of Object.entries(m.fortschritt.aufgaben)) {
    if (seitMs && Date.parse(a.am) <= seitMs) continue;
    if (a.status === "erledigt") erledigt++;
    else if (a.status === "schwer") schwer.push(k);
    else if (a.status === "uebersprungen") uebersprungen.push(k);
  }
  const rueckstand: string[] = [];
  for (const i of alleEinheiten([m])) {
    if (i.plan.id !== plan.id || i.datum >= heute) continue;
    for (const k of i.keys) if (!m.fortschritt.aufgaben[k]) rueckstand.push(k);
  }
  const verschoben = Object.values(m.fortschritt.verschiebungen).filter((v) => !seitMs || Date.parse(v.am) > seitMs).length;
  const analyseNeuer = !!(m.modul?.analyse?.stand && seitTag && m.modul.analyse.stand > seitTag);

  // ---- Zusammenfassung ----
  const z: string[] = [];
  const anz = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;
  if (neu.length) z.push(`${anz(neu.length, "neue Datei", "neue Dateien")} im Material`);
  if (geaendert.length) z.push(`${anz(geaendert.length, "geänderte Datei", "geänderte Dateien")}`);
  if (entfernt.length) z.push(`${anz(entfernt.length, "Datei", "Dateien")} entfernt`);
  if (analyseNeuer && !neu.length && !geaendert.length) z.push("Analyse wurde nach dem Plan ergänzt");
  z.push(...rahmenDetails.slice(0, 4));
  if (rahmenDetails.length > 4) z.push(`… und ${rahmenDetails.length - 4} weitere Änderungen am Rahmen`);
  for (const e of einschaetzung.slice(0, 4)) z.push(`Einschätzung ${e.thema}${e.titel ? " " + e.titel : ""}: ${e.vorher ? STUFE_TEXT[e.vorher] : "offen"} → ${STUFE_TEXT[e.jetzt]}`);
  if (einschaetzung.length > 4) z.push(`… und ${einschaetzung.length - 4} weitere Einschätzungen`);
  if (schwer.length) z.push(`${anz(schwer.length, "Aufgabe", "Aufgaben")} als schwer markiert`);
  if (uebersprungen.length) z.push(`${anz(uebersprungen.length, "Aufgabe", "Aufgaben")} übersprungen`);
  if (rueckstand.length) z.push(`${anz(rueckstand.length, "offene Aufgabe", "offene Aufgaben")} aus vergangenen Einheiten`);

  const anlass = !!(neu.length || geaendert.length || entfernt.length || rahmenGeaendert || einschaetzung.length || schwer.length || uebersprungen.length || rueckstand.length || analyseNeuer);
  return {
    schema: "lerndashboard/aenderungen@1",
    erstellt: jetzt,
    plan: { id: plan.id, version: plan.version, erstellt: plan.erstellt },
    basis_bekannt: !!basis,
    material: { neu, geaendert, entfernt },
    rahmen: { geaendert: rahmenGeaendert, details: rahmenDetails, ...(texte.length ? { texte } : {}) },
    einschaetzung,
    fortschritt: { erledigt, schwer, uebersprungen, rueckstand, verschoben },
    analyse_neuer: analyseNeuer,
    anlass,
    zusammenfassung: z,
  };
}

/** a liegt nach b – als Zeitpunkt, nicht als Text ("2026-10-20" vs. "2026-10-20T19:58+02:00"); ohne b: ja */
function spaeter(a: string, b: string | undefined): boolean {
  const x = Date.parse(a), y = Date.parse(b ?? "");
  return Number.isNaN(y) || (!Number.isNaN(x) && x > y + 60_000);
}
