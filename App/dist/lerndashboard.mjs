// Lerndashboard-Server – gebündelt, keine Abhängigkeiten. Quelle: App/server/

// server/main.ts
import fs5 from "node:fs";
import fsp6 from "node:fs/promises";
import http from "node:http";
import path6 from "node:path";
import { execFile as execFile3 } from "node:child_process";
import { fileURLToPath } from "node:url";

// shared/logik.ts
var einheitKey = (planId, einheitId) => `${planId}/${einheitId}`;
var aufgabeKey = (planId, einheitId, aufgabeId) => `${planId}/${einheitId}/${aufgabeId}`;
function wirksamesDatum(plan, e, f) {
  const v = f.verschiebungen[einheitKey(plan.id, e.id)];
  if (v && v.von === e.datum && v.nach !== e.datum) return { datum: v.nach, verschoben: true };
  return { datum: e.datum, verschoben: false };
}
var FARBEN = ["#2846B8", "#0F7B6C", "#B8562A", "#7A3FB0", "#1F7A3A", "#B03A62", "#5B6B1F", "#2F6F9F"];
function modulFarbe(m, index) {
  return m.modul?.farbe ?? FARBEN[index % FARBEN.length];
}
function istAbgeschlossen(fp) {
  return !!fp;
}
function alleEinheiten(module, opts = {}) {
  const out = [];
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
          minutenIst
        });
      }
    }
  });
  out.sort((a, b) => (a.datum + (a.einheit.uhrzeit ?? "99")).localeCompare(b.datum + (b.einheit.uhrzeit ?? "99")));
  return out;
}
function aufgabeMitKey(info2) {
  const aufg = info2.einheit.aufgaben ?? [];
  if (!aufg.length) return [{ aufgabe: null, key: info2.keys[0] }];
  return aufg.map((a, i) => ({ aufgabe: a, key: info2.keys[i] }));
}

// server/scan.ts
import fs2 from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

// shared/types.ts
var STANDARD_PLANUNG = (heute2) => ({
  schema: "lerndashboard/planung@1",
  lernstart: heute2,
  termine: [],
  pensum: { max_termine_pro_woche: 2, min_dauer_min: 120, max_dauer_min: 180, lerntage: ["di", "sa"], tageszeit: "egal" },
  sperrzeiten: [],
  intensivphasen: [],
  vorlesung: "ignorieren",
  aufgabenstil: "ausgewogen",
  probeklausur: "spaet"
});
var STANDARD_EINSTELLUNGEN = () => ({
  schema: "lerndashboard/einstellungen@1",
  claude: { modell: "", projekt_url: "" }
});

