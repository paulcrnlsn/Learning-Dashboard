/**
 * Datenkontrakt Lerndashboard (Schema-Version 1)
 *
 * Schreibrechte – strikt getrennt, damit Claude und das Dashboard sich nie gegenseitig überschreiben:
 *   Claude schreibt:    Lernprogramm/00_Status/modul.json, Lernprogramm/03_Plan/*.plan.json
 *   Dashboard schreibt: Lernprogramm/00_Status/planung.json, Lernprogramm/06_Fortschritt/fortschritt.json,
 *                       <Wurzel>/einstellungen.json
 *
 * Alle Pfade sind relativ zum Modulordner (Module/<Modul>/), Datumsangaben ISO "JJJJ-MM-TT".
 */

export type ISODate = string; // "2026-10-21"
export type Wochentag = "mo" | "di" | "mi" | "do" | "fr" | "sa" | "so";

export type TerminTyp = "klausur" | "bonustest" | "testat" | "abgabe" | "muendlich" | "sonstiges";

export interface Termin {
  id: string;
  typ: TerminTyp;
  titel: string;
  datum: ISODate;
  uhrzeit?: string; // "09:00"
  dauer_min?: number;
  ort?: string;
  hinweis?: string;
}

export interface DateiRef {
  pfad: string; // relativ zum Modulordner
  seite?: number; // 1-basiert (physische PDF-Seite)
  titel?: string;
}

export type Relevanz = "hoch" | "mittel" | "niedrig";

export interface Thema {
  id: string; // "T01"
  titel: string;
  beschreibung?: string;
  voraussetzungen?: string[];
  relevanz?: Relevanz;
  relevanz_geschaetzt?: boolean;
  aufwand_stunden?: number; // Aufwand bis Klausurreife bei Stufe "nie gesehen"
  kernkompetenzen?: string[];
  dokumente?: DateiRef[];
}

export type DokumentTyp =
  | "zusammenfassung"
  | "lernplan"
  | "formelsammlung"
  | "rezepte"
  | "anki"
  | "analyse"
  | "probeklausur"
  | "status"
  | "sonstiges";

export interface Dokument extends DateiRef {
  id: string;
  titel: string;
  typ: DokumentTyp;
  themen?: string[];
}

export type HilfsmittelProfil = "closed_book" | "gestellte_fs" | "eigene_fs" | "open_book" | "muendlich";

/** Ergebnis des Laufs „Vorbereiten“ */
export interface Analyse {
  stand: ISODate;
  zusammenfassung?: string; // Markdown, wenige Sätze
  material?: { dateien?: number; kategorien?: { name: string; anzahl: number }[] };
  evidenz?: string; // z. B. "3 Altklausuren (WS23–WS25), Übungen 1–12 mit Lösungen"
  aufwand_stunden?: number; // Gesamtaufwand bis Klausurreife (Ausgangslage „nie gesehen“)
  vorschlaege?: {
    termine?: Termin[];
    hilfsmittel?: HilfsmittelProfil;
    hilfsmittel_detail?: string;
  };
  hinweise?: string[]; // Auffälligkeiten, offene Fragen
}

export interface Modul {
  schema: "lerndashboard/modul@1";
  titel: string;
  langtitel?: string;
  semester?: string;
  farbe?: string;
  termine?: Termin[];
  themen?: Thema[];
  dokumente?: Dokument[];
  links?: { titel: string; url: string }[];
  analyse?: Analyse;
  aktualisiert?: string;
}

/* ---------- Planungsparameter (Dashboard schreibt) ---------- */

export interface Zeitraum {
  id: string;
  von: ISODate;
  bis: ISODate;
  grund?: string;
}

export interface Intensivphase extends Zeitraum {
  stunden_pro_tag?: number;
  tage_pro_woche?: number;
}

