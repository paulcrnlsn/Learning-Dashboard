import type { Modul, Plan, Fortschritt, Problem, Planung, Einstellungen, Zeitraum, Termin, Wochentag, KursLink } from "./types";
import { STANDARD_PLANUNG, STANDARD_EINSTELLUNGEN } from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const WOCHENTAGE = ["mo", "di", "mi", "do", "fr", "sa", "so"];
const TERMIN_TYPEN = ["klausur", "bonustest", "testat", "abgabe", "muendlich", "sonstiges"];
const PLAN_ARTEN = ["schnellplan", "klausur", "langzeit"];
const AUFGABEN_ARTEN = [
  "theorie", "einstieg", "uebung", "klausuraufgabe", "probeklausur",
  "wiederholung", "anki", "video", "lesen", "sonstiges",
];
const HILFSMITTEL = ["closed_book", "gestellte_fs", "eigene_fs", "open_book", "muendlich"];
const DOK_TYPEN = [
  "zusammenfassung", "lernplan", "formelsammlung", "rezepte", "anki",
  "analyse", "probeklausur", "status", "sonstiges",
];

export function isValidDate(s: unknown): s is string {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

class Sammler {
  probleme: Problem[] = [];
  constructor(private datei: string) {}
  fehler(pfad: string, meldung: string) {
    this.probleme.push({ datei: this.datei, pfad, meldung, schwere: "fehler" });
  }
  warnung(pfad: string, meldung: string) {
    this.probleme.push({ datei: this.datei, pfad, meldung, schwere: "warnung" });
  }
  str(obj: any, key: string, pfad: string, pflicht = true) {
    const v = obj?.[key];
    if (v === undefined || v === null) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return;
    }
    if (typeof v !== "string" || (pflicht && v.trim() === "")) this.fehler(`${pfad}.${key}`, "muss ein nicht-leerer String sein");
  }
  datum(obj: any, key: string, pfad: string, pflicht = true) {
    const v = obj?.[key];
    if (v === undefined) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return;
    }
    if (!isValidDate(v)) this.fehler(`${pfad}.${key}`, `ungültiges Datum "${v}" (erwartet JJJJ-MM-TT)`);
  }
  zeit(obj: any, key: string, pfad: string) {
    const v = obj?.[key];
    if (v !== undefined && (typeof v !== "string" || !TIME_RE.test(v))) this.fehler(`${pfad}.${key}`, `ungültige Uhrzeit "${v}" (erwartet HH:MM)`);
  }
  zahl(obj: any, key: string, pfad: string) {
    const v = obj?.[key];
    if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) this.fehler(`${pfad}.${key}`, "muss eine Zahl ≥ 0 sein");
  }
  enumf(obj: any, key: string, pfad: string, werte: string[], pflicht = false) {
    const v = obj?.[key];
    if (v === undefined) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return;
    }
    if (!werte.includes(v)) this.fehler(`${pfad}.${key}`, `"${v}" ist nicht erlaubt (${werte.join(", ")})`);
  }
  arr(obj: any, key: string, pfad: string, pflicht = false): any[] {
    const v = obj?.[key];
    if (v === undefined) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return [];
    }
    if (!Array.isArray(v)) {
      this.fehler(`${pfad}.${key}`, "muss ein Array sein");
      return [];
    }
    return v;
  }
  dateiRef(ref: any, pfad: string, dateiExistiert?: (p: string) => boolean) {
    if (ref === undefined) return;
    if (typeof ref !== "object" || ref === null) return this.fehler(pfad, "muss ein Objekt {pfad, seite?} sein");
    this.str(ref, "pfad", pfad);
    if (typeof ref.pfad === "string") {
      if (ref.pfad.startsWith("/") || ref.pfad.split("/").includes("..")) this.fehler(`${pfad}.pfad`, "Pfad muss relativ zum Modulordner sein (ohne / am Anfang und ohne ..)");
      else if (dateiExistiert && !dateiExistiert(ref.pfad)) this.warnung(`${pfad}.pfad`, `Datei nicht gefunden: ${ref.pfad}`);
    }
    if (ref.seite !== undefined && (!Number.isInteger(ref.seite) || ref.seite < 1)) this.fehler(`${pfad}.seite`, "muss eine ganze Zahl ≥ 1 sein");
  }
  eindeutig(ids: unknown[], pfad: string, was: string) {
    const gesehen = new Set<unknown>();
    for (const id of ids) {
      if (gesehen.has(id)) this.fehler(pfad, `${was}-ID "${String(id)}" ist doppelt`);
      gesehen.add(id);
    }
  }
}

