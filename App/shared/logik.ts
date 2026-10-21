import type { Einheit, Fortschritt, ModulZustand, Plan, AufgabenFortschritt, Aufgabe } from "./types";

export const einheitKey = (planId: string, einheitId: string) => `${planId}/${einheitId}`;
export const aufgabeKey = (planId: string, einheitId: string, aufgabeId: string) => `${planId}/${einheitId}/${aufgabeId}`;

/** Wirksames Datum einer Einheit: Verschiebung gilt nur, solange das Plan-Datum unverändert ist. */
export function wirksamesDatum(plan: Plan, e: Einheit, f: Fortschritt): { datum: string; verschoben: boolean } {
  const v = f.verschiebungen[einheitKey(plan.id, e.id)];
  if (v && v.von === e.datum && v.nach !== e.datum) return { datum: v.nach, verschoben: true };
  return { datum: e.datum, verschoben: false };
}

export interface EinheitInfo {
  modulId: string;
  modulTitel: string;
  farbe: string;
  plan: Plan;
  einheit: Einheit;
  datum: string;
  verschoben: boolean;
  /** Aufgaben-Schlüssel; Einheiten ohne Aufgaben haben genau einen Pseudo-Schlüssel */
  keys: string[];
  erledigt: number;
  gesamt: number;
  minutenGeplant: number;
  minutenIst: number;
}

const FARBEN = ["#2846B8", "#0F7B6C", "#B8562A", "#7A3FB0", "#1F7A3A", "#B03A62", "#5B6B1F", "#2F6F9F"];
export function modulFarbe(m: ModulZustand, index: number) {
  return m.modul?.farbe ?? FARBEN[index % FARBEN.length];
}

export function istAbgeschlossen(fp?: AufgabenFortschritt) {
  return !!fp;
}

export function alleEinheiten(module: ModulZustand[], opts: { archivierteZeigen?: boolean } = {}): EinheitInfo[] {
  const out: EinheitInfo[] = [];
  module.forEach((m, mi) => {
    const farbe = modulFarbe(m, mi);
    for (const plan of m.plaene) {
      if (plan.archiviert && !opts.archivierteZeigen) continue;
      for (const e of plan.einheiten) {
        const { datum, verschoben } = wirksamesDatum(plan, e, m.fortschritt);
        const aufg = e.aufgaben ?? [];
        const keys = aufg.length ? aufg.map((a) => aufgabeKey(plan.id, e.id, a.id)) : [einheitKey(plan.id, e.id)];
        let erledigt = 0;
        let minutenIst = 0;
        for (const k of keys) {
          const fp = m.fortschritt.aufgaben[k];
          if (istAbgeschlossen(fp)) erledigt++;
          if (fp?.minuten) minutenIst += fp.minuten;
        }
        const minutenGeplant = e.dauer_min ?? aufg.reduce((s, a) => s + (a.dauer_min ?? 0), 0);
        out.push({
          modulId: m.id,
          modulTitel: m.modul?.titel ?? m.id,
          farbe,
          plan,
          einheit: e,
          datum,
          verschoben,
          keys,
          erledigt,
          gesamt: keys.length,
          minutenGeplant,
          minutenIst,
        });
      }
    }
  });
  out.sort((a, b) => (a.datum + (a.einheit.uhrzeit ?? "99")).localeCompare(b.datum + (b.einheit.uhrzeit ?? "99")));
  return out;
}

export function aufgabeMitKey(info: EinheitInfo): { aufgabe: Aufgabe | null; key: string }[] {
  const aufg = info.einheit.aufgaben ?? [];
  if (!aufg.length) return [{ aufgabe: null, key: info.keys[0] }];
  return aufg.map((a, i) => ({ aufgabe: a, key: info.keys[i] }));
}

/* ---------- Datumshilfen (lokale Zeit) ---------- */

export function isoHeute(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const t = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${t}`;
}
export function parseIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addTage(s: string, n: number): string {
  const d = parseIso(s);
  d.setDate(d.getDate() + n);
  return isoHeute(d);
}
export function tageZwischen(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}
export function wochenStart(s: string): string {
  const d = parseIso(s);
  const wt = (d.getDay() + 6) % 7; // Mo = 0
  return addTage(s, -wt);
}
export function kalenderwoche(s: string): number {
  const d = parseIso(s);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yStart.getTime()) / 86400000 + 1) / 7);
}