export interface Planung {
  schema: "lerndashboard/planung@1";
  aktualisiert?: string;
  lernstart?: ISODate;
  lernende?: ISODate; // Standard: Tag vor der Klausur
  termine: Termin[];
  pensum: {
    max_termine_pro_woche: number;
    min_dauer_min: number;
    max_dauer_min: number;
    /** Feste Lerntage, die du festlegst – Claude plant nur an diesen Tagen */
    lerntage?: Wochentag[];
    tageszeit?: "morgens" | "mittags" | "nachmittags" | "abends" | "egal";
  };
  sperrzeiten: Zeitraum[];
  intensivphasen: Intensivphase[];
  hilfsmittel?: HilfsmittelProfil;
  hilfsmittel_detail?: string;
  vorlesung?: "ignorieren" | "vorarbeiten" | "nachziehen";
  aufgabenstil?: "viele_leichte" | "ausgewogen" | "wenige_schwere";
  probeklausur?: "frueh" | "spaet";
  hinweise?: string;
}

export interface Einstellungen {
  schema: "lerndashboard/einstellungen@1";
  claude: {
    modell?: string; // "" = Standard der Claude-Code-Installation
    projekt_url?: string;
    /** Optional: fester Pfad zu claude, falls die automatische Suche ihn nicht findet */
    pfad?: string;
  };
  aktualisiert?: string;
}

/* ---------- Plan (Claude schreibt) ---------- */

export type PlanArt = "schnellplan" | "klausur" | "langzeit";
export type AufgabenArt =
  | "theorie"
  | "einstieg"
  | "uebung"
  | "klausuraufgabe"
  | "probeklausur"
  | "wiederholung"
  | "anki"
  | "video"
  | "lesen"
  | "sonstiges";

export interface Aufgabe {
  id: string;
  titel: string;
  art?: AufgabenArt;
  dauer_min?: number;
  prio?: "P1" | "P2" | "P3";
  themen?: string[];
  quelle?: DateiRef;
  loesung?: DateiRef;
  hinweis?: string;
}

export interface Einheit {
  id: string;
  datum: ISODate;
  titel: string;
  uhrzeit?: string;
  dauer_min?: number;
  themen?: string[];
  phase?: string; // Phasen-ID oder Freitext
  ziel?: string;
  ablauf?: string; // Markdown: Ablauf, Pausen, Methode
  aufgaben?: Aufgabe[];
  /** Von „Aktualisieren“ geändert oder neu eingefügt – Version und Grund in einem Satz */
  aenderung?: { version: number; grund: string };
}

export interface Meilenstein {
  id: string;
  titel: string;
  datum: ISODate;
  themen?: string[];
  kriterium?: string;
}

export interface Phase {
  id: string;
  titel: string;
  von: ISODate;
  bis: ISODate;
  art: "regulaer" | "intensiv" | "sperre" | "pruefung";
  beschreibung?: string;
}

export interface Plan {
  schema: "lerndashboard/plan@1";
  id: string;
  titel: string;
  art: PlanArt;
  modus?: "sprint" | "kurzzeit" | "langzeit";
  termin?: string;
  version?: number;
  erstellt?: string;
  zeitraum: { start: ISODate; ende: ISODate };
  geplant_bis?: ISODate;
  /** Stand der Eingaben, auf denen der Plan beruht – erkennt veraltete Pläne */
  basis?: { planung?: string; einschaetzung?: string };
  strategie?: string; // Markdown: Begründung, Pensumwahl, Annahmen
  anhang?: string; // Markdown: Aufgabenkompass, Auswendig-Checkliste, Prüfungstaktik (für die Druckfassung)
  phasen?: Phase[];
  dokumente?: DateiRef[];
  budget?: {
    stunden_pro_woche?: number;
    slots?: { wochentag: Wochentag; start?: string; dauer_min: number }[];
  };
  meilensteine?: Meilenstein[];
  einheiten: Einheit[];
  archiviert?: boolean;
}

/* ---------- Fortschritt (Dashboard schreibt) ---------- */

/** erledigt = verstanden; schwer = verstanden, aber sehr schwer; uebersprungen = bewusst ausgelassen, weil nicht prüfungsrelevant */
export type AufgabenStatus = "erledigt" | "schwer" | "uebersprungen";
export type Stufe = "nie" | "unsicher" | "mit_anleitung" | "sicher";