export function validateModul(m: any, datei: string, dateiExistiert?: (p: string) => boolean): Problem[] {
  const s = new Sammler(datei);
  if (typeof m !== "object" || m === null || Array.isArray(m)) {
    s.fehler("$", "Wurzel muss ein JSON-Objekt sein");
    return s.probleme;
  }
  if (m.schema !== "lerndashboard/modul@1") s.fehler("$.schema", 'muss "lerndashboard/modul@1" sein');
  s.str(m, "titel", "$");
  if (m.farbe !== undefined && !/^#[0-9a-fA-F]{6}$/.test(m.farbe)) s.fehler("$.farbe", "muss Hex-Farbe #RRGGBB sein");

  const termine = s.arr(m, "termine", "$");
  termine.forEach((t, i) => {
    const p = `$.termine[${i}]`;
    s.str(t, "id", p);
    s.enumf(t, "typ", p, TERMIN_TYPEN, true);
    s.str(t, "titel", p);
    s.datum(t, "datum", p);
    s.zeit(t, "uhrzeit", p);
    s.zahl(t, "dauer_min", p);
  });
  s.eindeutig(termine.map((t) => t?.id), "$.termine", "Termin");

  const themen = s.arr(m, "themen", "$");
  const themenIds = new Set(themen.map((t) => t?.id));
  themen.forEach((t, i) => {
    const p = `$.themen[${i}]`;
    s.str(t, "id", p);
    s.str(t, "titel", p);
    s.enumf(t, "relevanz", p, ["hoch", "mittel", "niedrig"]);
    for (const v of s.arr(t, "voraussetzungen", p)) {
      if (!themenIds.has(v)) s.fehler(`${p}.voraussetzungen`, `unbekannte Themen-ID "${v}"`);
      if (v === t?.id) s.fehler(`${p}.voraussetzungen`, "Thema kann nicht Voraussetzung von sich selbst sein");
    }
    s.arr(t, "dokumente", p).forEach((d, j) => s.dateiRef(d, `${p}.dokumente[${j}]`, dateiExistiert));
    s.zahl(t, "aufwand_stunden", p);
    s.arr(t, "kernkompetenzen", p);
  });
  s.eindeutig(themen.map((t) => t?.id), "$.themen", "Themen");
  // Zyklus in Voraussetzungen?
  const graph = new Map<string, string[]>(themen.map((t) => [t?.id, Array.isArray(t?.voraussetzungen) ? t.voraussetzungen : []]));
  const farbe = new Map<string, number>();
  const besuch = (id: string): boolean => {
    farbe.set(id, 1);
    for (const n of graph.get(id) ?? []) {
      const f = farbe.get(n) ?? 0;
      if (f === 1) return true;
      if (f === 0 && graph.has(n) && besuch(n)) return true;
    }
    farbe.set(id, 2);
    return false;
  };
  for (const id of graph.keys()) if ((farbe.get(id) ?? 0) === 0 && besuch(id)) {
    s.fehler("$.themen", `Zyklus in den Voraussetzungen (beteiligt: ${id})`);
    break;
  }

  const doks = s.arr(m, "dokumente", "$");
  doks.forEach((d, i) => {
    const p = `$.dokumente[${i}]`;
    s.str(d, "id", p);
    s.str(d, "titel", p);
    s.enumf(d, "typ", p, DOK_TYPEN, true);
    s.dateiRef(d, p, dateiExistiert);
    for (const t of s.arr(d, "themen", p)) if (!themenIds.has(t)) s.warnung(`${p}.themen`, `unbekannte Themen-ID "${t}"`);
  });
  s.eindeutig(doks.map((d) => d?.id), "$.dokumente", "Dokument");
  if (m.analyse !== undefined) {
    const a = m.analyse;
    if (typeof a !== "object" || a === null) s.fehler("$.analyse", "muss ein Objekt sein");
    else {
      s.datum(a, "stand", "$.analyse");
      s.zahl(a, "aufwand_stunden", "$.analyse");
      s.arr(a, "hinweise", "$.analyse");
      if (a.vorschlaege) {
        s.enumf(a.vorschlaege, "hilfsmittel", "$.analyse.vorschlaege", HILFSMITTEL);
        s.arr(a.vorschlaege, "termine", "$.analyse.vorschlaege").forEach((t, i) => {
          const p = `$.analyse.vorschlaege.termine[${i}]`;
          s.str(t, "id", p);
          s.enumf(t, "typ", p, TERMIN_TYPEN, true);
          s.str(t, "titel", p);
          s.datum(t, "datum", p);
        });
      }
    }
  }
  return s.probleme;
}

export function validatePlan(
  pl: any,
  datei: string,
  ctx: { modul?: Modul | null; erwarteteId?: string; dateiExistiert?: (p: string) => boolean } = {},
): Problem[] {
  const s = new Sammler(datei);
  if (typeof pl !== "object" || pl === null || Array.isArray(pl)) {
    s.fehler("$", "Wurzel muss ein JSON-Objekt sein");
    return s.probleme;
  }
  if (pl.schema !== "lerndashboard/plan@1") s.fehler("$.schema", 'muss "lerndashboard/plan@1" sein');
  s.str(pl, "id", "$");
  if (ctx.erwarteteId && pl.id !== ctx.erwarteteId) s.fehler("$.id", `muss dem Dateinamen entsprechen ("${ctx.erwarteteId}")`);
  if (typeof pl.id === "string" && !/^[a-z0-9][a-z0-9-]*$/.test(pl.id)) s.fehler("$.id", "nur Kleinbuchstaben, Ziffern und Bindestriche");
  s.str(pl, "titel", "$");
  s.enumf(pl, "art", "$", PLAN_ARTEN, true);
  s.enumf(pl, "modus", "$", ["sprint", "kurzzeit", "langzeit"]);
  if (!pl.zeitraum || typeof pl.zeitraum !== "object") s.fehler("$.zeitraum", "Pflichtfeld fehlt ({start, ende})");
  else {
    s.datum(pl.zeitraum, "start", "$.zeitraum");
    s.datum(pl.zeitraum, "ende", "$.zeitraum");
    if (isValidDate(pl.zeitraum.start) && isValidDate(pl.zeitraum.ende) && pl.zeitraum.start > pl.zeitraum.ende)
      s.fehler("$.zeitraum", "start liegt nach ende");
  }
  s.datum(pl, "geplant_bis", "$", false);

  const themenIds = new Set((ctx.modul?.themen ?? []).map((t) => t.id));
  const pruefeThemen = (arr: any[], p: string) => {
    if (!ctx.modul) return;
    for (const t of arr) if (!themenIds.has(t)) s.warnung(p, `Themen-ID "${t}" fehlt in modul.json`);
  };

  if (pl.termin !== undefined && ctx.modul) {
    if (!(ctx.modul.termine ?? []).some((t) => t.id === pl.termin)) s.fehler("$.termin", `Termin-ID "${pl.termin}" fehlt in modul.json`);
  }
  if (pl.budget !== undefined) {
    s.zahl(pl.budget, "stunden_pro_woche", "$.budget");
    s.arr(pl.budget, "slots", "$.budget").forEach((sl, i) => {
      const p = `$.budget.slots[${i}]`;
      s.enumf(sl, "wochentag", p, WOCHENTAGE, true);
      s.zeit(sl, "start", p);
      s.zahl(sl, "dauer_min", p);
    });
  }
  s.arr(pl, "phasen", "$").forEach((ph, i) => {
    const p = `$.phasen[${i}]`;
    s.str(ph, "id", p);
    s.str(ph, "titel", p);
    s.datum(ph, "von", p);
    s.datum(ph, "bis", p);
    s.enumf(ph, "art", p, ["regulaer", "intensiv", "sperre", "pruefung"], true);
    if (isValidDate(ph?.von) && isValidDate(ph?.bis) && ph.von > ph.bis) s.fehler(p, "von liegt nach bis");
  });
  s.arr(pl, "dokumente", "$").forEach((d, i) => s.dateiRef(d, `$.dokumente[${i}]`, ctx.dateiExistiert));
  if (pl.strategie !== undefined && typeof pl.strategie !== "string") s.fehler("$.strategie", "muss ein Markdown-String sein");
  if (pl.anhang !== undefined && typeof pl.anhang !== "string") s.fehler("$.anhang", "muss ein Markdown-String sein");
  const ms = s.arr(pl, "meilensteine", "$");
  ms.forEach((m, i) => {
    const p = `$.meilensteine[${i}]`;
    s.str(m, "id", p);
    s.str(m, "titel", p);
    s.datum(m, "datum", p);
    pruefeThemen(s.arr(m, "themen", p), `${p}.themen`);
  });
  s.eindeutig(ms.map((m) => m?.id), "$.meilensteine", "Meilenstein");

  const einheiten = s.arr(pl, "einheiten", "$", true);
  einheiten.forEach((e, i) => {
    const p = `$.einheiten[${i}]`;
    s.str(e, "id", p);
    if (typeof e?.id === "string" && e.id.includes("/")) s.fehler(`${p}.id`, 'darf kein "/" enthalten');
    s.datum(e, "datum", p);
    s.str(e, "titel", p);
    s.zeit(e, "uhrzeit", p);
    s.zahl(e, "dauer_min", p);
    if (e?.ablauf !== undefined && typeof e.ablauf !== "string") s.fehler(`${p}.ablauf`, "muss ein Markdown-String sein");
    if (e?.aenderung !== undefined) {
      const ae = e.aenderung;
      if (!ae || typeof ae !== "object" || !Number.isInteger(ae.version) || typeof ae.grund !== "string") s.fehler(`${p}.aenderung`, 'erwartet {"version": <Zahl>, "grund": "<Satz>"}');
      else if (pl.version !== undefined && ae.version > pl.version) s.warnung(`${p}.aenderung.version`, `${ae.version} ist größer als die Planversion ${pl.version}`);
    }
    pruefeThemen(s.arr(e, "themen", p), `${p}.themen`);
    if (pl.zeitraum && isValidDate(e?.datum) && isValidDate(pl.zeitraum.start) && isValidDate(pl.zeitraum.ende)) {
      if (e.datum < pl.zeitraum.start || e.datum > pl.zeitraum.ende) s.warnung(`${p}.datum`, `${e.datum} liegt außerhalb des Planzeitraums`);
    }
    const aufg = s.arr(e, "aufgaben", p);
    let summe = 0;
    aufg.forEach((a, j) => {
      const q = `${p}.aufgaben[${j}]`;
      s.str(a, "id", q);
      if (typeof a?.id === "string" && a.id.includes("/")) s.fehler(`${q}.id`, 'darf kein "/" enthalten');
      s.str(a, "titel", q);
      s.enumf(a, "art", q, AUFGABEN_ARTEN);
      s.enumf(a, "prio", q, ["P1", "P2", "P3"]);
      s.zahl(a, "dauer_min", q);
      if (typeof a?.dauer_min === "number") summe += a.dauer_min;
      pruefeThemen(s.arr(a, "themen", q), `${q}.themen`);
      s.dateiRef(a?.quelle, `${q}.quelle`, ctx.dateiExistiert);
      s.dateiRef(a?.loesung, `${q}.loesung`, ctx.dateiExistiert);
    });
    s.eindeutig(aufg.map((a) => a?.id), `${p}.aufgaben`, "Aufgaben");
    if (typeof e?.dauer_min === "number" && summe > e.dauer_min * 1.25 && summe - e.dauer_min > 15)
      s.warnung(`${p}.dauer_min`, `Aufgaben summieren sich auf ${summe} min, Einheit hat ${e.dauer_min} min`);
  });
  s.eindeutig(einheiten.map((e) => e?.id), "$.einheiten", "Einheiten");
  return s.probleme;
}

export function normalizeFortschritt(f: any): Fortschritt {
  const out: Fortschritt = { schema: "lerndashboard/fortschritt@1", aufgaben: {}, verschiebungen: {}, themen: {} };
  if (!f || typeof f !== "object") return out;
  if (f.aufgaben && typeof f.aufgaben === "object") {
    // Ältere Stati (v2.2 und früher) auf die drei aktuellen abbilden
    for (const [k, v] of Object.entries<any>(f.aufgaben)) {
      if (!v || typeof v !== "object") continue;
      const status = v.status === "mit_hilfe" || v.status === "nicht_geschafft" ? "schwer" : v.status;
      if (["erledigt", "schwer", "uebersprungen"].includes(status)) out.aufgaben[k] = { ...v, status };
    }
  }
  if (f.verschiebungen && typeof f.verschiebungen === "object") out.verschiebungen = f.verschiebungen;
  if (f.themen && typeof f.themen === "object") out.themen = f.themen;
  if (typeof f.aktualisiert === "string") out.aktualisiert = f.aktualisiert;
  if (isValidDate(f.abgeschlossen)) out.abgeschlossen = f.abgeschlossen;
  return out;
}

export function validatePlanIdsAcross(plaene: Plan[], datei: string): Problem[] {
  const s = new Sammler(datei);
  s.eindeutig(plaene.map((p) => p.id), "$", "Plan");
  return s.probleme;
}

/* ---------- Eingaben aus dem Dashboard bereinigen ---------- */

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : undefined);
const zahl = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

