import type { AufgabenArt, AufgabenStatus, PlanArt, Stufe, TerminTyp } from "../shared/types";
import { parseIso, tageZwischen } from "../shared/logik";

const WT_KURZ = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const WT_LANG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export const wtKurz = (iso: string) => WT_KURZ[parseIso(iso).getDay()];
export const datumLang = (iso: string) => {
  const d = parseIso(iso);
  return `${WT_LANG[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`;
};
export const datumKurz = (iso: string) => {
  const d = parseIso(iso);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
};
export const datumMitWt = (iso: string) => `${wtKurz(iso)} ${datumKurz(iso)}`;
export const datumVoll = (iso: string) => {
  const d = parseIso(iso);
  return `${d.getDate()}. ${MON[d.getMonth()]} ${d.getFullYear()}`;
};

export function relativTag(heute: string, iso: string): string {
  const n = tageZwischen(heute, iso);
  if (n === 0) return "heute";
  if (n === 1) return "morgen";
  if (n === -1) return "gestern";
  if (n > 1 && n < 7) return `in ${n} Tagen`;
  if (n < -1) return `vor ${-n} Tagen`;
  return datumMitWt(iso);
}

export function dauer(min: number): string {
  if (!min) return "0 min";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m} min`;
  if (!m) return `${h} h`;
  return `${h} h ${m} min`;
}

export const STATUS_LABEL: Record<AufgabenStatus, string> = {
  erledigt: "Verstanden",
  schwer: "Verstanden, aber schwer",
  uebersprungen: "Übersprungen (nicht prüfungsrelevant)",
};

export const STUFE_LABEL: Record<Stufe, string> = {
  nie: "Nie gesehen",
  unsicher: "Gesehen, unsicher",
  mit_anleitung: "Mit Anleitung",
  sicher: "Sitzt sicher",
};
export const STUFEN: Stufe[] = ["nie", "unsicher", "mit_anleitung", "sicher"];

export const ART_LABEL: Record<AufgabenArt, string> = {
  theorie: "Theorie",
  einstieg: "Einstieg",
  uebung: "Übung",
  klausuraufgabe: "Klausuraufgabe",
  probeklausur: "Probeklausur",
  wiederholung: "Wiederholung",
  anki: "Anki",
  video: "Video",
  lesen: "Lesen",
  sonstiges: "Sonstiges",
};

export const PLAN_ART_LABEL: Record<PlanArt, string> = {
  schnellplan: "Schnellplan",
  klausur: "Klausurplan",
  langzeit: "Langzeitplan",
};

export const TERMIN_LABEL: Record<TerminTyp, string> = {
  klausur: "Klausur",
  bonustest: "Bonustest",
  testat: "Testat",
  abgabe: "Abgabe",
  muendlich: "Mündliche Prüfung",
  sonstiges: "Termin",
};

export const groesse = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);