export interface AufgabenFortschritt {
  status: AufgabenStatus;
  am: string;
  minuten?: number;
  notiz?: string;
}

export interface Verschiebung {
  von: ISODate;
  nach: ISODate;
  am: string;
}

export interface Fortschritt {
  schema: "lerndashboard/fortschritt@1";
  aufgaben: Record<string, AufgabenFortschritt>;
  verschiebungen: Record<string, Verschiebung>;
  themen: Record<string, { stufe: Stufe; am: ISODate }[]>;
  /** Kurs abgeschlossen (z. B. Prüfung bestanden) – erscheint dann nicht mehr in der ToDo-Liste */
  abgeschlossen?: ISODate;
  aktualisiert?: string;
}

/* ---------- Inventar (Claude schreibt, Lauf „Vorbereiten“) ---------- */

export type Extraktion = "text" | "ocr" | "visuell" | "teilweise" | "nicht_lesbar" | "ignoriert";

export interface InventarEintrag {
  pfad: string; // "Material/…", relativ zum Modulordner
  sha256?: string;
  kategorie?: string; // Skript, Übung, Lösung, Altklausur, Formelsammlung, Organisatorisches, Sonstiges
  seiten?: number;
  extraktion: Extraktion;
  verlaesslichkeit?: "hoch" | "mittel" | "niedrig";
  aufgaben?: number; // Anzahl Aufgaben aus dieser Datei im Aufgabenregister
  hinweis?: string;
}

export interface Inventar {
  schema: "lerndashboard/inventar@1";
  stand: ISODate;
  dateien: InventarEintrag[];
}

/* ---------- API ---------- */

export interface Problem {
  datei: string;
  pfad?: string;
  meldung: string;
  schwere: "fehler" | "warnung";
}

export interface ModulZustand {
  id: string;
  ordner: string;
  modul: Modul | null;
  plaene: Plan[];
  fortschritt: Fortschritt;
  planung: Planung | null;
  dokumenteGefunden: { pfad: string; groesse: number; geaendert: number }[];
  materialDateien: number;
  materialPfade: string[];
  inventar: Inventar | null;
  /** Eigene Links zum Kurs (Moodle usw.), vom Dashboard in 00_Status/links.json */
  links: KursLink[];
  /** Formelblatt/Formelsammlung des Kurses: von dir festgelegt (links.json) oder automatisch erkannt */
  formelblatt: { pfad: string; quelle: "festgelegt" | "erkannt" } | null;
  /** Größe und Änderungszeit je Material-Datei (für den Vergleich mit dem letzten Plan) */
  materialInfo: { pfad: string; groesse: number; geaendert: number }[];
  /** Material-Dateien, die nur Zeitstempel/Größe, aber nicht den Inhalt (SHA-256) seit dem Plan geändert haben */
  materialGleich: string[];
  planBasis: PlanBasis | null;
  hatLernprogramm: boolean;
  probleme: Problem[];
}

export type Auftrag = "vorbereiten" | "planen" | "aktualisieren";

/** Stand der Eingaben beim letzten erfolgreichen Planen/Aktualisieren (00_Status/laeufe/plan_basis.json) */
export interface PlanBasis {
  schema: "lerndashboard/planbasis@1";
  /** Start des Laufs, auf dem der Plan beruht */
  zeit: string;
  /** Plan nach dem Lauf – nur gültig, solange der aktive Plan noch genau dieser ist */
  plan: { id: string; version?: number; erstellt?: string };
  planung: Planung | null;
  themen: Record<string, Stufe>;
  material: Record<string, { groesse: number; geaendert: number; sha256?: string }>;
}