function zeitraeume(v: unknown): Zeitraum[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((z) => z && isValidDate(z.von) && isValidDate(z.bis) && z.von <= z.bis)
    .map((z, i) => ({ id: str(z.id, 40) || `z${i + 1}`, von: z.von, bis: z.bis, ...(str(z.grund, 120) ? { grund: str(z.grund, 120) } : {}) }));
}

function termine(v: unknown): Termin[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((t) => t && isValidDate(t.datum) && TERMIN_TYPEN.includes(t.typ))
    .map((t, i) => ({
      id: (str(t.id, 40) || `termin-${i + 1}`).replace(/[^a-z0-9-]/gi, "-").toLowerCase(),
      typ: t.typ,
      titel: str(t.titel, 120) || "Termin",
      datum: t.datum,
      ...(typeof t.uhrzeit === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.uhrzeit) ? { uhrzeit: t.uhrzeit } : {}),
      ...(typeof t.dauer_min === "number" && t.dauer_min > 0 ? { dauer_min: Math.round(t.dauer_min) } : {}),
      ...(str(t.ort, 120) ? { ort: str(t.ort, 120) } : {}),
      ...(str(t.hinweis, 300) ? { hinweis: str(t.hinweis, 300) } : {}),
    }));
}

export function normalizePlanung(v: any, heute: string): Planung {
  const d = STANDARD_PLANUNG(heute);
  if (!v || typeof v !== "object") return d;
  const p = v.pensum ?? {};
  const minD = zahl(p.min_dauer_min, 15, 600, d.pensum.min_dauer_min);
  const tageRoh = Array.isArray(p.lerntage) ? p.lerntage : Array.isArray(p.bevorzugte_tage) ? p.bevorzugte_tage : undefined; // bevorzugte_tage: ältere Dateien
  const tage = tageRoh ? (WOCHENTAGE.filter((t) => tageRoh.includes(t)) as Wochentag[]) : undefined;
  return {
    schema: "lerndashboard/planung@1",
    ...(typeof v.aktualisiert === "string" ? { aktualisiert: v.aktualisiert } : {}),
    lernstart: isValidDate(v.lernstart) ? v.lernstart : d.lernstart,
    ...(isValidDate(v.lernende) ? { lernende: v.lernende } : {}),
    termine: termine(v.termine),
    pensum: {
      max_termine_pro_woche: Math.round(zahl(p.max_termine_pro_woche, 1, 14, d.pensum.max_termine_pro_woche)),
      min_dauer_min: minD,
      max_dauer_min: Math.max(minD, zahl(p.max_dauer_min, 15, 720, d.pensum.max_dauer_min)),
      ...(tage?.length ? { lerntage: tage } : {}),
      tageszeit: ["morgens", "mittags", "nachmittags", "abends", "egal"].includes(p.tageszeit) ? p.tageszeit : "egal",
    },
    sperrzeiten: zeitraeume(v.sperrzeiten),
    intensivphasen: zeitraeume(v.intensivphasen).map((z, i) => {
      const o = v.intensivphasen.find((x: any) => x?.id === z.id) ?? v.intensivphasen[i] ?? {};
      return {
        ...z,
        ...(typeof o.stunden_pro_tag === "number" ? { stunden_pro_tag: zahl(o.stunden_pro_tag, 0.5, 12, 4) } : {}),
        ...(typeof o.tage_pro_woche === "number" ? { tage_pro_woche: Math.round(zahl(o.tage_pro_woche, 1, 7, 5)) } : {}),
      };
    }),
    ...(HILFSMITTEL.includes(v.hilfsmittel) ? { hilfsmittel: v.hilfsmittel } : {}),
    ...(str(v.hilfsmittel_detail, 300) ? { hilfsmittel_detail: str(v.hilfsmittel_detail, 300) } : {}),
    vorlesung: ["ignorieren", "vorarbeiten", "nachziehen"].includes(v.vorlesung) ? v.vorlesung : d.vorlesung,
    aufgabenstil: ["viele_leichte", "ausgewogen", "wenige_schwere"].includes(v.aufgabenstil) ? v.aufgabenstil : d.aufgabenstil,
    probeklausur: ["frueh", "spaet"].includes(v.probeklausur) ? v.probeklausur : d.probeklausur,
    ...(str(v.hinweise, 4000) ? { hinweise: str(v.hinweise, 4000) } : {}),
  };
}