// shared/validate.ts
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
var WOCHENTAGE = ["mo", "di", "mi", "do", "fr", "sa", "so"];
var TERMIN_TYPEN = ["klausur", "bonustest", "testat", "abgabe", "muendlich", "sonstiges"];
var PLAN_ARTEN = ["schnellplan", "klausur", "langzeit"];
var AUFGABEN_ARTEN = [
  "theorie",
  "einstieg",
  "uebung",
  "klausuraufgabe",
  "probeklausur",
  "wiederholung",
  "anki",
  "video",
  "lesen",
  "sonstiges"
];
var HILFSMITTEL = ["closed_book", "gestellte_fs", "eigene_fs", "open_book", "muendlich"];
var DOK_TYPEN = [
  "zusammenfassung",
  "lernplan",
  "formelsammlung",
  "rezepte",
  "anki",
  "analyse",
  "probeklausur",
  "status",
  "sonstiges"
];
function isValidDate(s) {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt2 = new Date(Date.UTC(y, m - 1, d));
  return dt2.getUTCFullYear() === y && dt2.getUTCMonth() === m - 1 && dt2.getUTCDate() === d;
}
var Sammler = class {
  constructor(datei) {
    this.datei = datei;
  }
  datei;
  probleme = [];
  fehler(pfad, meldung) {
    this.probleme.push({ datei: this.datei, pfad, meldung, schwere: "fehler" });
  }
  warnung(pfad, meldung) {
    this.probleme.push({ datei: this.datei, pfad, meldung, schwere: "warnung" });
  }
  str(obj, key, pfad, pflicht = true) {
    const v = obj?.[key];
    if (v === void 0 || v === null) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return;
    }
    if (typeof v !== "string" || pflicht && v.trim() === "") this.fehler(`${pfad}.${key}`, "muss ein nicht-leerer String sein");
  }
  datum(obj, key, pfad, pflicht = true) {
    const v = obj?.[key];
    if (v === void 0) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return;
    }
    if (!isValidDate(v)) this.fehler(`${pfad}.${key}`, `ung\xFCltiges Datum "${v}" (erwartet JJJJ-MM-TT)`);
  }
  zeit(obj, key, pfad) {
    const v = obj?.[key];
    if (v !== void 0 && (typeof v !== "string" || !TIME_RE.test(v))) this.fehler(`${pfad}.${key}`, `ung\xFCltige Uhrzeit "${v}" (erwartet HH:MM)`);
  }
  zahl(obj, key, pfad) {
    const v = obj?.[key];
    if (v !== void 0 && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) this.fehler(`${pfad}.${key}`, "muss eine Zahl \u2265 0 sein");
  }
  enumf(obj, key, pfad, werte, pflicht = false) {
    const v = obj?.[key];
    if (v === void 0) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return;
    }
    if (!werte.includes(v)) this.fehler(`${pfad}.${key}`, `"${v}" ist nicht erlaubt (${werte.join(", ")})`);
  }
  arr(obj, key, pfad, pflicht = false) {
    const v = obj?.[key];
    if (v === void 0) {
      if (pflicht) this.fehler(`${pfad}.${key}`, "Pflichtfeld fehlt");
      return [];
    }
    if (!Array.isArray(v)) {
      this.fehler(`${pfad}.${key}`, "muss ein Array sein");
      return [];
    }
    return v;
  }
  dateiRef(ref, pfad, dateiExistiert) {
    if (ref === void 0) return;
    if (typeof ref !== "object" || ref === null) return this.fehler(pfad, "muss ein Objekt {pfad, seite?} sein");
    this.str(ref, "pfad", pfad);
    if (typeof ref.pfad === "string") {
      if (ref.pfad.startsWith("/") || ref.pfad.split("/").includes("..")) this.fehler(`${pfad}.pfad`, "Pfad muss relativ zum Modulordner sein (ohne / am Anfang und ohne ..)");
      else if (dateiExistiert && !dateiExistiert(ref.pfad)) this.warnung(`${pfad}.pfad`, `Datei nicht gefunden: ${ref.pfad}`);
    }
    if (ref.seite !== void 0 && (!Number.isInteger(ref.seite) || ref.seite < 1)) this.fehler(`${pfad}.seite`, "muss eine ganze Zahl \u2265 1 sein");
  }
  eindeutig(ids, pfad, was) {
    const gesehen = /* @__PURE__ */ new Set();
    for (const id of ids) {
      if (gesehen.has(id)) this.fehler(pfad, `${was}-ID "${String(id)}" ist doppelt`);
      gesehen.add(id);
    }
  }
};
function validateModul(m, datei, dateiExistiert) {
  const s = new Sammler(datei);
  if (typeof m !== "object" || m === null || Array.isArray(m)) {
    s.fehler("$", "Wurzel muss ein JSON-Objekt sein");
    return s.probleme;
  }
  if (m.schema !== "lerndashboard/modul@1") s.fehler("$.schema", 'muss "lerndashboard/modul@1" sein');
  s.str(m, "titel", "$");
  if (m.farbe !== void 0 && !/^#[0-9a-fA-F]{6}$/.test(m.farbe)) s.fehler("$.farbe", "muss Hex-Farbe #RRGGBB sein");
  const termine2 = s.arr(m, "termine", "$");
  termine2.forEach((t, i) => {
    const p = `$.termine[${i}]`;
    s.str(t, "id", p);
    s.enumf(t, "typ", p, TERMIN_TYPEN, true);
    s.str(t, "titel", p);
    s.datum(t, "datum", p);
    s.zeit(t, "uhrzeit", p);
    s.zahl(t, "dauer_min", p);
  });
  s.eindeutig(termine2.map((t) => t?.id), "$.termine", "Termin");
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
  const graph = new Map(themen.map((t) => [t?.id, Array.isArray(t?.voraussetzungen) ? t.voraussetzungen : []]));
  const farbe = /* @__PURE__ */ new Map();
  const besuch = (id) => {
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
  if (m.analyse !== void 0) {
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
function validatePlan(pl, datei, ctx = {}) {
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
  const pruefeThemen = (arr, p) => {
    if (!ctx.modul) return;
    for (const t of arr) if (!themenIds.has(t)) s.warnung(p, `Themen-ID "${t}" fehlt in modul.json`);
  };
  if (pl.termin !== void 0 && ctx.modul) {
    if (!(ctx.modul.termine ?? []).some((t) => t.id === pl.termin)) s.fehler("$.termin", `Termin-ID "${pl.termin}" fehlt in modul.json`);
  }
  if (pl.budget !== void 0) {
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
  if (pl.strategie !== void 0 && typeof pl.strategie !== "string") s.fehler("$.strategie", "muss ein Markdown-String sein");
  if (pl.anhang !== void 0 && typeof pl.anhang !== "string") s.fehler("$.anhang", "muss ein Markdown-String sein");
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
    if (e?.ablauf !== void 0 && typeof e.ablauf !== "string") s.fehler(`${p}.ablauf`, "muss ein Markdown-String sein");
    if (e?.aenderung !== void 0) {
      const ae = e.aenderung;
      if (!ae || typeof ae !== "object" || !Number.isInteger(ae.version) || typeof ae.grund !== "string") s.fehler(`${p}.aenderung`, 'erwartet {"version": <Zahl>, "grund": "<Satz>"}');
      else if (pl.version !== void 0 && ae.version > pl.version) s.warnung(`${p}.aenderung.version`, `${ae.version} ist gr\xF6\xDFer als die Planversion ${pl.version}`);
    }
    pruefeThemen(s.arr(e, "themen", p), `${p}.themen`);
    if (pl.zeitraum && isValidDate(e?.datum) && isValidDate(pl.zeitraum.start) && isValidDate(pl.zeitraum.ende)) {
      if (e.datum < pl.zeitraum.start || e.datum > pl.zeitraum.ende) s.warnung(`${p}.datum`, `${e.datum} liegt au\xDFerhalb des Planzeitraums`);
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
function normalizeFortschritt(f) {
  const out = { schema: "lerndashboard/fortschritt@1", aufgaben: {}, verschiebungen: {}, themen: {} };
  if (!f || typeof f !== "object") return out;
  if (f.aufgaben && typeof f.aufgaben === "object") {
    for (const [k, v] of Object.entries(f.aufgaben)) {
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
function validatePlanIdsAcross(plaene, datei) {
  const s = new Sammler(datei);
  s.eindeutig(plaene.map((p) => p.id), "$", "Plan");
  return s.probleme;
}
var str = (v, max = 500) => typeof v === "string" ? v.slice(0, max) : void 0;
var zahl = (v, min, max, fallback) => typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
function zeitraeume(v) {
  if (!Array.isArray(v)) return [];
  return v.filter((z) => z && isValidDate(z.von) && isValidDate(z.bis) && z.von <= z.bis).map((z, i) => ({ id: str(z.id, 40) || `z${i + 1}`, von: z.von, bis: z.bis, ...str(z.grund, 120) ? { grund: str(z.grund, 120) } : {} }));
}
function termine(v) {
  if (!Array.isArray(v)) return [];
  return v.filter((t) => t && isValidDate(t.datum) && TERMIN_TYPEN.includes(t.typ)).map((t, i) => ({
    id: (str(t.id, 40) || `termin-${i + 1}`).replace(/[^a-z0-9-]/gi, "-").toLowerCase(),
    typ: t.typ,
    titel: str(t.titel, 120) || "Termin",
    datum: t.datum,
    ...typeof t.uhrzeit === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.uhrzeit) ? { uhrzeit: t.uhrzeit } : {},
    ...typeof t.dauer_min === "number" && t.dauer_min > 0 ? { dauer_min: Math.round(t.dauer_min) } : {},
    ...str(t.ort, 120) ? { ort: str(t.ort, 120) } : {},
    ...str(t.hinweis, 300) ? { hinweis: str(t.hinweis, 300) } : {}
  }));
}
function normalizePlanung(v, heute2) {
  const d = STANDARD_PLANUNG(heute2);
  if (!v || typeof v !== "object") return d;
  const p = v.pensum ?? {};
  const minD = zahl(p.min_dauer_min, 15, 600, d.pensum.min_dauer_min);
  const tageRoh = Array.isArray(p.lerntage) ? p.lerntage : Array.isArray(p.bevorzugte_tage) ? p.bevorzugte_tage : void 0;
  const tage = tageRoh ? WOCHENTAGE.filter((t) => tageRoh.includes(t)) : void 0;
  return {
    schema: "lerndashboard/planung@1",
    ...typeof v.aktualisiert === "string" ? { aktualisiert: v.aktualisiert } : {},
    lernstart: isValidDate(v.lernstart) ? v.lernstart : d.lernstart,
    ...isValidDate(v.lernende) ? { lernende: v.lernende } : {},
    termine: termine(v.termine),
    pensum: {
      max_termine_pro_woche: Math.round(zahl(p.max_termine_pro_woche, 1, 14, d.pensum.max_termine_pro_woche)),
      min_dauer_min: minD,
      max_dauer_min: Math.max(minD, zahl(p.max_dauer_min, 15, 720, d.pensum.max_dauer_min)),
      ...tage?.length ? { lerntage: tage } : {},
      tageszeit: ["morgens", "mittags", "nachmittags", "abends", "egal"].includes(p.tageszeit) ? p.tageszeit : "egal"
    },
    sperrzeiten: zeitraeume(v.sperrzeiten),
    intensivphasen: zeitraeume(v.intensivphasen).map((z, i) => {
      const o = v.intensivphasen.find((x) => x?.id === z.id) ?? v.intensivphasen[i] ?? {};
      return {
        ...z,
        ...typeof o.stunden_pro_tag === "number" ? { stunden_pro_tag: zahl(o.stunden_pro_tag, 0.5, 12, 4) } : {},
        ...typeof o.tage_pro_woche === "number" ? { tage_pro_woche: Math.round(zahl(o.tage_pro_woche, 1, 7, 5)) } : {}
      };
    }),
    ...HILFSMITTEL.includes(v.hilfsmittel) ? { hilfsmittel: v.hilfsmittel } : {},
    ...str(v.hilfsmittel_detail, 300) ? { hilfsmittel_detail: str(v.hilfsmittel_detail, 300) } : {},
    vorlesung: ["ignorieren", "vorarbeiten", "nachziehen"].includes(v.vorlesung) ? v.vorlesung : d.vorlesung,
    aufgabenstil: ["viele_leichte", "ausgewogen", "wenige_schwere"].includes(v.aufgabenstil) ? v.aufgabenstil : d.aufgabenstil,
    probeklausur: ["frueh", "spaet"].includes(v.probeklausur) ? v.probeklausur : d.probeklausur,
    ...str(v.hinweise, 4e3) ? { hinweise: str(v.hinweise, 4e3) } : {}
  };
}
function normalizeEinstellungen(v) {
  const d = STANDARD_EINSTELLUNGEN();
  if (!v || typeof v !== "object") return d;
  return {
    schema: "lerndashboard/einstellungen@1",
    claude: {
      modell: typeof v.claude?.modell === "string" && /^[\w.-]{0,60}$/.test(v.claude.modell) ? v.claude.modell : "",
      projekt_url: typeof v.claude?.projekt_url === "string" && /^https:\/\/claude\.ai\//.test(v.claude.projekt_url) ? v.claude.projekt_url.slice(0, 300) : "",
      pfad: typeof v.claude?.pfad === "string" && /^(\/|~\/)[^\0\n]{0,500}$/.test(v.claude.pfad.trim()) ? v.claude.pfad.trim() : ""
    },
    ...typeof v.aktualisiert === "string" ? { aktualisiert: v.aktualisiert } : {}
  };
}
function normalizeFormelblatt(v) {
  if (typeof v !== "string") return void 0;
  const p = v.trim().replace(/\\/g, "/");
  if (!/^(Material|Lernprogramm)\//.test(p) || p.split("/").some((t) => t === ".." || t === "")) return void 0;
  return /\.(pdf|md|png|jpe?g|webp|svg)$/i.test(p) ? p : void 0;
}
function formelblattFinden(materialInfo, inventar, festgelegt, existiert) {
  if (festgelegt && (existiert ? existiert(festgelegt) : materialInfo.some((d) => d.pfad === festgelegt))) return { pfad: festgelegt, quelle: "festgelegt" };
  const zeit = new Map(materialInfo.map((d) => [d.pfad, d.geaendert]));
  const keineLoesung = (p) => !/l(ö|oe)sung|loesung|solution/i.test(p.split("/").pop() ?? "");
  const neueste = (ps) => ps.filter((p) => zeit.has(p) && keineLoesung(p)).sort((a, b) => (zeit.get(b) ?? 0) - (zeit.get(a) ?? 0))[0];
  const kat = neueste((inventar ?? []).filter((d) => /formel|formulary/i.test(d.kategorie ?? "") && /\.pdf$/i.test(d.pfad)).map((d) => d.pfad));
  if (kat) return { pfad: kat, quelle: "erkannt" };
  const name = neueste(materialInfo.map((d) => d.pfad).filter((p) => /\.pdf$/i.test(p) && /formel|formulary|formula[_ -]?sheet|(^|[_\- ])fs([_\- .]|$)/i.test(p.split("/").pop() ?? "")));
  return name ? { pfad: name, quelle: "erkannt" } : null;
}
function normalizeLinks(v) {
  const roh = Array.isArray(v?.links) ? v.links : Array.isArray(v) ? v : [];
  const out = [];
  for (const l of roh.slice(0, 20)) {
    if (!l || typeof l.url !== "string") continue;
    let u;
    try {
      u = new URL(l.url.trim());
    } catch {
      continue;
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") continue;
    const titel = typeof l.titel === "string" && l.titel.trim() ? l.titel.trim().slice(0, 60) : u.hostname;
    out.push({ titel, url: u.toString().slice(0, 1e3) });
  }
  return out;
}
var EXTRAKTION = ["text", "ocr", "visuell", "teilweise", "nicht_lesbar", "ignoriert"];
function validateInventar(v, datei, dateiExistiert) {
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

// shared/anki.ts
var ANKI_STAPEL_WURZEL = "Studium";
var ankiPraefix = (modulId) => modulId.normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "Modul";
var ankiStapel = (modulId) => `${ANKI_STAPEL_WURZEL}::${modulId.replace(/::/g, " ").trim()}`;
var TRENNER = { tab: "	", comma: ",", semicolon: ";", pipe: "|", space: " ", colon: ":" };
function ankiNormalisieren(eingabe, modulId) {
  const zeilen = eingabe.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const kopf = /* @__PURE__ */ new Map();
  let i = 0;
  for (; i < zeilen.length && zeilen[i].startsWith("#"); i++) {
    const m = /^#([^:]+):(.*)$/.exec(zeilen[i]);
    if (m) kopf.set(m[1].trim().toLowerCase(), m[2].trim());
  }
  const sepRoh = kopf.get("separator") || "tab";
  const sep = TRENNER[sepRoh.toLowerCase()] ?? sepRoh;
  const spalte = (k) => {
    const n = Number(kopf.get(k));
    return Number.isInteger(n) && n > 0 ? n - 1 : -1;
  };
  let reihen = zerlege(zeilen.slice(i).join("\n"), sep);
  let guidS = spalte("guid column");
  let tagsS = spalte("tags column");
  let deckS = spalte("deck column");
  if (guidS === -1) {
    reihen = reihen.map((r) => ["", ...r]);
    guidS = 0;
    if (tagsS !== -1) tagsS++;
    if (deckS !== -1) deckS++;
  }
  let breite = Math.max(guidS + 1, ...reihen.map((r) => r.length), 0);
  if (tagsS === -1) tagsS = breite++;
  if (deckS === -1) deckS = breite++;
  breite = Math.max(breite, tagsS + 1, deckS + 1);
  const praefix = ankiPraefix(modulId);
  const stapel = ankiStapel(modulId);
  const gesehen = /* @__PURE__ */ new Map();
  let ohnePraefix = 0;
  for (const r of reihen) {
    while (r.length < breite) r.push("");
    let guid = r[guidS].trim();
    if (!guid) guid = `KARTE-${hash(r.filter((_, k) => k !== guidS && k !== tagsS && k !== deckS).join(""))}`;
    if (!guid.startsWith(praefix + "-")) {
      ohnePraefix++;
      guid = `${praefix}-${guid}`;
    }
    r[guidS] = guid;
    gesehen.set(guid, (gesehen.get(guid) ?? 0) + 1);
    const tags = r[tagsS].split(/\s+/).filter(Boolean);
    if (!tags.includes(praefix)) tags.unshift(praefix);
    r[tagsS] = tags.join(" ");
    r[deckS] = stapel;
  }
  const kopfAus = [
    "#separator:tab",
    `#html:${kopf.get("html") ?? "true"}`,
    ...kopf.has("notetype") ? [`#notetype:${kopf.get("notetype")}`] : [],
    `#guid column:${guidS + 1}`,
    `#tags column:${tagsS + 1}`,
    `#deck column:${deckS + 1}`
  ];
  const umbruch = kopf.get("html") === "false" ? " " : "<br>";
  const text = [...kopfAus, ...reihen.map((r) => r.map((f) => f.replace(/\t/g, " ").replace(/\n/g, umbruch)).join("	"))].join("\n") + "\n";
  return {
    text,
    karten: reihen.length,
    geaendert: text !== eingabe,
    doppelt: [...gesehen].filter(([, n]) => n > 1).map(([g]) => g),
    ohnePraefix
  };
}
function zerlege(text, sep) {
  const reihen = [];
  let reihe = [];
  let feld = "";
  let zitat = false;
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (zitat) {
      if (c === '"' && text[k + 1] === '"') feld += '""', k++;
      else feld += c, zitat = c !== '"';
    } else if (c === '"' && feld.trim() === "") feld += c, zitat = true;
    else if (text.startsWith(sep, k)) reihe.push(feld), feld = "", k += sep.length - 1;
    else if (c === "\n") reihe.push(feld), reihen.push(reihe), reihe = [], feld = "";
    else feld += c;
  }
  reihe.push(feld);
  reihen.push(reihe);
  return reihen.filter((r) => r.join("").trim() !== "");
}
function hash(s) {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return (h >>> 0).toString(36);
}

// shared/ops.ts
var jetzt = () => {
  const d = /* @__PURE__ */ new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(off / 60)}:${pad(off % 60)}`;
};
var heute = () => jetzt().slice(0, 10);
var STATUS = ["erledigt", "schwer", "uebersprungen"];
var STUFEN = ["nie", "unsicher", "mit_anleitung", "sicher"];
function wendeOpAn(f, op) {
  switch (op.op) {
    case "aufgabe": {
      if (typeof op.key !== "string" || !op.key.includes("/")) throw new Error("ung\xFCltiger Schl\xFCssel");
      if (op.status === null) {
        delete f.aufgaben[op.key];
      } else {
        if (!STATUS.includes(op.status)) throw new Error("ung\xFCltiger Status");
        const alt = f.aufgaben[op.key];
        f.aufgaben[op.key] = {
          status: op.status,
          am: jetzt(),
          ...op.minuten !== void 0 ? { minuten: Math.max(0, Math.round(op.minuten)) } : alt?.minuten ? { minuten: alt.minuten } : {},
          ...op.notiz !== void 0 ? op.notiz ? { notiz: String(op.notiz).slice(0, 2e3) } : {} : alt?.notiz ? { notiz: alt.notiz } : {}
        };
      }
      break;
    }
    case "minuten": {
      const alt = f.aufgaben[op.key];
      const minuten = Math.max(0, Math.round((alt?.minuten ?? 0) + op.minuten));
      if (alt) f.aufgaben[op.key] = { ...alt, minuten };
      else throw new Error("Minuten nur f\xFCr abgehakte Aufgaben \u2013 Status mitsenden");
      break;
    }
    case "verschieben": {
      if (!isValidDate(op.von)) throw new Error("ung\xFCltiges von-Datum");
      if (op.nach === null || op.nach === op.von) delete f.verschiebungen[op.key];
      else {
        if (!isValidDate(op.nach)) throw new Error("ung\xFCltiges nach-Datum");
        f.verschiebungen[op.key] = { von: op.von, nach: op.nach, am: jetzt() };
      }
      break;
    }
    case "thema": {
      if (!STUFEN.includes(op.stufe)) throw new Error("ung\xFCltige Stufe");
      const verlauf = f.themen[op.id] ?? [];
      const h = heute();
      if (verlauf.length && verlauf[verlauf.length - 1].am === h) verlauf[verlauf.length - 1] = { stufe: op.stufe, am: h };
      else verlauf.push({ stufe: op.stufe, am: h });
      f.themen[op.id] = verlauf;
      break;
    }
    case "abschluss": {
      if (op.am === null) delete f.abgeschlossen;
      else if (isValidDate(op.am)) f.abgeschlossen = op.am;
      else throw new Error("ung\xFCltiges Datum");
      break;
    }
    default:
      throw new Error("unbekannte Operation");
  }
  f.aktualisiert = jetzt();
  return f;
}

// server/hash.ts
import fs from "node:fs";
import { createHash } from "node:crypto";
var cache = /* @__PURE__ */ new Map();
async function sha256(datei, groesse, mtime) {
  const k = `${datei}|${groesse}|${mtime}`;
  const c = cache.get(k);
  if (c) return c;
  try {
    const h = createHash("sha256");
    await new Promise((ok, nein) => fs.createReadStream(datei).on("data", (d) => h.update(d)).on("end", ok).on("error", nein));
    const x = h.digest("hex");
    if (cache.size > 2e4) cache.clear();
    cache.set(k, x);
    return x;
  } catch {
    return void 0;
  }
}

// server/scan.ts
var PFADE = {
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
  einstellungen: "einstellungen.json"
  // relativ zur Wurzel
};
var VERSTECKT = /* @__PURE__ */ new Set([".DS_Store", "node_modules", ".git", "Thumbs.db", ".Trash"]);
var istVersteckt = (name) => name.startsWith(".") || name.startsWith("~$") || VERSTECKT.has(name);
var DOK_ENDUNGEN = /* @__PURE__ */ new Set([".pdf", ".md", ".txt", ".png", ".jpg", ".jpeg", ".svg", ".html", ".csv", ".apkg"]);
var DOK_AUSSCHLUSS = ["Lernprogramm/01_Inventar/text", "Lernprogramm/99_Archiv", "Lernprogramm/00_Status/laeufe"];
async function leseJson(datei) {
  try {
    const roh = await fsp.readFile(datei, "utf8");
    try {
      return { daten: JSON.parse(roh.replace(/^﻿/, "")) };
    } catch (e) {
      return { fehler: `JSON nicht lesbar: ${e.message}` };
    }
  } catch (e) {
    if (e.code === "ENOENT") return { fehlt: true };
    return { fehler: e.message };
  }
}
async function walk(dir, basis, opts, tiefe = 0, zaehler = { n: 0 }) {
  if (tiefe > (opts.maxTiefe ?? 8) || zaehler.n > 6e3) return [];
  let eintraege;
  try {
    eintraege = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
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
      }
    }
  }
  out.sort((a, b) => a.typ === b.typ ? a.name.localeCompare(b.name, "de", { numeric: true }) : a.typ === "ordner" ? -1 : 1);
  return out;
}
function flach(eintraege, out = []) {
  for (const e of eintraege) {
    if (e.typ === "datei") out.push(e);
    else if (e.kinder) flach(e.kinder, out);
  }
  return out;
}
async function scanModul(moduleDir2, id) {
  const ordner = path.join(moduleDir2, id);
  const probleme = [];
  const existiert = (p) => fs2.existsSync(path.join(ordner, p));
  let modul = null;
  const mj = await leseJson(path.join(ordner, PFADE.modul));
  if (mj.fehler) probleme.push({ datei: PFADE.modul, meldung: mj.fehler, schwere: "fehler" });
  else if (!mj.fehlt) {
    const pr = validateModul(mj.daten, PFADE.modul, existiert);
    probleme.push(...pr);
    if (mj.daten && typeof mj.daten === "object" && typeof mj.daten.titel === "string") modul = robustesModul(mj.daten);
  }
  const plaene = [];
  const planDir = path.join(ordner, PFADE.planDir);
  let planDateien = [];
  try {
    planDateien = (await fsp.readdir(planDir)).filter((f) => f.endsWith(".plan.json") && !f.startsWith("."));
  } catch {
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
    const d = pj.daten;
    if (d && typeof d === "object" && Array.isArray(d.einheiten) && typeof d.id === "string") {
      const einheiten = d.einheiten.filter((e) => e && typeof e.id === "string" && typeof e.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.datum)).map((e) => ({ ...e, themen: texte(e.themen), aufgaben: objekte(e.aufgaben)?.filter((a) => typeof a.id === "string").map((a) => ({ ...a, themen: texte(a.themen) })) }));
      plaene.push({ ...d, titel: d.titel ?? d.id, zeitraum: d.zeitraum ?? { start: "", ende: "" }, einheiten });
    }
  }
  probleme.push(...validatePlanIdsAcross(plaene, PFADE.planDir));
  const fj = await leseJson(path.join(ordner, PFADE.fortschritt));
  if (fj.fehler) probleme.push({ datei: PFADE.fortschritt, meldung: fj.fehler, schwere: "fehler" });
  const fortschritt = normalizeFortschritt(fj.daten);
  let planung = null;
  const pj2 = await leseJson(path.join(ordner, PFADE.planung));
  if (pj2.fehler) probleme.push({ datei: PFADE.planung, meldung: pj2.fehler, schwere: "fehler" });
  else if (!pj2.fehlt) planung = normalizePlanung(pj2.daten, heute());
  const materialFlach = flach(await walk(path.join(ordner, PFADE.material), ordner, { maxTiefe: 8 }));
  const materialPfade = materialFlach.map((e) => e.pfad);
  const materialInfo = materialFlach.map((e) => ({ pfad: e.pfad, groesse: e.groesse ?? 0, geaendert: Math.round(e.geaendert ?? 0) }));
  const materialDateien = materialPfade.length;
  let inventar = null;
  const ij = await leseJson(path.join(ordner, PFADE.inventar));
  if (ij.fehler) probleme.push({ datei: PFADE.inventar, meldung: ij.fehler, schwere: "fehler" });
  else if (!ij.fehlt) {
    probleme.push(...validateInventar(ij.daten, PFADE.inventar, existiert));
    const d = ij.daten;
    if (d && Array.isArray(d.dateien)) inventar = { ...d, dateien: d.dateien.filter((e) => e && typeof e.pfad === "string") };
  }
  if (inventar) {
    const bekannt = new Set(inventar.dateien.map((e) => e.pfad));
    for (const p of materialPfade)
      if (!bekannt.has(p)) probleme.push({ datei: PFADE.inventar, meldung: `Datei fehlt im Inventar (noch nicht eingelesen): ${p}`, schwere: "warnung" });
  }
  const bj = await leseJson(path.join(ordner, PFADE.planBasis));
  const bd = bj.daten;
  const planBasis = bd && bd.schema === "lerndashboard/planbasis@1" && bd.plan && bd.material ? bd : null;
  const materialGleich = [];
  if (planBasis)
    for (const d of materialInfo) {
      const b = planBasis.material[d.pfad];
      if (!b?.sha256 || b.groesse === d.groesse && Math.abs(b.geaendert - d.geaendert) <= 1500) continue;
      if (await sha256(path.join(ordner, d.pfad), d.groesse, d.geaendert) === b.sha256) materialGleich.push(d.pfad);
    }
  const lj = await leseJson(path.join(ordner, PFADE.links));
  if (lj.fehler) probleme.push({ datei: PFADE.links, meldung: lj.fehler, schwere: "warnung" });
  const links = normalizeLinks(lj.daten);
  const formelblatt = formelblattFinden(materialInfo, inventar?.dateien ?? null, normalizeFormelblatt(lj.daten?.formelblatt), existiert);
  try {
    const anki = ankiNormalisieren(await fsp.readFile(path.join(ordner, PFADE.anki), "utf8"), id);
    if (anki.ohnePraefix)
      probleme.push({
        datei: PFADE.anki,
        meldung: `${anki.ohnePraefix} Karten-IDs ohne Modul-Pr\xE4fix \u2013 beim Import w\xFCrden Karten anderer Module \xFCberschrieben. Beheben: node App/dist/lerndashboard.mjs anki Module/${id}`,
        schwere: "warnung"
      });
    if (anki.doppelt.length) probleme.push({ datei: PFADE.anki, meldung: `Doppelte Karten-IDs: ${anki.doppelt.slice(0, 5).join(", ")}`, schwere: "fehler" });
  } catch {
  }
  const lp = path.join(ordner, "Lernprogramm");
  const hatLernprogramm = fs2.existsSync(lp);
  const dokumenteGefunden = hatLernprogramm ? flach(
    await walk(lp, ordner, {
      ausschluss: DOK_AUSSCHLUSS,
      filter: (n) => DOK_ENDUNGEN.has(path.extname(n).toLowerCase())
    })
  ).map((e) => ({ pfad: e.pfad, groesse: e.groesse ?? 0, geaendert: e.geaendert ?? 0 })) : [];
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
    probleme
  };
}
var objekte = (x) => Array.isArray(x) ? x.filter((y) => y && typeof y === "object") : void 0;
var texte = (x) => Array.isArray(x) ? x.filter((y) => typeof y === "string") : void 0;
var termineMitDatum = (x) => objekte(x)?.filter((t) => typeof t.datum === "string");
function robustesModul(d) {
  const a = d.analyse && typeof d.analyse === "object" ? d.analyse : void 0;
  return {
    ...d,
    termine: termineMitDatum(d.termine),
    themen: objekte(d.themen)?.filter((t) => typeof t.id === "string").map((t) => ({ ...t, voraussetzungen: texte(t.voraussetzungen), kernkompetenzen: texte(t.kernkompetenzen), dokumente: objekte(t.dokumente) })),
    dokumente: objekte(d.dokumente),
    links: objekte(d.links),
    analyse: a && { ...a, stand: typeof a.stand === "string" ? a.stand : "", termine: termineMitDatum(a.termine), hinweise: texte(a.hinweise) }
  };
}
async function leseEinstellungen(root2) {
  const r = await leseJson(path.join(root2, PFADE.einstellungen));
  return normalizeEinstellungen(r.daten);
}
async function scanAlles(root2, moduleDir2) {
  await fsp.mkdir(moduleDir2, { recursive: true });
  const eintraege = await fsp.readdir(moduleDir2, { withFileTypes: true });
  const ids = eintraege.filter((e) => e.isDirectory() && !istVersteckt(e.name)).map((e) => e.name).sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
  const module = await Promise.all(ids.map((id) => scanModul(moduleDir2, id)));
  return { root: root2, moduleDir: moduleDir2, plattform: process.platform, module, einstellungen: await leseEinstellungen(root2), erzeugt: (/* @__PURE__ */ new Date()).toISOString() };
}
async function dateibaum(ordner) {
  return walk(ordner, ordner, { ausschluss: ["Lernprogramm/01_Inventar/text"], maxTiefe: 10 });
}

// server/schreiben.ts
import fs3 from "node:fs";
import fsp2 from "node:fs/promises";
import path2 from "node:path";
import { pipeline } from "node:stream/promises";
var ketten = /* @__PURE__ */ new Map();
function seriell(schluessel, fn) {
  const vorher = ketten.get(schluessel) ?? Promise.resolve();
  const next = vorher.then(fn, fn);
  ketten.set(
    schluessel,
    next.catch(() => void 0)
  );
  return next;
}
async function atomarSchreiben(datei, inhalt) {
  await fsp2.mkdir(path2.dirname(datei), { recursive: true });
  const tmp = path2.join(path2.dirname(datei), `.${path2.basename(datei)}.${process.pid}.${Date.now()}.tmp`);
  await fsp2.writeFile(tmp, inhalt, "utf8");
  await fsp2.rename(tmp, datei);
}
async function fortschrittAendern(modulOrdner, ops) {
  const datei = path2.join(modulOrdner, PFADE.fortschritt);
  return seriell(datei, async () => {
    let f;
    try {
      f = normalizeFortschritt(JSON.parse(await fsp2.readFile(datei, "utf8")));
    } catch (e) {
      if (e.code !== "ENOENT" && fs3.existsSync(datei)) {
        await fsp2.copyFile(datei, `${datei}.defekt-${Date.now()}`);
      }
      f = normalizeFortschritt(null);
    }
    for (const op of ops) wendeOpAn(f, op);
    const sortiert = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
    const aus = {
      schema: f.schema,
      hinweis: "Wird vom Lerndashboard geschrieben. Claude liest diese Datei nur (siehe Prompt, Abschnitt Dashboard-Kontrakt).",
      aktualisiert: f.aktualisiert,
      ...f.abgeschlossen ? { abgeschlossen: f.abgeschlossen } : {},
      aufgaben: sortiert(f.aufgaben),
      verschiebungen: sortiert(f.verschiebungen),
      themen: sortiert(f.themen)
    };
    await atomarSchreiben(datei, JSON.stringify(aus, null, 2) + "\n");
    return f;
  });
}
async function planungSpeichern(modulOrdner, roh) {
  const datei = path2.join(modulOrdner, PFADE.planung);
  return seriell(datei, async () => {
    const p = normalizePlanung(roh, heute());
    p.aktualisiert = jetzt();
    const aus = { ...p, hinweis_datei: "Wird vom Lerndashboard geschrieben (Tab Planung). Claude liest diese Datei nur." };
    await atomarSchreiben(datei, JSON.stringify(aus, null, 2) + "\n");
    return p;
  });
}
async function linksSpeichern(modulOrdner, neu) {
  const datei = path2.join(modulOrdner, PFADE.links);
  return seriell(datei, async () => {
    let alt = {};
    try {
      alt = JSON.parse(await fsp2.readFile(datei, "utf8"));
    } catch {
    }
    const links = neu.links !== void 0 ? normalizeLinks(neu.links) : normalizeLinks(alt);
    const formelblatt = neu.formelblatt !== void 0 ? normalizeFormelblatt(neu.formelblatt) : normalizeFormelblatt(alt.formelblatt);
    const aus = { schema: "lerndashboard/links@1", hinweis: "Wird vom Lerndashboard geschrieben (Tab Material).", aktualisiert: jetzt(), links, ...formelblatt ? { formelblatt } : {} };
    await atomarSchreiben(datei, JSON.stringify(aus, null, 2) + "\n");
    return { links, formelblatt };
  });
}
async function ankiReparieren(modulOrdner, modulId) {
  const datei = path2.join(modulOrdner, PFADE.anki);
  return seriell(datei, async () => {
    const roh = await fsp2.readFile(datei, "utf8");
    const e = ankiNormalisieren(roh, modulId);
    if (e.geaendert) {
      const archiv = path2.join(modulOrdner, "Lernprogramm", "99_Archiv");
      await fsp2.mkdir(archiv, { recursive: true });
      let ziel = path2.join(archiv, `deck_${heute()}.txt`);
      for (let n = 2; fs3.existsSync(ziel); n++) ziel = path2.join(archiv, `deck_${heute()}_${n}.txt`);
      await fsp2.copyFile(datei, ziel);
      await atomarSchreiben(datei, e.text);
    }
    return { geaendert: e.geaendert, karten: e.karten, ohnePraefix: e.ohnePraefix, doppelt: e.doppelt };
  });
}
async function einstellungenSpeichern(root2, roh) {
  const datei = path2.join(root2, PFADE.einstellungen);
  return seriell(datei, async () => {
    const e = normalizeEinstellungen(roh);
    e.aktualisiert = jetzt();
    await atomarSchreiben(datei, JSON.stringify(e, null, 2) + "\n");
    return e;
  });
}
async function modulAnlegen(moduleDir2, nameRoh) {
  const name = nameRoh.normalize("NFC").replace(/[^\p{L}\p{N} ._()&+-]+/gu, "-").replace(/\s+/g, " ").replace(/^[^\p{L}\p{N}]+/u, "").slice(0, 61).trim();
  if (!name) throw new Error("Ung\xFCltiger Name \u2013 der Ordnername braucht mindestens einen Buchstaben oder eine Ziffer");
  const ordner = path2.join(moduleDir2, name);
  if (fs3.existsSync(ordner)) return name;
  await fsp2.mkdir(path2.join(ordner, PFADE.material), { recursive: true });
  await fsp2.mkdir(path2.join(ordner, "Lernprogramm", "00_Status"), { recursive: true });
  return name;
}
var MAX_UPLOAD = 1024 * 1024 * 1024;
async function dateiHochladen(modulOrdner, rel, req) {
  const teile2 = rel.split("/").filter((t) => t && t !== "." && t !== "..");
  if (!teile2.length || teile2.some((t) => t.startsWith(".") || t.length > 200)) throw Object.assign(new Error("ung\xFCltiger Dateipfad"), { status: 400 });
  const basis = path2.join(modulOrdner, PFADE.material);
  let ziel = path2.join(basis, ...teile2);
  if (!ziel.startsWith(basis + path2.sep)) throw Object.assign(new Error("Pfad au\xDFerhalb von Material/"), { status: 403 });
  const laenge = Number(req.headers["content-length"] ?? 0);
  if (laenge > MAX_UPLOAD) throw Object.assign(new Error("Datei zu gro\xDF (max. 1 GB)"), { status: 413 });
  await fsp2.mkdir(path2.dirname(ziel), { recursive: true });
  const vorhanden = await fsp2.stat(ziel).catch(() => null);
  if (vorhanden?.isFile() && laenge > 0 && vorhanden.size === laenge) {
    req.resume();
    return path2.relative(modulOrdner, ziel).split(path2.sep).join("/");
  }
  if (vorhanden) {
    const ext = path2.extname(ziel);
    const stamm = ziel.slice(0, ziel.length - ext.length);
    let n = 2;
    while (fs3.existsSync(`${stamm} (${n})${ext}`)) n++;
    ziel = `${stamm} (${n})${ext}`;
  }
  const tmp = path2.join(path2.dirname(ziel), `.${path2.basename(ziel)}.${Date.now()}.upload.tmp`);
  try {
    await pipeline(req, fs3.createWriteStream(tmp));
    await fsp2.rename(tmp, ziel);
  } catch (e) {
    await fsp2.rm(tmp, { force: true });
    throw e;
  }
  return path2.relative(modulOrdner, ziel).split(path2.sep).join("/");
}

// server/main.ts
import os3 from "node:os";

// server/chat.ts
import fsp4 from "node:fs/promises";
import os2 from "node:os";
import path4 from "node:path";
import { execFile as execFile2, spawn as spawn2 } from "node:child_process";

// server/claude.ts
import fs4 from "node:fs";
import fsp3 from "node:fs/promises";
import os from "node:os";
import path3 from "node:path";
import { execFile, spawn } from "node:child_process";
var HOME = os.homedir();
var miseDaten = () => process.env.MISE_DATA_DIR || path3.join(process.env.XDG_DATA_HOME || path3.join(HOME, ".local/share"), "mise");
function suchPfad() {
  const extra = [
    path3.dirname(process.execPath),
    // node für npm-installierte claude-Version
    path3.join(HOME, ".local/bin"),
    path3.join(miseDaten(), "shims"),
    path3.join(HOME, ".asdf/shims"),
    path3.join(HOME, ".bun/bin"),
    path3.join(HOME, "Library/pnpm"),
    path3.join(HOME, ".claude/local"),
    path3.join(HOME, ".npm-global/bin"),
    path3.join(HOME, ".volta/bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/Library/TeX/texbin",
    "/usr/bin",
    "/bin"
  ];
  return [.../* @__PURE__ */ new Set([...(process.env.PATH ?? "").split(":").filter(Boolean), ...extra])].join(":");
}
var info = { verfuegbar: false };
var claudeInfo = () => info;
async function miseInstallationen() {
  const basis = path3.join(miseDaten(), "installs");
  const out = [];
  let tools = [];
  try {
    tools = (await fsp3.readdir(basis)).filter((t) => /claude/i.test(t) && !/codex/i.test(t));
  } catch {
    return out;
  }
  const semver = (v) => v.split(/[.-]/).map((x) => Number(x) || 0);
  for (const t of tools) {
    let versionen = [];
    try {
      versionen = (await fsp3.readdir(path3.join(basis, t))).filter((v) => /^\d/.test(v));
    } catch {
      continue;
    }
    versionen.sort((a, b) => {
      const x = semver(a), y = semver(b);
      for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
      return 0;
    });
    for (const v of versionen) out.push(path3.join(basis, t, v, "bin", "claude"), path3.join(basis, t, v, "claude"));
  }
  return out;
}
function ausShell() {
  const shell = process.env.SHELL && fs4.existsSync(process.env.SHELL) ? process.env.SHELL : fs4.existsSync("/bin/zsh") ? "/bin/zsh" : "/bin/bash";
  return new Promise(
    (ok) => execFile(shell, ["-ilc", "command -v claude"], { timeout: 1e4, env: { ...process.env, PATH: suchPfad() } }, (_err, out) => {
      const zeile = String(out ?? "").split("\n").map((z) => z.trim()).reverse().find((z) => z.startsWith("/") && z.endsWith("claude"));
      ok(zeile ?? null);
    })
  );
}
async function pruefe(k) {
  try {
    await fsp3.access(k, fs4.constants.X_OK);
  } catch {
    return null;
  }
  return new Promise(
    (ok) => execFile(k, ["--version"], { env: { ...process.env, PATH: suchPfad() }, timeout: 15e3 }, (err, out) => ok(err ? null : String(out).trim() || null))
  );
}
async function claudeSuchen(festgelegt) {
  if (festgelegt?.startsWith("~/")) festgelegt = path3.join(HOME, festgelegt.slice(2));
  const ausPfad = suchPfad().split(":").map((d) => path3.join(d, "claude"));
  const stufen = [
    async () => [festgelegt, process.env.LERNDASHBOARD_CLAUDE],
    async () => ausPfad,
    miseInstallationen,
    async () => [await ausShell() ?? void 0]
  ];
  const geprueft = /* @__PURE__ */ new Set();
  for (const stufe of stufen) {
    for (const k of await stufe()) {
      if (!k || geprueft.has(k)) continue;
      geprueft.add(k);
      const version = await pruefe(k);
      if (version) {
        info = { verfuegbar: true, pfad: k, version, ...await anmeldung(k) };
        return info;
      }
    }
  }
  info = {
    verfuegbar: false,
    fehler: festgelegt ? `Unter dem eingetragenen Pfad (${festgelegt}) und an den \xFCblichen Orten wurde kein lauff\xE4higes \u201Eclaude\u201C gefunden.` : "Claude Code (CLI \u201Eclaude\u201C) wurde nicht gefunden \u2013 auch nicht \xFCber mise, asdf oder die Login-Shell. Pfad in den Einstellungen eintragen (Terminal: which claude)."
  };
  return info;
}
function anmeldung(pfad) {
  return new Promise(
    (ok) => execFile(pfad, ["auth", "status"], { env: { ...process.env, PATH: suchPfad() }, timeout: 15e3 }, (err, out) => {
      let methode;
      try {
        methode = JSON.parse(String(out)).authMethod;
      } catch {
      }
      const code = err?.code;
      ok({ angemeldet: !err ? true : code === 1 ? false : void 0, anmeldung: typeof methode === "string" ? methode : void 0 });
    })
  );
}
var ERLAUBT = [
  "Read",
  "Write",
  "Edit",
  "MultiEdit",
  "Glob",
  "Grep",
  "LS",
  "Task",
  "Agent",
  "TodoWrite",
  "TaskCreate",
  "TaskUpdate",
  "TaskList",
  "Bash(pdftotext *)",
  "Bash(pdfinfo *)",
  "Bash(pdftoppm *)",
  "Bash(pdfimages *)",
  "Bash(ocrmypdf *)",
  "Bash(tesseract *)",
  "Bash(shasum *)",
  "Bash(node App/dist/lerndashboard.mjs *)",
  "Bash(ls *)",
  "Bash(find *)",
  "Bash(wc *)",
  "Bash(file *)",
  "Bash(head *)",
  "Bash(tail *)",
  "Bash(grep *)",
  "Bash(sort *)",
  "Bash(date *)",
  "Bash(mkdir *)",
  "Bash(cp *)",
  "Bash(mv *)",
  "Bash(python3 *)",
  "Bash(pdflatex *)",
  "Bash(latexmk *)"
];
var ZUSATZ_SYSTEMPROMPT = `Du wurdest aus dem Lerndashboard gestartet und l\xE4ufst unbeaufsichtigt (claude -p).
Arbeite strikt nach Prompts/Lernprogramm-Prompt.md (vollst\xE4ndig lesen). Stelle keine R\xFCckfragen \u2013
niemand kann antworten. Triff begr\xFCndete Annahmen, markiere sie und trage offene Punkte in
modul.json \u2192 analyse.hinweise bzw. plan.strategie (Abschnitt \u201EAnnahmen\u201C) ein. F\xFChre eine Aufgabenliste
(TodoWrite), damit der Fortschritt im Dashboard sichtbar ist. Beende den Lauf mit einer kurzen
Zusammenfassung auf Deutsch.

Shell-Regeln f\xFCr diesen Lauf (sonst blockiert die Rechtepr\xFCfung den Befehl):
- Zwischendateien und Hilfsskripte nur unter Module/<Modul>/Lernprogramm/.tmp/ \u2013 nie unter /tmp.
- Keine Einzeiler mit Variablen, $(\u2026), Schleifen oder verschachtelten Anf\xFChrungszeichen. Mehrschrittige
  Logik als Skriptdatei schreiben (Write) und mit \u201Epython3 <pfad>\u201C ausf\xFChren.
- Arbeitsverzeichnis ist der Wurzelordner (enth\xE4lt CLAUDE.md und Module/); Pfade relativ dazu angeben.

Unterbrechungen: Der Lauf kann durch ein Nutzungslimit abbrechen und wird sp\xE4ter fortgesetzt.
- Teilaufgaben (Subagenten) im Vordergrund starten \u2013 mehrere parallel in einer Nachricht, nicht im
  Hintergrund. Beende deinen Zug nie, w\xE4hrend noch Teilaufgaben laufen.
- Jedes Zwischenergebnis sofort als Datei sichern (Lernprogramm/.tmp/, 01_Inventar/), damit eine
  Fortsetzung darauf aufbauen kann.`;
var laeufe = /* @__PURE__ */ new Map();
var prozesse = /* @__PURE__ */ new Map();
var timer = /* @__PURE__ */ new Map();
var melde = () => {
};
var setMelder = (f) => melde = f;
var alleLaeufe = () => [...laeufe.values()];
var nachErfolg = () => {
};
var setNachErfolg = (f) => nachErfolg = f;
var BEFEHL_WORT = { vorbereiten: "Vorbereiten", planen: "Planen", aktualisieren: "Aktualisieren" };
var MAX_VERSUCHE = 6;
var ANWEISUNG_MAX = 4e3;
var anweisungsBlock = (anweisung) => anweisung ? `

Zusatzanweisung des Nutzers f\xFCr genau diesen Lauf (Prompt-Abschnitt 1.1 \u201EZusatzanweisung\u201C beachten):
<<<
${anweisung}
>>>` : "";
var FORTSETZEN_PROMPT = (befehl2, anweisung) => `Fortsetzung: Der Auftrag \u201E${befehl2}\u201C wurde unterbrochen (Nutzungslimit oder Fehler).
Setze ihn genau dort fort, wo er stand. Pr\xFCfe zuerst, was bereits vorliegt (Lernprogramm/.tmp/,
01_Inventar/, 02_Analyse/, modul.json, Aufgabenliste), wiederhole nichts, was schon fertig ist,
und schlie\xDFe den Auftrag vollst\xE4ndig ab. Teilaufgaben, deren Ergebnis fehlt oder unvollst\xE4ndig ist,
neu starten \u2013 im Vordergrund.${anweisungsBlock(anweisung)}`;
var zustandsDatei = (modulOrdner) => path3.join(modulOrdner, PFADE.laeufe, "lauf.json");
function speichere(l, modulOrdner) {
  try {
    fs4.mkdirSync(path3.dirname(zustandsDatei(modulOrdner)), { recursive: true });
    const { ereignisse, ...rest } = l;
    const tmp = zustandsDatei(modulOrdner) + ".tmp";
    fs4.writeFileSync(tmp, JSON.stringify({ ...rest, ereignisse: ereignisse.slice(-30) }, null, 2));
    fs4.renameSync(tmp, zustandsDatei(modulOrdner));
  } catch {
  }
}
function resetZeit(text, jetzt2 = /* @__PURE__ */ new Date()) {
  const m = /resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(text);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ampm = m[3]?.toLowerCase();
  if (ampm === "pm" && h < 12) h += 12;
  if (ampm === "am" && h === 12) h = 0;
  const d = new Date(jetzt2);
  d.setHours(h, min, 0, 0);
  if (d.getTime() < jetzt2.getTime() - 15 * 6e4) d.setDate(d.getDate() + 1);
  return d.getTime();
}
var istLimit = (t) => /(session|usage|rate|weekly)\s+limit|limit reached|hit your .*limit/i.test(t);
var kontexte = /* @__PURE__ */ new Map();
function planeFortsetzung(l) {
  clearTimeout(timer.get(l.modul));
  if (l.status !== "pausiert" || !l.fortsetzen_um) return;
  const warte = Math.max(3e3, l.fortsetzen_um - Date.now());
  if (warte > 6e4) return void timer.set(l.modul, setTimeout(() => planeFortsetzung(l), 6e4));
  timer.set(
    l.modul,
    setTimeout(() => {
      const k = kontexte.get(l.modul);
      if (!k) return;
      try {
        laufFortsetzen(l.modul);
      } catch (e) {
        console.error("Automatisches Fortsetzen fehlgeschlagen:", e);
      }
    }, warte)
  );
}
function laeufeLaden(root2, moduleDir2, modell) {
  let ids = [];
  try {
    ids = fs4.readdirSync(moduleDir2).filter((d) => !d.startsWith("."));
  } catch {
    return;
  }
  for (const id of ids) {
    const ordner = path3.join(moduleDir2, id);
    kontexte.set(id, { root: root2, modulOrdner: ordner, modell });
    try {
      const l = JSON.parse(fs4.readFileSync(zustandsDatei(ordner), "utf8"));
      if (l.status === "laeuft") l.status = "fehler";
      l.ereignisse = l.ereignisse ?? [];
      laeufe.set(id, l);
      planeFortsetzung(l);
    } catch {
    }
  }
}
function kurz(s, n = 140) {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "\u2026" : t;
}
function werkzeugText(name, input, root2) {
  const rel = (p) => typeof p === "string" ? path3.relative(root2, p) || p : "";
  switch (name) {
    case "Read":
      return `Liest ${rel(input?.file_path)}`;
    case "Write":
      return `Schreibt ${rel(input?.file_path)}`;
    case "Edit":
    case "MultiEdit":
      return `Bearbeitet ${rel(input?.file_path)}`;
    case "Glob":
      return `Sucht Dateien: ${kurz(input?.pattern, 80)}`;
    case "Grep":
      return `Durchsucht nach \u201E${kurz(input?.pattern, 60)}\u201C`;
    case "Bash":
      return `F\xFChrt aus: ${kurz(input?.command, 110)}`;
    case "Task":
    case "Agent":
      return `Startet Teilaufgabe: ${kurz(input?.description ?? input?.prompt, 100)}`;
    default:
      return `${name}`;
  }
}
function laufStarten(opts) {
  if (!info.verfuegbar || !info.pfad) throw Object.assign(new Error("Claude Code ist nicht verf\xFCgbar"), { status: 501 });
  const alt = laeufe.get(opts.modulId);
  if (alt?.status === "laeuft" || prozesse.has(opts.modulId)) throw Object.assign(new Error("F\xFCr dieses Modul l\xE4uft bereits ein Auftrag (oder wird gerade beendet)"), { status: 409 });
  clearTimeout(timer.get(opts.modulId));
  kontexte.set(opts.modulId, { root: opts.root, modulOrdner: opts.modulOrdner, modell: opts.modell });
  const befehl2 = `${BEFEHL_WORT[opts.auftrag]} Module/${opts.modulId}`;
  const anweisung = opts.anweisung?.trim().slice(0, ANWEISUNG_MAX) || void 0;
  const f = opts.fortsetzen;
  const args2 = [
    "-p",
    f ? FORTSETZEN_PROMPT(befehl2, anweisung) : befehl2 + anweisungsBlock(anweisung),
    ...f?.session_id ? ["--resume", f.session_id] : [],
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    "acceptEdits",
    "--append-system-prompt",
    ZUSATZ_SYSTEMPROMPT,
    "--allowedTools",
    ...ERLAUBT
  ];
  if (opts.modell) args2.push("--model", opts.modell);
  const lauf2 = {
    id: `${Date.now()}`,
    modul: opts.modulId,
    auftrag: opts.auftrag,
    start: f?.start ?? Date.now(),
    status: "laeuft",
    versuch: f ? f.versuch : 1,
    session_id: f?.session_id,
    ...anweisung ? { anweisung } : {},
    ereignisse: [
      ...f && alt ? alt.ereignisse.slice(-40) : [],
      { zeit: Date.now(), art: "info", text: f ? `Fortgesetzt (Versuch ${f.versuch})${f.session_id ? "" : " \u2013 ohne alte Session, anhand der Zwischenergebnisse"}` : `Gestartet: ${befehl2}${anweisung ? " (mit Zusatzanweisung)" : ""}` }
    ],
    todos: f ? alt?.todos : void 0
  };
  laeufe.set(opts.modulId, lauf2);
  speichere(lauf2, opts.modulOrdner);
  const logDir = path3.join(opts.modulOrdner, PFADE.laeufe);
  fs4.mkdirSync(logDir, { recursive: true });
  const stempel = (/* @__PURE__ */ new Date()).toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const log = fs4.createWriteStream(path3.join(logDir, `${stempel}_${opts.auftrag}${f ? "_fortsetzung" : ""}.jsonl`));
  const kind = spawn(info.pfad, args2, {
    cwd: opts.root,
    env: { ...process.env, PATH: suchPfad() },
    stdio: ["ignore", "pipe", "pipe"]
  });
  prozesse.set(opts.modulId, kind);
  const ereignis = (art, text) => {
    lauf2.ereignisse.push({ zeit: Date.now(), art, text });
    if (lauf2.ereignisse.length > 400) lauf2.ereignisse.splice(1, lauf2.ereignisse.length - 400);
    melde();
  };
  let limitText = null;
  let puffer = "";
  kind.stdout.on("data", (chunk) => {
    log.write(chunk);
    puffer += chunk.toString("utf8");
    let nl;
    while ((nl = puffer.indexOf("\n")) !== -1) {
      const zeile = puffer.slice(0, nl).trim();
      puffer = puffer.slice(nl + 1);
      if (!zeile) continue;
      let m;
      try {
        m = JSON.parse(zeile);
      } catch {
        continue;
      }
      if (typeof m.session_id === "string" && m.session_id !== lauf2.session_id) {
        lauf2.session_id = m.session_id;
        speichere(lauf2, opts.modulOrdner);
      }
      if (m.type === "system" && m.subtype === "init") {
        ereignis("info", `Modell: ${m.model ?? "?"}`);
      } else if (m.type === "assistant" && Array.isArray(m.message?.content)) {
        if (m.parent_tool_use_id) continue;
        for (const c of m.message.content) {
          if (c.type === "text" && c.text?.trim()) {
            if (istLimit(c.text)) limitText = c.text;
            ereignis(istLimit(c.text) ? "fehler" : "text", kurz(c.text, 600));
          }
          if (c.type === "tool_use") {
            if (Array.isArray(c.input?.todos)) {
              lauf2.todos = c.input.todos.map((t) => ({ text: kurz(t.content ?? t.activeForm ?? t.subject, 120), status: String(t.status ?? "pending") }));
              melde();
            } else if (c.name === "TaskCreate" && c.input?.subject) {
              lauf2.todos = [...lauf2.todos ?? [], { text: kurz(c.input.subject, 120), status: "pending" }];
              melde();
            } else ereignis("werkzeug", werkzeugText(c.name, c.input, opts.root));
          }
        }
      } else if (m.type === "result") {
        const text = typeof m.result === "string" ? m.result : "";
        lauf2.kosten_usd = typeof m.total_cost_usd === "number" ? m.total_cost_usd : lauf2.kosten_usd;
        if (m.is_error && istLimit(text)) {
          limitText = text;
          setTimeout(() => kind.kill("SIGTERM"), 3e3).unref();
        } else if (text) lauf2.ergebnis = text;
        if (m.subtype && m.subtype !== "success") ereignis("fehler", `Lauf endete mit \u201E${m.subtype}\u201C`);
      }
    }
  });
  let stderr = "";
  kind.stderr.on("data", (c) => {
    stderr += c.toString("utf8");
    if (stderr.length > 8e3) stderr = stderr.slice(-8e3);
    if (istLimit(stderr)) limitText = limitText ?? kurz(stderr, 300);
  });
  kind.on("error", (e) => {
    lauf2.status = "fehler";
    lauf2.ende = Date.now();
    ereignis("fehler", e.message);
    speichere(lauf2, opts.modulOrdner);
  });
  kind.on("close", (code, signal) => {
    log.end();
    if (prozesse.get(opts.modulId) === kind) prozesse.delete(opts.modulId);
    lauf2.ende = Date.now();
    if (lauf2.status === "abgebrochen") {
      ereignis("info", "Abgebrochen.");
    } else if (lauf2.status === "pausiert" && !limitText) {
    } else if (limitText) {
      const reset = resetZeit(limitText);
      if ((lauf2.versuch ?? 1) >= MAX_VERSUCHE) {
        lauf2.status = "fehler";
        ereignis("fehler", `Nutzungslimit erreicht; nach ${MAX_VERSUCHE} Versuchen nicht mehr automatisch fortgesetzt.`);
      } else {
        lauf2.status = "pausiert";
        lauf2.limit = kurz(limitText, 200);
        lauf2.fortsetzen_um = (reset ?? Date.now() + 30 * 6e4) + 2 * 6e4;
        ereignis("info", `Pausiert: Nutzungslimit erreicht. Geht automatisch um ${new Date(lauf2.fortsetzen_um).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} weiter.`);
      }
    } else {
      lauf2.status = signal ? "abgebrochen" : code === 0 ? "fertig" : "fehler";
      if (lauf2.status === "fehler" && stderr.trim()) ereignis("fehler", kurz(stderr, 600));
      ereignis("info", lauf2.status === "fertig" ? "Fertig." : `Beendet mit Code ${code}.`);
      if (lauf2.status === "fertig") {
        try {
          nachErfolg(opts.modulId, opts.auftrag, anweisung);
        } catch (e) {
          console.error(e);
        }
      }
    }
    speichere(lauf2, opts.modulOrdner);
    planeFortsetzung(lauf2);
    melde();
  });
  melde();
  return lauf2;
}
function laufFortsetzen(modulId, modell) {
  const alt = laeufe.get(modulId);
  const k = kontexte.get(modulId);
  if (!alt || !k) throw Object.assign(new Error("Kein unterbrochener Lauf f\xFCr dieses Modul"), { status: 404 });
  if (alt.status === "laeuft") throw Object.assign(new Error("Der Lauf l\xE4uft bereits"), { status: 409 });
  return laufStarten({
    root: k.root,
    modulId,
    modulOrdner: k.modulOrdner,
    auftrag: alt.auftrag,
    modell: modell ?? k.modell,
    anweisung: alt.anweisung,
    fortsetzen: { session_id: alt.session_id, versuch: (alt.versuch ?? 1) + 1, start: alt.start }
  });
}
function laufVerwerfen(modulId) {
  clearTimeout(timer.get(modulId));
  const l = laeufe.get(modulId);
  const k = kontexte.get(modulId);
  if (!l || l.status === "laeuft") return false;
  l.status = "abgebrochen";
  l.fortsetzen_um = void 0;
  if (k) speichere(l, k.modulOrdner);
  melde();
  return true;
}
function laufAbbrechen(modulId) {
  const p = prozesse.get(modulId);
  const l = laeufe.get(modulId);
  if (!l) return false;
  clearTimeout(timer.get(modulId));
  l.status = "abgebrochen";
  l.fortsetzen_um = void 0;
  if (p) {
    p.kill("SIGTERM");
    setTimeout(() => p.kill("SIGKILL"), 5e3).unref();
  } else {
    const k = kontexte.get(modulId);
    if (k) speichere(l, k.modulOrdner);
    melde();
  }
  return true;
}
function alleAbbrechen() {
  for (const [id, p] of prozesse) {
    const l = laeufe.get(id);
    const k = kontexte.get(id);
    if (l && k) {
      l.status = "pausiert";
      l.fortsetzen_um = Date.now();
      speichere(l, k.modulOrdner);
    }
    p.kill("SIGTERM");
  }
}

// server/chat.ts
var MAX_BILDER = 40;
var LANG = 30;
var poppler = (befehl2, args2) => new Promise((ok) => execFile2(befehl2, args2, { env: { ...process.env, PATH: suchPfad() }, timeout: 6e4 }, (err, out) => ok(err ? null : String(out))));
async function teile(o) {
  const jePfad = /* @__PURE__ */ new Map();
  for (const d of o.dateien) jePfad.set(d.pfad, [...jePfad.get(d.pfad) ?? [], d]);
  const out = [];
  for (const [pfad, ds] of jePfad) {
    const labels = [...new Set(ds.map((d) => (d.label ?? "") + (d.label && d.seite ? ` (ab Seite ${d.seite})` : "")).filter(Boolean))].join(", ");
    const t = { name: `${labels ? `${labels}: ` : ""}${path4.basename(pfad)}`, pfad };
    if (pfad.toLowerCase().endsWith(".pdf")) {
      const n = Number(/^Pages:\s+(\d+)/m.exec(await poppler("pdfinfo", [path4.join(o.ordner, pfad)]) ?? "")?.[1]);
      if (n) t.gesamt = n;
      const ab = ds.map((d) => d.seite).filter((x) => !!x);
      if (n > LANG && ab.length) t.seiten = [...new Set(ab.flatMap((a) => Array.from({ length: 8 }, (_, k) => a - 1 + k)))].filter((x) => x >= 1 && x <= n).sort((a, b) => a - b);
    }
    out.push(t);
  }
  return out;
}
function bereich(seiten) {
  const out = [];
  for (let k = 0; k < seiten.length; ) {
    let e = k;
    while (seiten[e + 1] === seiten[e] + 1) e++;
    out.push(e > k ? `${seiten[k]}\u2013${seiten[e]}` : `${seiten[k]}`);
    k = e + 1;
  }
  return out.join(", ");
}
async function rendern(o, t, seiten, tmp, nr) {
  for (let k = 0; k < seiten.length; ) {
    let e = k;
    while (seiten[e + 1] === seiten[e] + 1) e++;
    await poppler("pdftoppm", ["-r", "110", "-png", "-f", String(seiten[k]), "-l", String(seiten[e]), path4.join(o.ordner, t.pfad), path4.join(tmp, `d${nr}`)]);
    k = e + 1;
  }
  return (await fsp4.readdir(tmp)).filter((f) => f.startsWith(`d${nr}-`)).sort((a, b) => a.localeCompare(b, void 0, { numeric: true })).map((f) => path4.join(tmp, f));
}
async function seitenBilder(o, tmp) {
  const bilder = [];
  const zeilen = [];
  for (const [i, t] of (await teile(o)).entries()) {
    const seiten = t.seiten ?? Array.from({ length: t.gesamt ?? 0 }, (_, k) => k + 1);
    const neu = seiten.length && bilder.length + seiten.length <= MAX_BILDER ? await rendern(o, t, seiten, tmp, i) : [];
    if (neu.length) {
      zeilen.push(`- ${t.name} (${t.pfad}) \u2013 angeh\xE4ngt als Bild ${bilder.length + 1}${neu.length > 1 ? `\u2013${bilder.length + neu.length}` : ""}: ${t.seiten ? `Seiten ${bereich(seiten)} von ${t.gesamt}; nur wenn das nicht reicht, weitere Seiten selbst nachlesen` : "alle Seiten"}`);
      bilder.push(...neu);
    } else zeilen.push(`- ${t.name} (${t.pfad}) \u2013 nicht angeh\xE4ngt, bitte selbst lesen (PDF-Seiten als Bild ansehen${t.seiten ? `; relevant sind die Seiten ${bereich(seiten)}` : ""})`);
  }
  return { bilder, zeilen };
}
var ROLLE = "Du bist Tutor in einem Lern-Dashboard und erkl\xE4rst \xDCbungsaufgaben.";
var FORMAT = "Antworte auf Deutsch in Markdown, Formeln in LaTeX mit $\u2026$ bzw. $$\u2026$$.";
var verlaufText = (v) => v?.length ? `Bisheriges Gespr\xE4ch:
${v.map((n) => `${n.von === "ich" ? "Frage" : "Antwort"}: ${n.text}`).join("\n\n")}

Neue Frage:
` : "";
var erstPrompt = (o, zeilen, hinweis = "F\xFCr angeh\xE4ngte Bilder keine Werkzeuge benutzen. Bleib bei diesen Dateien.") => `${ROLLE}
Kontext sind diese Dateien (relativ zum aktuellen Ordner):
${zeilen.join("\n")}
${hinweis}
${FORMAT} \xC4ndere keine Dateien, keine Datei-Zitate.

${verlaufText(o.verlauf)}${o.frage}`;
var CLAUDE = "claude:";
function lauf(befehl2, args2, eingabe, o) {
  return new Promise((ok, nein) => {
    const kind = spawn2(befehl2, args2, { cwd: o.ordner, env: { ...process.env, PATH: suchPfad() }, signal: o.signal, timeout: 10 * 60 * 1e3 });
    let thread = o.thread ?? "";
    let antwort = "";
    let fehler = "";
    let rest = "";
    let stderr = "";
    const zeile = (z) => {
      if (!z.startsWith("{")) return;
      try {
        const ev = JSON.parse(z);
        if (ev.type === "thread.started") thread = ev.thread_id;
        else if (ev.type === "item.completed" && ev.item?.type === "agent_message") antwort = ev.item.text;
        else if (ev.type === "error" || ev.type === "turn.failed") fehler = ev.message ?? ev.error?.message ?? fehler;
        else if (ev.type === "result") {
          if (ev.is_error) fehler = String(ev.result ?? "Claude Code meldet einen Fehler.");
          else [antwort, thread] = [String(ev.result ?? ""), CLAUDE + ev.session_id];
        }
      } catch {
      }
    };
    kind.stdout.on("data", (d) => {
      const zeilen = (rest + d).split("\n");
      rest = zeilen.pop() ?? "";
      zeilen.forEach(zeile);
    });
    kind.stderr.on("data", (d) => stderr = (stderr + d).slice(-2e3));
    kind.on("error", (e) => nein(Object.assign(new Error(e.message), { code: e.code, status: 500 })));
    kind.on("close", () => {
      zeile(rest);
      if (antwort && thread && !fehler) return ok({ antwort: antwort.replace(/:codex-file-citation\{path="([^"]*)"[^}]*\}/g, (_m, p) => path4.basename(p)).trim(), thread });
      nein(Object.assign(new Error(fehler || stderr.trim().split("\n").pop() || "Keine Antwort erhalten."), { status: 502 }));
    });
    kind.stdin.end(eingabe);
  });
}
async function claudeRunde(o) {
  const info2 = claudeInfo();
  if (!info2.verfuegbar || !info2.pfad) throw Object.assign(new Error("Weder Codex noch Claude Code wurden gefunden. F\xFCr den Chat eines von beiden installieren und anmelden (Terminal: \u201Ecodex login\u201C bzw. \u201Eclaude\u201C)."), { status: 404 });
  const args2 = ["-p", "--output-format", "json", "--allowedTools", "Read", "--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Task"];
  if (o.modell) args2.push("--model", o.modell);
  if (o.thread) args2.push("--resume", o.thread.slice(CLAUDE.length));
  const zeilen = (await teile(o)).map((t) => `- ${t.name} (${t.pfad})${t.seiten ? ` \u2013 relevant sind die Seiten ${bereich(t.seiten)} von ${t.gesamt}, lies nur diese` : ""}`);
  return lauf(info2.pfad, args2, o.thread ? o.frage : erstPrompt(o, zeilen, "Lies sie zuerst mit dem Read-Werkzeug. Bleib bei diesen Dateien."), o);
}
async function chatRunde(o) {
  if (o.thread?.startsWith(CLAUDE)) return claudeRunde(o);
  if (o.thread) return lauf("codex", ["exec", "resume", "--json", "--skip-git-repo-check", o.thread, "-"], o.frage, o);
  const tmp = await fsp4.mkdtemp(path4.join(os2.tmpdir(), "lerndashboard-chat-"));
  try {
    const { bilder, zeilen } = await seitenBilder(o, tmp);
    return await lauf("codex", ["exec", ...bilder.flatMap((b) => ["-i", b]), "--json", "--skip-git-repo-check", "-s", "read-only", "-"], erstPrompt(o, zeilen), o);
  } catch (e) {
    if (e.code === "ENOENT") return claudeRunde(o);
    throw e;
  } finally {
    await fsp4.rm(tmp, { recursive: true, force: true });
  }
}
var API = "api:";
var API_MODELLE = ["gpt-6.2-sol", "gpt-6.3-astra", "gpt-6.1-terra", "gpt-6-luna"];
var TEXT_ENDUNGEN = /\.(md|txt|tex|csv|json|py|m|log)$/i;
var keyDatei = (root2) => path4.join(root2, ".openai-key");
var apiKeyLesen = (root2) => fsp4.readFile(keyDatei(root2), "utf8").then((k) => k.trim(), () => "");
async function apiKeySpeichern(root2, key) {
  if (!key) return fsp4.rm(keyDatei(root2), { force: true });
  if (/\s/.test(key) || key.length > 400) throw Object.assign(new Error("Das sieht nicht nach einem API-Key aus."), { status: 400 });
  await fsp4.writeFile(keyDatei(root2), key + "\n", { mode: 384 });
  await fsp4.chmod(keyDatei(root2), 384);
}
async function apiAnhang(o) {
  const out = [];
  let bytes = 0;
  const lesen = async (datei) => {
    const roh = await fsp4.readFile(datei);
    if ((bytes += roh.length) > 3e7) throw Object.assign(new Error("Die Dateien sind zusammen zu gro\xDF f\xFCr die API (\xFCber 30 MB)."), { status: 413 });
    return roh;
  };
  const tmp = await fsp4.mkdtemp(path4.join(os2.tmpdir(), "lerndashboard-chat-"));
  try {
    for (const [i, t] of (await teile(o)).entries()) {
      const abs = path4.join(o.ordner, t.pfad);
      if (t.seiten) {
        out.push({ type: "input_text", text: `Datei \u201E${t.name}\u201C \u2013 Ausschnitt: Seiten ${bereich(t.seiten)} von ${t.gesamt}, je Seite ein Bild. Reicht der Ausschnitt nicht, sag, welche Seiten fehlen.` });
        for (const b of await rendern(o, t, t.seiten, tmp, i)) out.push({ type: "input_image", image_url: `data:image/png;base64,${(await lesen(b)).toString("base64")}` });
      } else if (t.pfad.toLowerCase().endsWith(".pdf")) {
        if ((t.gesamt ?? 0) > 150) throw Object.assign(new Error(`\u201E${path4.basename(t.pfad)}\u201C hat ${t.gesamt} Seiten und keine Seitenangabe \u2013 das ist zu viel f\xFCr eine Chat-Anfrage.`), { status: 413 });
        out.push({ type: "input_file", filename: path4.basename(t.pfad), file_data: `data:application/pdf;base64,${(await lesen(abs)).toString("base64")}` }, { type: "input_text", text: `Die Datei oben ist \u201E${t.name}\u201C.` });
      } else if (TEXT_ENDUNGEN.test(t.pfad)) out.push({ type: "input_text", text: `Datei \u201E${t.name}\u201C:
${(await lesen(abs)).toString("utf8")}` });
    }
  } finally {
    await fsp4.rm(tmp, { recursive: true, force: true });
  }
  return out;
}
async function apiRunde(o, stueck) {
  const res = await fetch(`${process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"}/responses`, {
    method: "POST",
    signal: o.signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${o.key}` },
    body: JSON.stringify({
      model: o.modell,
      stream: true,
      instructions: `${ROLLE} Die angeh\xE4ngten Dateien sind der Kontext; bleib dabei. ${FORMAT}`,
      // wird nicht mit der Unterhaltung gespeichert, daher jede Runde
      ...o.schnell ? { service_tier: "fast" } : {},
      ...o.thread ? { previous_response_id: o.thread.slice(API.length) } : {},
      input: [{ role: "user", content: [...o.thread ? [] : await apiAnhang(o), { type: "input_text", text: (o.thread ? "" : verlaufText(o.verlauf)) + o.frage }] }]
    })
  });
  if (!res.ok || !res.body) {
    const meldung = await res.json().then((j) => j?.error?.message, () => null);
    throw Object.assign(new Error(res.status === 401 ? "OpenAI lehnt den API-Key ab. Bitte in den Chat-Einstellungen pr\xFCfen." : `OpenAI: ${meldung ?? `HTTP ${res.status}`}`), { status: 502 });
  }
  let id = "";
  let rest = "";
  const dekoder = new TextDecoder();
  for await (const teil of res.body) {
    const zeilen = (rest + dekoder.decode(teil, { stream: true })).split("\n");
    rest = zeilen.pop() ?? "";
    for (const z of zeilen) {
      if (!z.startsWith("data:")) continue;
      let ev;
      try {
        ev = JSON.parse(z.slice(5));
      } catch {
        continue;
      }
      if (ev.type === "response.created") id = ev.response?.id ?? "";
      else if (ev.type === "response.output_text.delta") stueck(String(ev.delta ?? ""));
      else if (ev.type === "error" || ev.type === "response.failed") throw Object.assign(new Error(`OpenAI: ${ev.message ?? ev.error?.message ?? ev.response?.error?.message ?? ev.response?.incomplete_details?.reason ?? JSON.stringify(ev).slice(0, 400)}`), { status: 502 });
      else if (ev.type === "response.incomplete") throw Object.assign(new Error(`OpenAI hat die Antwort abgebrochen (${ev.response?.incomplete_details?.reason ?? "ohne Angabe"}).`), { status: 502 });
    }
  }
  if (!id) throw Object.assign(new Error("OpenAI hat keine Antwort geliefert."), { status: 502 });
  return { thread: API + id };
}

// server/basis.ts
import fsp5 from "node:fs/promises";
import path5 from "node:path";

// shared/aenderungen.ts
function aktiverPlan(m) {
  return m.plaene.filter((p) => !p.archiviert).sort((a, b) => (b.erstellt ?? "").localeCompare(a.erstellt ?? ""))[0];
}
function gueltigeBasis(m, plan) {
  const b = m.planBasis;
  if (!b || b.plan.id !== plan.id) return null;
  if ((b.plan.erstellt ?? "") !== (plan.erstellt ?? "") || (b.plan.version ?? 0) !== (plan.version ?? 0)) return null;
  return b;
}
var STUFE_TEXT = { nie: "nie gesehen", unsicher: "unsicher", mit_anleitung: "mit Anleitung", sicher: "sicher" };
var TAGE = { mo: "Mo", di: "Di", mi: "Mi", do: "Do", fr: "Fr", sa: "Sa", so: "So" };
var dt = (d) => d ? d.split("-").reverse().join(".") : "\u2013";
var kurz2 = (s, n = 120) => s.length > n ? s.slice(0, n - 1) + "\u2026" : s;
function rahmenDiff(alt, neu) {
  const out = [];
  const tAlt = new Map(alt.termine.map((t) => [t.id, t]));
  const tNeu = new Map(neu.termine.map((t) => [t.id, t]));
  const tName = (t) => `${t.titel || t.typ} (${dt(t.datum)})`;
  for (const t of neu.termine) {
    const a = tAlt.get(t.id);
    if (!a) out.push(`Neuer Termin: ${tName(t)}`);
    else if (a.datum !== t.datum) out.push(`Termin verschoben: ${t.titel || t.typ} ${dt(a.datum)} \u2192 ${dt(t.datum)}`);
    else if (a.titel !== t.titel || a.typ !== t.typ || (a.uhrzeit ?? "") !== (t.uhrzeit ?? "")) out.push(`Termin ge\xE4ndert: ${tName(t)}`);
  }
  for (const t of alt.termine) if (!tNeu.has(t.id)) out.push(`Termin entfernt: ${tName(t)}`);
  if ((alt.lernstart ?? "") !== (neu.lernstart ?? "")) out.push(`Lernstart: ${dt(alt.lernstart)} \u2192 ${dt(neu.lernstart)}`);
  if ((alt.lernende ?? "") !== (neu.lernende ?? "")) out.push(`Lernende: ${dt(alt.lernende)} \u2192 ${dt(neu.lernende)}`);
  const tage = (p) => (p.pensum.lerntage ?? []).map((t) => TAGE[t] ?? t).join(", ") || "frei";
  if (tage(alt) !== tage(neu)) out.push(`Lerntage: ${tage(alt)} \u2192 ${tage(neu)}`);
  if (alt.pensum.max_termine_pro_woche !== neu.pensum.max_termine_pro_woche) out.push(`Termine pro Woche: ${alt.pensum.max_termine_pro_woche} \u2192 ${neu.pensum.max_termine_pro_woche}`);
  if (alt.pensum.min_dauer_min !== neu.pensum.min_dauer_min || alt.pensum.max_dauer_min !== neu.pensum.max_dauer_min)
    out.push(`Dauer pro Termin: ${alt.pensum.min_dauer_min}\u2013${alt.pensum.max_dauer_min} min \u2192 ${neu.pensum.min_dauer_min}\u2013${neu.pensum.max_dauer_min} min`);
  if ((alt.pensum.tageszeit ?? "egal") !== (neu.pensum.tageszeit ?? "egal")) out.push(`Tageszeit: ${alt.pensum.tageszeit ?? "egal"} \u2192 ${neu.pensum.tageszeit ?? "egal"}`);
  const zr = (art, a, n, extra) => {
    const am = new Map(a.map((z) => [z.id, z]));
    const nm = new Map(n.map((z) => [z.id, z]));
    const txt = (z) => `${z.grund ? z.grund + " " : ""}${dt(z.von)}\u2013${dt(z.bis)}${extra ? extra(z) : ""}`;
    for (const z of n) {
      const x = am.get(z.id);
      if (!x) out.push(`Neue ${art}: ${txt(z)}`);
      else if (x.von !== z.von || x.bis !== z.bis || extra && extra(x) !== extra(z)) out.push(`${art} ge\xE4ndert: ${txt(x)} \u2192 ${txt(z)}`);
    }
    for (const z of a) if (!nm.has(z.id)) out.push(`${art} entfernt: ${txt(z)}`);
  };
  zr("Sperrzeit", alt.sperrzeiten, neu.sperrzeiten);
  zr("Intensivphase", alt.intensivphasen, neu.intensivphasen, (z) => z.stunden_pro_tag || z.tage_pro_woche ? ` (${z.stunden_pro_tag ?? "?"} h/Tag, ${z.tage_pro_woche ?? "?"} Tage/Woche)` : "");
  const feld = (name, a, n) => (a ?? "") !== (n ?? "") && out.push(`${name}: ${a || "\u2013"} \u2192 ${n || "\u2013"}`);
  feld("Hilfsmittel", alt.hilfsmittel, neu.hilfsmittel);
  if ((alt.hilfsmittel_detail ?? "") !== (neu.hilfsmittel_detail ?? "")) out.push(`Hilfsmittel-Details: ${kurz2(neu.hilfsmittel_detail || "\u2013")}`);
  feld("Vorlesung", alt.vorlesung, neu.vorlesung);
  feld("Aufgabenstil", alt.aufgabenstil, neu.aufgabenstil);
  feld("Probeklausur", alt.probeklausur, neu.probeklausur);
  if ((alt.hinweise ?? "").trim() !== (neu.hinweise ?? "").trim()) out.push(`Hinweise ge\xE4ndert: \u201E${kurz2((neu.hinweise ?? "").trim() || "\u2013", 200)}\u201C`);
  return out;
}
function aenderungenBerechnen(m, heute2, jetzt2 = (/* @__PURE__ */ new Date()).toISOString()) {
  const plan = aktiverPlan(m);
  if (!plan) return null;
  const basis = gueltigeBasis(m, plan);
  const seitIso = basis?.zeit ?? plan.erstellt ?? "";
  const seitMs = seitIso ? Date.parse(seitIso) : 0;
  const seitTag = seitIso.slice(0, 10);
  const neu = [];
  const geaendert = [];
  const entfernt = [];
  if (basis) {
    const jetztSet = /* @__PURE__ */ new Set();
    const gleich = new Set(m.materialGleich ?? []);
    for (const d of m.materialInfo) {
      jetztSet.add(d.pfad);
      const b = basis.material[d.pfad];
      if (!b) neu.push(d.pfad);
      else if ((b.groesse !== d.groesse || Math.abs(b.geaendert - d.geaendert) > 1500) && !gleich.has(d.pfad)) geaendert.push(d.pfad);
    }
    for (const p of Object.keys(basis.material)) if (!jetztSet.has(p)) entfernt.push(p);
  } else {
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
  let rahmenDetails = [];
  let rahmenGeaendert = false;
  const texte2 = [];
  if (basis?.planung && m.planung) {
    rahmenDetails = rahmenDiff(basis.planung, m.planung);
    rahmenGeaendert = rahmenDetails.length > 0;
    for (const feld of ["hinweise", "hilfsmittel_detail"]) {
      const vorher = (basis.planung[feld] ?? "").trim();
      const jetztT = (m.planung[feld] ?? "").trim();
      if (vorher !== jetztT) texte2.push({ feld, vorher, jetzt: jetztT });
    }
  } else if (m.planung?.aktualisiert && spaeter(m.planung.aktualisiert, plan.basis?.planung ?? plan.erstellt)) {
    rahmenGeaendert = true;
    rahmenDetails = ["Rahmen nach dem Plan gespeichert \u2013 fr\xFChere Werte unbekannt, bitte mit dem Plan abgleichen"];
  }
  const titel = new Map((m.modul?.themen ?? []).map((t) => [t.id, t.titel]));
  const einschaetzung = [];
  for (const [id, verlauf] of Object.entries(m.fortschritt.themen)) {
    const jetztE = verlauf.at(-1);
    if (!jetztE) continue;
    let vorher;
    if (basis) vorher = basis.themen[id];
    else {
      const grenze = plan.basis?.einschaetzung ?? seitTag;
      if (!(jetztE.am > grenze)) continue;
      vorher = [...verlauf].reverse().find((e) => e.am <= grenze)?.stufe;
    }
    if (vorher !== jetztE.stufe) einschaetzung.push({ thema: id, titel: titel.get(id), vorher, jetzt: jetztE.stufe });
  }
  einschaetzung.sort((a, b) => a.thema.localeCompare(b.thema));
  let erledigt = 0;
  const schwer = [];
  const uebersprungen = [];
  for (const [k, a] of Object.entries(m.fortschritt.aufgaben)) {
    if (seitMs && Date.parse(a.am) <= seitMs) continue;
    if (a.status === "erledigt") erledigt++;
    else if (a.status === "schwer") schwer.push(k);
    else if (a.status === "uebersprungen") uebersprungen.push(k);
  }
  const rueckstand = [];
  for (const i of alleEinheiten([m])) {
    if (i.plan.id !== plan.id || i.datum >= heute2) continue;
    for (const k of i.keys) if (!m.fortschritt.aufgaben[k]) rueckstand.push(k);
  }
  const verschoben = Object.values(m.fortschritt.verschiebungen).filter((v) => !seitMs || Date.parse(v.am) > seitMs).length;
  const analyseNeuer = !!(m.modul?.analyse?.stand && seitTag && m.modul.analyse.stand > seitTag);
  const z = [];
  const anz = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
  if (neu.length) z.push(`${anz(neu.length, "neue Datei", "neue Dateien")} im Material`);
  if (geaendert.length) z.push(`${anz(geaendert.length, "ge\xE4nderte Datei", "ge\xE4nderte Dateien")}`);
  if (entfernt.length) z.push(`${anz(entfernt.length, "Datei", "Dateien")} entfernt`);
  if (analyseNeuer && !neu.length && !geaendert.length) z.push("Analyse wurde nach dem Plan erg\xE4nzt");
  z.push(...rahmenDetails.slice(0, 4));
  if (rahmenDetails.length > 4) z.push(`\u2026 und ${rahmenDetails.length - 4} weitere \xC4nderungen am Rahmen`);
  for (const e of einschaetzung.slice(0, 4)) z.push(`Einsch\xE4tzung ${e.thema}${e.titel ? " " + e.titel : ""}: ${e.vorher ? STUFE_TEXT[e.vorher] : "offen"} \u2192 ${STUFE_TEXT[e.jetzt]}`);
  if (einschaetzung.length > 4) z.push(`\u2026 und ${einschaetzung.length - 4} weitere Einsch\xE4tzungen`);
  if (schwer.length) z.push(`${anz(schwer.length, "Aufgabe", "Aufgaben")} als schwer markiert`);
  if (uebersprungen.length) z.push(`${anz(uebersprungen.length, "Aufgabe", "Aufgaben")} \xFCbersprungen`);
  if (rueckstand.length) z.push(`${anz(rueckstand.length, "offene Aufgabe", "offene Aufgaben")} aus vergangenen Einheiten`);
  const anlass = !!(neu.length || geaendert.length || entfernt.length || rahmenGeaendert || einschaetzung.length || schwer.length || uebersprungen.length || rueckstand.length || analyseNeuer);
  return {
    schema: "lerndashboard/aenderungen@1",
    erstellt: jetzt2,
    plan: { id: plan.id, version: plan.version, erstellt: plan.erstellt },
    basis_bekannt: !!basis,
    material: { neu, geaendert, entfernt },
    rahmen: { geaendert: rahmenGeaendert, details: rahmenDetails, ...texte2.length ? { texte: texte2 } : {} },
    einschaetzung,
    fortschritt: { erledigt, schwer, uebersprungen, rueckstand, verschoben },
    analyse_neuer: analyseNeuer,
    anlass,
    zusammenfassung: z
  };
}
function spaeter(a, b) {
  const x = Date.parse(a), y = Date.parse(b ?? "");
  return Number.isNaN(y) || !Number.isNaN(x) && x > y + 6e4;
}

// server/basis.ts
var themenStand = (m) => Object.fromEntries(
  Object.entries(m.fortschritt.themen).map(([id, v]) => [id, v.at(-1)?.stufe]).filter(([, s]) => s)
);
async function startBasisSichern(modulOrdner, m) {
  const b = { zeit: jetzt(), planung: m.planung, themen: themenStand(m) };
  await atomarSchreiben(path5.join(modulOrdner, PFADE.startBasis), JSON.stringify(b, null, 2) + "\n");
}
async function aenderungenErmitteln(_modulOrdner, m) {
  return aenderungenBerechnen(m, heute(), jetzt());
}
async function aenderungenSchreiben(modulOrdner, m) {
  const a = await aenderungenErmitteln(modulOrdner, m);
  if (!a) return null;
  const aus = { ...a, hinweis: "Vom Lerndashboard beim Start von \u201EAktualisieren\u201C geschrieben. Claude liest diese Datei nur (Prompt 2.3, 7.6, 7.7)." };
  await atomarSchreiben(path5.join(modulOrdner, PFADE.aenderungen), JSON.stringify(aus, null, 2) + "\n");
  return a;
}
async function planBasisSchreiben(moduleDir2, modulId, teilweise = false) {
  const ordner = path5.join(moduleDir2, modulId);
  let start = null;
  try {
    start = JSON.parse(await fsp5.readFile(path5.join(ordner, PFADE.startBasis), "utf8"));
  } catch {
  }
  const m = await scanModul(moduleDir2, modulId);
  const plan = aktiverPlan(m);
  if (!plan) return;
  const alt = teilweise ? m.planBasis : null;
  const inventar = new Map((m.inventar?.dateien ?? []).map((d) => [d.pfad, d.sha256]));
  const nurBearbeitetes = teilweise && (!!alt || inventar.size > 0);
  const material = {};
  for (const d of m.materialInfo) {
    const jetztE = { groesse: d.groesse, geaendert: d.geaendert, sha256: await sha256(path5.join(ordner, d.pfad), d.groesse, d.geaendert) };
    if (!nurBearbeitetes) {
      material[d.pfad] = jetztE;
      continue;
    }
    const vorher = alt?.material[d.pfad];
    const unveraendert = vorher?.sha256 && vorher.sha256 === jetztE.sha256;
    const eingelesen = inventar.has(d.pfad) && (!inventar.get(d.pfad) || inventar.get(d.pfad) === jetztE.sha256);
    if (unveraendert || eingelesen) material[d.pfad] = jetztE;
    else if (vorher) material[d.pfad] = vorher;
  }
  const b = {
    schema: "lerndashboard/planbasis@1",
    zeit: start?.zeit ?? plan.erstellt ?? jetzt(),
    plan: { id: plan.id, version: plan.version, erstellt: plan.erstellt },
    planung: alt ? alt.planung : start ? start.planung : m.planung,
    themen: alt ? alt.themen : start?.themen ?? themenStand(m),
    material
  };
  await atomarSchreiben(path5.join(ordner, PFADE.planBasis), JSON.stringify(b, null, 1) + "\n");
}

// shared/version.ts
var VERSION = "2.12.0";

// server/main.ts
var hier = path6.dirname(fileURLToPath(import.meta.url));
var appDir = path6.resolve(hier, "..");
function argWert(args2, name) {
  const i = args2.indexOf(name);
  if (i !== -1 && args2[i + 1]) return args2[i + 1];
  const pre = args2.find((a) => a.startsWith(name + "="));
  return pre?.slice(name.length + 1);
}
var args = process.argv.slice(2);
var befehl = args[0] && (!args[0].startsWith("-") || ["--version", "--help"].includes(args[0])) ? args[0] : "serve";
var root = path6.resolve(argWert(args, "--root") ?? process.env.LERNDASHBOARD_ROOT ?? path6.resolve(appDir, ".."));
var moduleDir = path6.join(root, "Module");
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

  Standard-Wurzel: Ordner \xFCber App/ (enth\xE4lt Module/).`);
}
async function ankiBefehl(ziele) {
  const ids = (ziele.length ? ziele.map((t) => t.replace(/\/$/, "").split("/").pop()) : fs5.readdirSync(moduleDir)).filter(
    (id) => fs5.existsSync(path6.join(moduleDir, id, "Lernprogramm", "05_Anki", "deck.txt"))
  );
  if (!ids.length) {
    console.error("Kein Anki-Deck gefunden (Lernprogramm/05_Anki/deck.txt).");
    process.exit(ziele.length ? 2 : 0);
  }
  let fehler = 0;
  for (const id of ids) {
    const r = await ankiReparieren(path6.join(moduleDir, id), id);
    fehler += r.doppelt.length;
    console.log(`${r.doppelt.length ? "\u2717" : "\u2713"} ${id}: ${r.karten} Karten, ${r.geaendert ? `angepasst (${r.ohnePraefix} IDs mit Pr\xE4fix versehen, Stapel ${ankiStapel(id)}), alte Fassung in 99_Archiv` : "schon in Ordnung"}`);
    if (r.doppelt.length) console.log(`   FEHLER doppelte Karten-IDs: ${r.doppelt.join(", ")}`);
  }
  process.exit(fehler ? 1 : 0);
}
async function validieren(ziele) {
  const z = await scanAlles(root, moduleDir);
  let module = z.module;
  if (ziele.length) {
    module = z.module.filter((m) => ziele.some((t) => path6.resolve(t) === m.ordner || t.replace(/\/$/, "").split("/").pop() === m.id));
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
    const plan = m.plaene.map((p) => `${p.id} (${p.einheiten.length} Einheiten)`).join(", ") || "keine Pl\xE4ne";
    console.log(`
${f.length ? "\u2717" : "\u2713"} ${m.id} \u2014 ${m.modul ? "modul.json ok" : "keine modul.json"}; ${plan}`);
    for (const p of [...f, ...w]) console.log(`   ${p.schwere === "fehler" ? "FEHLER " : "Warnung"}  ${p.datei}${p.pfad ? " " + p.pfad : ""}: ${p.meldung}`);
  }
  console.log(fehler ? `
${fehler} Fehler.` : "\nAlles g\xFCltig.");
  process.exit(fehler ? 1 : 0);
}
async function starten() {
  const port = Number(argWert(args, "--port") ?? process.env.LERNDASHBOARD_PORT ?? process.env.PORT ?? 4747);
  const host = "127.0.0.1";
  const clientDir = path6.join(appDir, "dist", "client");
  const url = `http://localhost:${port}`;
  await claudeSuchen((await leseEinstellungen(root)).claude.pfad || void 0);
  const scan = async () => ({ ...await scanAlles(root, moduleDir), claude: claudeInfo(), laeufe: [] });
  let zustand = await scan();
  let stand = 1;
  const clients = /* @__PURE__ */ new Set();
  const senden_alle = (ev, daten) => {
    for (const c of clients) c.write(`event: ${ev}
data: ${daten}

`);
  };
  let laufTimer = null;
  setMelder(() => {
    if (laufTimer) return;
    laufTimer = setTimeout(() => {
      laufTimer = null;
      senden_alle("laeufe", JSON.stringify(alleLaeufe()));
    }, 250);
  });
  laeufeLaden(root, moduleDir, zustand.einstellungen.claude.modell || void 0);
  setNachErfolg((modulId, auftrag, anweisung) => {
    if (auftrag === "vorbereiten") return;
    planBasisSchreiben(moduleDir, modulId, !!anweisung).catch((e) => console.error("Bezugsstand nicht gespeichert:", e));
  });
  process.on("unhandledRejection", (e) => console.error("Unbehandelter Fehler:", e));
  process.on("SIGINT", () => (alleAbbrechen(), process.exit(0)));
  process.on("SIGTERM", () => (alleAbbrechen(), process.exit(0)));
  let timer2 = null;
  const neuScannen = () => {
    if (timer2) clearTimeout(timer2);
    timer2 = setTimeout(async () => {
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
    fs5.watch(moduleDir, { recursive: true }, (_ev, datei) => {
      const d = String(datei ?? "");
      if (/(^|\/)\.[^/]*\.tmp$/.test(d) || d.endsWith(".DS_Store") || d.includes("/00_Status/laeufe") && !d.endsWith("plan_basis.json")) return;
      neuScannen();
    });
  } catch (e) {
    console.warn("Dateibeobachtung nicht verf\xFCgbar, Fallback auf 3-s-Polling:", e.message);
    setInterval(neuScannen, 3e3);
  }
  try {
    fs5.watch(root, (_ev, datei) => String(datei ?? "") === "einstellungen.json" && neuScannen());
  } catch {
  }
  setInterval(() => {
    for (const c of clients) c.write(`: ping

`);
  }, 25e3);
  const modulOrdner = (id) => {
    if (typeof id !== "string" || !id || id.includes("/") || id.includes("\\") || id.startsWith(".")) throw httpFehler(400, "ung\xFCltiges Modul");
    const o = path6.join(moduleDir, id);
    if (!fs5.existsSync(o)) throw httpFehler(404, "Modul nicht gefunden");
    return o;
  };
  const sichererPfad = (basis, rel) => {
    if (typeof rel !== "string" || !rel) throw httpFehler(400, "Pfad fehlt");
    const abs = path6.resolve(basis, rel);
    if (abs !== basis && !abs.startsWith(basis + path6.sep)) throw httpFehler(403, "Pfad au\xDFerhalb des Modulordners");
    return abs;
  };
  const server = http.createServer(async (req, res) => {
    try {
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
      if (p === "/api/chat/key" && req.method === "GET") return senden(res, 200, { hinterlegt: !!await apiKeyLesen(root), modelle: API_MODELLE });
      if (p === "/api/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
        res.write(`event: zustand
data: ${stand}

`);
        clients.add(res);
        req.on("close", () => clients.delete(res));
        return;
      }
      if (p === "/api/baum" && req.method === "GET") {
        const o = modulOrdner(u.searchParams.get("modul"));
        return senden(res, 200, await dateibaum(o));
      }
      if (p.startsWith("/datei/") && (req.method === "GET" || req.method === "HEAD")) {
        const teile2 = p.slice("/datei/".length).split("/").map(decodeURIComponent);
        const o = modulOrdner(teile2.shift());
        return await dateiSenden(req, res, sichererPfad(o, teile2.join("/")), "no-cache", true);
      }
      if (p === "/api/kalender.ics" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-cache" });
        return res.end(ics(zustand, u.searchParams.get("modul")));
      }
      if (p === "/api/anki" && req.method === "GET") {
        const o = modulOrdner(u.searchParams.get("modul"));
        const id = path6.basename(o);
        const roh = await fsp6.readFile(path6.join(o, "Lernprogramm", "05_Anki", "deck.txt"), "utf8").catch(() => {
          throw httpFehler(404, "Kein Anki-Deck in diesem Kurs");
        });
        const name = `${id}-Anki.txt`;
        res.writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
          "Cache-Control": "no-store"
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
          const ops = Array.isArray(body.ops) ? body.ops : [body.op];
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
          if (idx !== -1) zustand.module[idx] = await scanModul(moduleDir, path6.basename(o));
          meldeZustand();
          return senden(res, 200, { ok: true, ...r });
        }
        if (p === "/api/anki-oeffnen") {
          const o = modulOrdner(body.modul);
          const id = path6.basename(o);
          if (process.platform !== "darwin") throw httpFehler(501, "nur macOS");
          const roh = await fsp6.readFile(path6.join(o, "Lernprogramm", "05_Anki", "deck.txt"), "utf8").catch(() => {
            throw httpFehler(404, "Kein Anki-Deck in diesem Kurs");
          });
          const dir = path6.join(os3.tmpdir(), "Lerndashboard-Anki");
          await fsp6.mkdir(dir, { recursive: true });
          const datei2 = path6.join(dir, `${id.replace(/[^\p{L}\p{N}._-]+/gu, "_")}-Anki.txt`);
          await fsp6.writeFile(datei2, ankiNormalisieren(roh, id).text, "utf8");
          await new Promise(
            (ok, nein) => execFile3("open", ["-a", "Anki", datei2], (err) => err ? nein(httpFehler(404, "Anki wurde nicht gefunden. Lade die Datei herunter und importiere sie in Anki \xFCber Datei \u2192 Importieren.")) : ok())
          );
          return senden(res, 200, { ok: true });
        }
        if (p === "/api/einstellungen") {
          const vorher = zustand.einstellungen.claude.pfad ?? "";
          zustand.einstellungen = await einstellungenSpeichern(root, body.einstellungen);
          if ((zustand.einstellungen.claude.pfad ?? "") !== vorher) await claudeSuchen(zustand.einstellungen.claude.pfad || void 0);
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
          const dateien = (Array.isArray(body.dateien) ? body.dateien : []).slice(0, 8).map((d) => {
            const abs = sichererPfad(o, d?.pfad);
            if (!fs5.existsSync(abs)) throw httpFehler(404, `Datei nicht gefunden: ${d.pfad}`);
            return { pfad: path6.relative(o, abs), label: typeof d.label === "string" ? d.label.replace(/\s+/g, " ").slice(0, 60) : void 0, seite: Number.isInteger(d.seite) && d.seite > 0 ? d.seite : void 0 };
          });
          const frage = String(body.frage ?? "").trim();
          if (!frage || frage.length > 2e4) throw httpFehler(400, "Frage fehlt oder ist zu lang");
          const thread = body.thread == null ? void 0 : String(body.thread);
          const perApi = body.weg === "api";
          if (thread !== void 0 && !(perApi ? /^api:resp_[\w-]{1,200}$/ : /^(claude:)?[0-9a-f-]{36}$/i).test(thread)) throw httpFehler(400, "ung\xFCltige Unterhaltung");
          if (!thread && !dateien.length) throw httpFehler(400, "Dateien fehlen");
          const verlauf = (Array.isArray(body.verlauf) ? body.verlauf : []).slice(-40).map((n) => ({ von: String(n?.von), text: String(n?.text ?? "").slice(0, 2e4) }));
          const ab = new AbortController();
          res.on("close", () => ab.abort());
          if (!perApi) return senden(res, 200, await chatRunde({ ordner: o, dateien, frage, thread, verlauf, modell: zustand.einstellungen.claude.modell || void 0, signal: ab.signal }));
          const key = await apiKeyLesen(root);
          if (!key) throw httpFehler(400, "Kein OpenAI-API-Key hinterlegt. Bitte in den Chat-Einstellungen (Zahnrad neben \u201ESenden\u201C) eintragen.");
          const modell = API_MODELLE.includes(body.modell) ? body.modell : API_MODELLE[0];
          res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" });
          const zeile = (z) => res.write(JSON.stringify(z) + "\n");
          try {
            zeile(await apiRunde({ ordner: o, dateien, frage, thread, verlauf, modell, key, schnell: body.schnell === true, signal: ab.signal }, (delta) => zeile({ delta })));
          } catch (e) {
            if (!ab.signal.aborted) {
              console.error(`${(/* @__PURE__ */ new Date()).toISOString()} Chat \xFCber API (${modell}${body.schnell === true ? ", Fast Mode" : ""}, ${dateien.map((d) => d.pfad).join(" + ") || "Folgefrage"}):`, e.message ?? e);
              zeile({ fehler: e.message ?? String(e) });
            }
          }
          return res.end();
        }
        if (p === "/api/chat/key") {
          await apiKeySpeichern(root, String(body.key ?? "").trim());
          return senden(res, 200, { hinterlegt: !!await apiKeyLesen(root) });
        }
        if (p === "/api/claude/start") {
          const o = modulOrdner(body.modul);
          if (!claudeInfo().verfuegbar) await claudeSuchen(zustand.einstellungen.claude.pfad || void 0);
          const mz = zustand.module.find((x) => x.ordner === o);
          let auftrag = body.auftrag === "planen" || body.auftrag === "aktualisieren" ? body.auftrag : "vorbereiten";
          if (auftrag === "aktualisieren" && (!mz || !aktiverPlan(mz))) auftrag = "planen";
          if (auftrag !== "vorbereiten" && mz) {
            await startBasisSichern(o, mz);
            if (aktiverPlan(mz)) await aenderungenSchreiben(o, mz);
          }
          const anweisung = typeof body.anweisung === "string" && body.anweisung.trim() ? body.anweisung.trim().slice(0, ANWEISUNG_MAX) : void 0;
          const lauf2 = laufStarten({ root, modulId: path6.basename(o), modulOrdner: o, auftrag, anweisung, modell: zustand.einstellungen.claude.modell || void 0 });
          return senden(res, 200, { ok: true, lauf: lauf2 });
        }
        if (p === "/api/claude/fortsetzen") {
          const o = modulOrdner(body.modul);
          return senden(res, 200, { ok: true, lauf: laufFortsetzen(path6.basename(o), zustand.einstellungen.claude.modell || void 0) });
        }
        if (p === "/api/claude/verwerfen") {
          return senden(res, 200, { ok: laufVerwerfen(String(body.modul ?? "")) });
        }
        if (p === "/api/claude/stopp") {
          return senden(res, 200, { ok: laufAbbrechen(String(body.modul ?? "")) });
        }
        if (p === "/api/claude/suchen") {
          const info2 = await claudeSuchen(zustand.einstellungen.claude.pfad || void 0);
          meldeZustand();
          return senden(res, 200, info2);
        }
        if (p === "/api/oeffnen") {
          const o = modulOrdner(body.modul);
          const abs = body.pfad ? sichererPfad(o, body.pfad) : o;
          if (!fs5.existsSync(abs)) throw httpFehler(404, "Datei nicht gefunden");
          if (process.platform !== "darwin") throw httpFehler(501, "\xD6ffnen in Apps geht nur auf macOS");
          const mit = String(body.mit ?? "standard");
          const a = mit === "vorschau" ? ["-a", "Preview", abs] : mit === "finder" ? ["-R", abs] : [abs];
          await new Promise((ok, nein) => execFile3("open", a, (err) => err ? nein(httpFehler(500, err.message)) : ok()));
          return senden(res, 200, { ok: true });
        }
        if (p === "/api/module-oeffnen") {
          if (process.platform !== "darwin") throw httpFehler(501, "nur macOS");
          execFile3("open", [moduleDir]);
          return senden(res, 200, { ok: true });
        }
        if (p === "/api/beenden") {
          senden(res, 200, { ok: true });
          alleAbbrechen();
          setTimeout(() => {
            if (process.env.LERNDASHBOARD_DIENST === "1") {
              execFile3("/bin/bash", [path6.join(appDir, "scripts", "dienst.sh"), "stop"], () => process.exit(0));
            } else process.exit(0);
          }, 200);
          return;
        }
        if (p === "/api/neustart") {
          if (process.env.LERNDASHBOARD_DIENST !== "1") throw httpFehler(409, "L\xE4uft nicht als Hintergrunddienst \u2013 bitte \u201ELerndashboard starten.command\u201C ausf\xFChren.");
          senden(res, 200, { ok: true });
          alleAbbrechen();
          setTimeout(() => process.exit(75), 300);
          return;
        }
        if (p === "/api/url-oeffnen") {
          const ziel = String(body.url ?? "");
          if (!/^https:\/\/claude\.ai\//.test(ziel)) throw httpFehler(400, "Nur claude.ai-Adressen");
          if (process.platform !== "darwin") throw httpFehler(501, "nur macOS");
          execFile3("open", [ziel]);
          return senden(res, 200, { ok: true });
        }
      }
      if (p.startsWith("/api/")) return senden(res, 404, { fehler: "unbekannter Endpunkt" });
      if (!fs5.existsSync(clientDir)) {
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Frontend nicht gebaut. Im Ordner App: pnpm install && pnpm build (oder im Dev-Modus: pnpm dev \u2192 http://localhost:5173)");
      }
      let datei = sichererPfadStatic(clientDir, p);
      if (!datei || !fs5.existsSync(datei) || fs5.statSync(datei).isDirectory()) {
        if (p.startsWith("/pdfjs/") || p.startsWith("/assets/")) return senden(res, 404, { fehler: "nicht gefunden" });
        datei = path6.join(clientDir, "index.html");
      }
      return await dateiSenden(req, res, datei, p.startsWith("/assets/") ? "public, max-age=31536000, immutable" : p.startsWith("/pdfjs/") ? "public, max-age=604800" : "no-cache");
    } catch (e) {
      const status = e.status ?? 500;
      if (status === 500) console.error(e);
      if (!res.headersSent) senden(res, status, { fehler: e.message ?? String(e) });
      else res.end();
    }
  });
  server.on("error", (e) => {
    if (e.code === "EADDRINUSE") {
      console.log(`Port ${port} ist belegt \u2013 l\xE4uft das Dashboard schon? \u2192 ${url}`);
      if (args.includes("--open") && process.platform === "darwin") execFile3("open", [url]);
      process.exit(0);
    }
    throw e;
  });
  server.listen(port, host, () => {
    console.log(`Lerndashboard ${VERSION} l\xE4uft: ${url}`);
    console.log(`Wurzel: ${root}`);
    console.log(`Module: ${zustand.module.map((m) => m.id).join(", ") || "(noch keine)"}`);
    if (args.includes("--open") && process.platform === "darwin") execFile3("open", [url]);
  });
}
function httpFehler(status, meldung) {
  const e = new Error(meldung);
  e.status = status;
  return e;
}
function senden(res, status, daten) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(daten));
}
async function jsonBody(req) {
  const teile2 = [];
  let laenge = 0;
  for await (const c of req) {
    laenge += c.length;
    if (laenge > 4e6) throw httpFehler(413, "Anfrage zu gro\xDF");
    teile2.push(c);
  }
  if (!laenge) return {};
  try {
    return JSON.parse(Buffer.concat(teile2).toString("utf8"));
  } catch {
    throw httpFehler(400, "ung\xFCltiges JSON");
  }
}
function sichererPfadStatic(basis, p) {
  const abs = path6.resolve(basis, "." + decodeURIComponent(p));
  return abs.startsWith(basis) ? abs : null;
}
var MIME = {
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
  ".wasm": "application/wasm"
};
async function dateiSenden(req, res, abs, cache2 = "no-cache", material = false) {
  let st;
  try {
    st = await fsp6.stat(abs);
  } catch {
    throw httpFehler(404, "Datei nicht gefunden");
  }
  if (!st.isFile()) throw httpFehler(400, "Keine Datei");
  const typ = MIME[path6.extname(abs).toLowerCase()] ?? "application/octet-stream";
  const headers = {
    "Content-Type": typ,
    "Accept-Ranges": "bytes",
    "Cache-Control": cache2,
    "Last-Modified": st.mtime.toUTCString(),
    "X-Mtime": String(st.mtimeMs),
    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(path6.basename(abs))}`,
    ...material && /html|svg|xml/.test(typ) ? { "Content-Security-Policy": "sandbox" } : {}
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
      return void fs5.createReadStream(abs, { start, end: ende }).on("error", () => res.destroy()).pipe(res);
    }
  }
  res.writeHead(200, { ...headers, "Content-Length": st.size });
  if (req.method === "HEAD") return res.end();
  fs5.createReadStream(abs).on("error", () => res.destroy()).pipe(res);
}
function icsText(s) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
function icsFalten(zeile) {
  const out = [];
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
function ics(z, nurModul) {
  const module = (nurModul ? z.module.filter((m) => m.id === nurModul) : z.module).filter((m) => !m.fortschritt.abgeschlossen);
  const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lerndashboard//DE", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Lernplan", "X-PUBLISHED-TTL:PT1H"];
  const d8 = (iso) => iso.replace(/-/g, "");
  const naechsterTag = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt2 = new Date(Date.UTC(y, m - 1, d + 1));
    return dt2.toISOString().slice(0, 10);
  };
  const zeitpunkt = (iso, hhmm, plusMin = 0) => {
    const [y, m, d] = iso.split("-").map(Number);
    const [h, mi] = hhmm.split(":").map(Number);
    const dt2 = new Date(Date.UTC(y, m - 1, d, h, mi + plusMin));
    return dt2.toISOString().slice(0, 16).replace(/[-:]/g, "") + "00";
  };
  for (const info2 of alleEinheiten(module)) {
    const e = info2.einheit;
    const fertig = info2.erledigt === info2.gesamt;
    const beschr = aufgabeMitKey(info2).filter((x) => x.aufgabe).map((x) => `${info2.modulTitel}: ${x.aufgabe.titel}${x.aufgabe.dauer_min ? ` (${x.aufgabe.dauer_min} min)` : ""}`).join("\n");
    L.push("BEGIN:VEVENT", `UID:${info2.modulId}-${info2.plan.id}-${e.id}@lerndashboard`.replace(/\s/g, "_"), `DTSTAMP:${stamp}`);
    if (e.uhrzeit) {
      L.push(`DTSTART:${zeitpunkt(info2.datum, e.uhrzeit)}`, `DTEND:${zeitpunkt(info2.datum, e.uhrzeit, info2.minutenGeplant || 60)}`);
    } else {
      L.push(`DTSTART;VALUE=DATE:${d8(info2.datum)}`, `DTEND;VALUE=DATE:${d8(naechsterTag(info2.datum))}`, "TRANSP:TRANSPARENT");
    }
    L.push(icsFalten(`SUMMARY:${icsText(`${fertig ? "\u2713 " : ""}${info2.modulTitel} \xB7 ${e.titel}`)}`));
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