/** Was sich seit dem aktiven Plan geändert hat (00_Status/aenderungen.json, Eingabe für „Aktualisieren“) */
export interface Aenderungen {
  schema: "lerndashboard/aenderungen@1";
  erstellt: string;
  plan: { id: string; version?: number; erstellt?: string };
  /** true: exakter Vergleich mit dem gespeicherten Stand des letzten Laufs; false: über Zeitstempel geschätzt */
  basis_bekannt: boolean;
  material: { neu: string[]; geaendert: string[]; entfernt: string[] };
  rahmen: {
    geaendert: boolean;
    details: string[];
    /** Freitexte (Hinweise für Claude, Hilfsmittel-Details) ungekürzt, alt und neu */
    texte?: { feld: "hinweise" | "hilfsmittel_detail"; vorher: string; jetzt: string }[];
  };
  einschaetzung: { thema: string; titel?: string; vorher?: Stufe; jetzt: Stufe }[];
  fortschritt: { erledigt: number; schwer: string[]; uebersprungen: string[]; rueckstand: string[]; verschoben: number };
  analyse_neuer: boolean;
  /** Gibt es überhaupt etwas einzuarbeiten? */
  anlass: boolean;
  zusammenfassung: string[];
}

export interface KursLink {
  titel: string;
  url: string;
}

export interface KursLinks {
  schema: "lerndashboard/links@1";
  links: KursLink[];
  /** Pfad des Formelblatts relativ zum Modulordner, wenn von Hand festgelegt */
  formelblatt?: string;
  aktualisiert?: string;
}

export interface LaufEreignis {
  zeit: number;
  art: "text" | "werkzeug" | "info" | "fehler";
  text: string;
}

export interface Lauf {
  id: string;
  modul: string;
  auftrag: Auftrag;
  start: number;
  ende?: number;
  status: "laeuft" | "fertig" | "fehler" | "abgebrochen" | "pausiert";
  ereignisse: LaufEreignis[];
  session_id?: string; // Claude-Code-Session, für --resume
  versuch?: number;
  limit?: string; // Meldung des Nutzungslimits
  fortsetzen_um?: number; // geplanter automatischer Neustart (ms)
  todos?: { text: string; status: string }[];
  /** Freitext-Zusatzanweisung des Nutzers für genau diesen Lauf */
  anweisung?: string;
  ergebnis?: string;
  kosten_usd?: number;
}

export interface ClaudeInfo {
  verfuegbar: boolean;
  pfad?: string;
  version?: string;
  /** aus `claude auth status`: claude.ai = Abo, api_key/api_key_helper = API-Abrechnung */
  anmeldung?: string;
  angemeldet?: boolean;
  fehler?: string;
}

export interface AppZustand {
  root: string;
  moduleDir: string;
  plattform: string;
  module: ModulZustand[];
  einstellungen: Einstellungen;
  claude: ClaudeInfo;
  laeufe: Lauf[];
  erzeugt: string;
  stand?: number;
  version?: string;
}

export interface DateiEintrag {
  pfad: string;
  name: string;
  typ: "datei" | "ordner";
  groesse?: number;
  geaendert?: number;
  kinder?: DateiEintrag[];
}

export type FortschrittOp =
  | { op: "aufgabe"; key: string; status: AufgabenStatus | null; minuten?: number; notiz?: string }
  | { op: "minuten"; key: string; minuten: number }
  | { op: "verschieben"; key: string; von: ISODate; nach: ISODate | null }
  | { op: "thema"; id: string; stufe: Stufe }
  | { op: "abschluss"; am: ISODate | null };

export const STANDARD_PLANUNG = (heute: ISODate): Planung => ({
  schema: "lerndashboard/planung@1",
  lernstart: heute,
  termine: [],
  pensum: { max_termine_pro_woche: 2, min_dauer_min: 120, max_dauer_min: 180, lerntage: ["di", "sa"], tageszeit: "egal" },
  sperrzeiten: [],
  intensivphasen: [],
  vorlesung: "ignorieren",
  aufgabenstil: "ausgewogen",
  probeklausur: "spaet",
});

export const STANDARD_EINSTELLUNGEN = (): Einstellungen => ({
  schema: "lerndashboard/einstellungen@1",
  claude: { modell: "", projekt_url: "" },
});