export function normalizeEinstellungen(v: any): Einstellungen {
  const d = STANDARD_EINSTELLUNGEN();
  if (!v || typeof v !== "object") return d;
  return {
    schema: "lerndashboard/einstellungen@1",
    claude: {
      modell: typeof v.claude?.modell === "string" && /^[\w.-]{0,60}$/.test(v.claude.modell) ? v.claude.modell : "",
      projekt_url: typeof v.claude?.projekt_url === "string" && /^https:\/\/claude\.ai\//.test(v.claude.projekt_url) ? v.claude.projekt_url.slice(0, 300) : "",
      pfad: typeof v.claude?.pfad === "string" && /^(\/|~\/)[^\0\n]{0,500}$/.test(v.claude.pfad.trim()) ? v.claude.pfad.trim() : "",
    },
    ...(typeof v.aktualisiert === "string" ? { aktualisiert: v.aktualisiert } : {}),
  };
}

/** Pfad eines festgelegten Formelblatts: nur innerhalb von Material/ bzw. Lernprogramm/, keine Sprünge */
export function normalizeFormelblatt(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const p = v.trim().replace(/\\/g, "/");
  if (!/^(Material|Lernprogramm)\//.test(p) || p.split("/").some((t) => t === ".." || t === "")) return undefined;
  return /\.(pdf|md|png|jpe?g|webp|svg)$/i.test(p) ? p : undefined;
}

/** Formelblatt finden: festgelegt > Inventar-Kategorie > Dateiname; bei mehreren das neueste */
export function formelblattFinden(
  materialInfo: { pfad: string; geaendert: number }[],
  inventar: { pfad: string; kategorie?: string }[] | null,
  festgelegt?: string,
  existiert?: (p: string) => boolean,
): { pfad: string; quelle: "festgelegt" | "erkannt" } | null {
  if (festgelegt && (existiert ? existiert(festgelegt) : materialInfo.some((d) => d.pfad === festgelegt))) return { pfad: festgelegt, quelle: "festgelegt" };
  const zeit = new Map(materialInfo.map((d) => [d.pfad, d.geaendert]));
  const keineLoesung = (p: string) => !/l(ö|oe)sung|loesung|solution/i.test(p.split("/").pop() ?? "");
  const neueste = (ps: string[]) => ps.filter((p) => zeit.has(p) && keineLoesung(p)).sort((a, b) => (zeit.get(b) ?? 0) - (zeit.get(a) ?? 0))[0];
  const kat = neueste((inventar ?? []).filter((d) => /formel|formulary/i.test(d.kategorie ?? "") && /\.pdf$/i.test(d.pfad)).map((d) => d.pfad));
  if (kat) return { pfad: kat, quelle: "erkannt" };
  const name = neueste(materialInfo.map((d) => d.pfad).filter((p) => /\.pdf$/i.test(p) && /formel|formulary|formula[_ -]?sheet|(^|[_\- ])fs([_\- .]|$)/i.test(p.split("/").pop() ?? "")));
  return name ? { pfad: name, quelle: "erkannt" } : null;
}

/** Nur http(s)-Adressen, damit kein javascript:- oder file:-Link im Dashboard landet */
export function normalizeLinks(v: any): KursLink[] {
  const roh = Array.isArray(v?.links) ? v.links : Array.isArray(v) ? v : [];
  const out: KursLink[] = [];
  for (const l of roh.slice(0, 20)) {
    if (!l || typeof l.url !== "string") continue;
    let u: URL;
    try {
      u = new URL(l.url.trim());
    } catch {
      continue;
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") continue;
    const titel = typeof l.titel === "string" && l.titel.trim() ? l.titel.trim().slice(0, 60) : u.hostname;
    out.push({ titel, url: u.toString().slice(0, 1000) });
  }
  return out;
}

const EXTRAKTION = ["text", "ocr", "visuell", "teilweise", "nicht_lesbar", "ignoriert"];

export function validateInventar(v: any, datei: string, dateiExistiert?: (p: string) => boolean): Problem[] {
  const s = new Sammler(datei);
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    s.fehler("$", "Wurzel muss ein JSON-Objekt sein");
    return s.probleme;
  }
  if (v.schema !== "lerndashboard/inventar@1") s.fehler("$.schema", 'muss "lerndashboard/inventar@1" sein');
  s.datum(v, "stand", "$");
  const d = s.arr(v, "dateien", "$", true);
  d.forEach((e, i) => {
    const p = `$.dateien[${i}]`;
    s.str(e, "pfad", p);
    if (typeof e?.pfad === "string" && dateiExistiert && !dateiExistiert(e.pfad)) s.warnung(`${p}.pfad`, `Datei existiert nicht mehr: ${e.pfad}`);
    s.enumf(e, "extraktion", p, EXTRAKTION, true);
    s.enumf(e, "verlaesslichkeit", p, ["hoch", "mittel", "niedrig"]);
    s.zahl(e, "seiten", p);
    s.zahl(e, "aufgaben", p);
  });
  s.eindeutig(d.map((e) => e?.pfad), "$.dateien", "Datei");
  return s.probleme;
}
