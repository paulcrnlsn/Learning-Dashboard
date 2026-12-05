import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, CircleDashed, ExternalLink, Loader2, MessageSquareText, Plus, Sparkles, Trash2, X } from "lucide-react";
import type { Auftrag, HilfsmittelProfil, Intensivphase, ModulZustand, Planung, Termin, TerminTyp, Wochentag, Zeitraum } from "../../../shared/types";
import { aenderungenBerechnen, aktiverPlan } from "../../../shared/aenderungen";
import { STANDARD_PLANUNG } from "../../../shared/types";
import { isoHeute } from "../../../shared/logik";
import { api, hrefFuer, useStore } from "../../store";
import { datumMitWt, dauer, TERMIN_LABEL } from "../../format";
import { befehl } from "../../befehle";
import { Karte, Knopf, Kopieren, Segmente, eingabeKlasse } from "../../components/ui";
import { Markdown } from "../../components/Markdown";
import { LaufPanel } from "../../components/LaufPanel";
import { OrdnerDrop } from "../../components/OrdnerDrop";
import { Zeitleiste } from "../../components/Zeitleiste";
import { machbarkeit, schritte, zeitleisteAusPlanung, type Schritt } from "../../workflow";

const neueId = (p: string) => `${p}-${Date.now().toString(36)}`;

function startwerte(m: ModulZustand): Planung {
  if (m.planung) return m.planung;
  const p = STANDARD_PLANUNG(isoHeute());
  const v = m.modul?.analyse?.vorschlaege;
  return {
    ...p,
    termine: v?.termine?.length ? v.termine : (m.modul?.termine ?? []),
    ...(v?.hilfsmittel ? { hilfsmittel: v.hilfsmittel } : {}),
    ...(v?.hilfsmittel_detail ? { hilfsmittel_detail: v.hilfsmittel_detail } : {}),
  };
}

export function PlanungTab({ m, farbe }: { m: ModulZustand; farbe: string }) {
  const { laeufe, speicherePlanung, starteLauf } = useStore();
  const [entwurf, setEntwurf] = useState<Planung>(() => startwerte(m));
  const [speichert, setSpeichert] = useState<"" | "laeuft" | "ok" | "fehler">("");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const geaendert = useRef(false);

  // Bei Modulwechsel oder wenn erstmals eine planung.json auftaucht neu initialisieren
  useEffect(() => {
    if (!geaendert.current) setEntwurf(startwerte(m));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.id, m.modul?.analyse?.stand]);

  const aendern = (f: (p: Planung) => Planung) => {
    geaendert.current = true;
    setEntwurf((p) => {
      const n = f(p);
      clearTimeout(timer.current);
      setSpeichert("laeuft");
      timer.current = setTimeout(async () => {
        const ok = await speicherePlanung(m.id, n);
        geaendert.current = !ok;
        setSpeichert(ok ? "ok" : "fehler");
      }, 700);
      return n;
    });
  };
  const sofortSpeichern = async () => {
    clearTimeout(timer.current);
    geaendert.current = !(await speicherePlanung(m.id, entwurf));
  };

  const lauf = laeufe.filter((l) => l.modul === m.id).at(-1);
  const laufend = lauf?.status === "laeuft" || lauf?.status === "pausiert" ? lauf.auftrag : undefined;
  const schr = schritte({ ...m, planung: m.planung }, laufend);
  const zl = zeitleisteAusPlanung(entwurf);
  const mb = machbarkeit(m, entwurf);

  const [anweisung, setAnweisung] = useAnweisungsEntwurf(m.id);
  const starte = async (auftrag: Auftrag) => {
    if (auftrag !== "vorbereiten") await sofortSpeichern();
    if (await starteLauf(m.id, auftrag, anweisung)) setAnweisung("");
  };

  return (
    <div className="flex flex-col gap-6">
      <Ablauf m={m} schritte={schr} laufend={!!laufend} onStart={starte} anweisung={anweisung} setAnweisung={setAnweisung} />
      {lauf ? <LaufPanel lauf={lauf} /> : null}

      {m.modul?.analyse ? <AnalyseErgebnis m={m} /> : null}

      <div className="flex items-baseline justify-between pt-2">
        <div>
          <h2 className="text-base font-semibold">Rahmen für den Lernplan</h2>
          <p className="mt-0.5 text-[0.86rem] text-text-2">Du legst fest, wann du lernst. Claude plant, was in jeder Einheit passiert, und begründet das im Plan.</p>
        </div>
        <span className="flex items-center gap-1.5 text-[0.78rem] text-text-3">
          {speichert === "laeuft" ? <Loader2 size={13} className="animate-spin" /> : speichert === "ok" ? <Check size={13} /> : null}
          {speichert === "laeuft" ? "Speichert" : speichert === "ok" ? "Gespeichert" : speichert === "fehler" ? "Nicht gespeichert" : m.planung ? "" : "Noch nicht gespeichert"}
        </span>
      </div>

      {zl ? (
        <div className="rounded-xl border border-line bg-panel px-5 pb-3 pt-4">
          <Zeitleiste daten={zl} farbe={farbe} />
        </div>
      ) : null}

      <TermineKarte m={m} p={entwurf} aendern={aendern} />
      <PensumKarte p={entwurf} aendern={aendern} mb={mb} />
      <ZeitraeumeKarte p={entwurf} aendern={aendern} />
      <RahmenKarte p={entwurf} aendern={aendern} />
    </div>
  );
}

/* ---------------- Ablauf ---------------- */

/** Was „Aktualisieren“ einarbeiten wird – dieselbe Berechnung, die Claude als aenderungen.json bekommt */
function AenderungsListe({ d, version }: { d: NonNullable<ReturnType<typeof aenderungenBerechnen>>; version?: number }) {
  const [alle, setAlle] = useState(false);
  const zeilen = alle ? d.zusammenfassung : d.zusammenfassung.slice(0, 5);
  return (
    <div className="w-full pl-10 text-[0.8rem]">
      <div className="text-text-3">Seit {version ? `Version ${version}` : "dem Plan"} geändert – nur das arbeitet „Aktualisieren“ ein:</div>
      <ul className="mt-1 space-y-0.5 text-text-2">
        {zeilen.map((z, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-[0.55em] h-1 w-1 shrink-0 rounded-full bg-text-3" />
            <span>{z}</span>
          </li>
        ))}
      </ul>
      {d.zusammenfassung.length > 5 ? (
        <button onClick={() => setAlle((x) => !x)} className="mt-1 text-text-3 hover:text-text">
          {alle ? "Weniger" : `Alle ${d.zusammenfassung.length} anzeigen`}
        </button>
      ) : null}
      {!d.basis_bekannt ? <div className="mt-1 text-text-3">Erster Abgleich: Der Stand vom letzten Plan ist nicht gespeichert, Claude gleicht Material und Rahmen deshalb selbst mit dem Plan ab.</div> : null}
    </div>
  );
}

function SchrittIcon({ s }: { s: Schritt }) {
  if (s.status === "fertig") return <span className="grid h-6 w-6 place-items-center rounded-full bg-ok-soft text-ok"><Check size={13} strokeWidth={3} /></span>;
  if (s.status === "laeuft") return <span className="grid h-6 w-6 place-items-center rounded-full bg-accent-soft text-accent"><Loader2 size={13} className="animate-spin" /></span>;
  if (s.status === "veraltet") return <span className="grid h-6 w-6 place-items-center rounded-full bg-warn-soft text-warn"><AlertCircle size={13} /></span>;
  return <span className="grid h-6 w-6 place-items-center rounded-full border border-line-2 text-text-3"><CircleDashed size={12} /></span>;
}

/** Entwurf der Zusatzanweisung je Kurs – im Browser gemerkt, bis der nächste Lauf startet */
const ANWEISUNG_MAX = 4000;
function useAnweisungsEntwurf(modul: string): [string, (t: string) => void] {
  const key = `lerndashboard.anweisung.${modul}`;
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    try {
      setText(localStorage.getItem(key) ?? "");
    } catch {
      setText("");
    }
  }, [key]);
  const setzen = (t: string) => {
    setText(t);
    try {
      if (t) localStorage.setItem(key, t);
      else localStorage.removeItem(key);
    } catch {
      /* egal */
    }
  };
  return [text, setzen];
}

function Zusatzanweisung({ text, setText, laufend }: { text: string; setText: (t: string) => void; laufend: boolean }) {
  const [offen, setOffen] = useState(!!text);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (text) setOffen(true);
    else if (document.activeElement !== ref.current) setOffen(false); // nach dem Start geleert → einklappen
  }, [text]);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight, 320)}px`;
  }, [text, offen]);
  if (!offen)
    return (
      <div className="border-t border-line px-5 py-2.5">
        <button onClick={() => (setOffen(true), setTimeout(() => ref.current?.focus(), 0))} className="inline-flex items-center gap-1.5 text-[0.82rem] text-text-2 hover:text-text">
          <MessageSquareText size={14} /> Zusatzanweisung für den nächsten Lauf
        </button>
      </div>
    );
  return (
    <div className="border-t border-line px-5 py-3.5">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor="zusatzanweisung" className="inline-flex items-center gap-1.5 text-[0.84rem] font-medium">
          <MessageSquareText size={14} className="text-accent" /> Zusatzanweisung für den nächsten Lauf
        </label>
        <button
          onClick={() => (setText(""), setOffen(false))}
          className="rounded-md p-1 text-text-3 hover:bg-hover hover:text-text"
          title="Verwerfen und einklappen"
          aria-label="Zusatzanweisung verwerfen"
        >
          <X size={14} />
        </button>
      </div>
      <textarea
        id="zusatzanweisung"
        ref={ref}
        value={text}
        disabled={laufend}
        maxLength={ANWEISUNG_MAX}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        placeholder="z. B. „Nimm nur die drei neuen Übungsblätter, analysiere sie und tausche sie im Plan gegen ältere Blätter aus. Sonst nichts ändern.“"
        className={`${eingabeKlasse} min-h-[3.5rem] w-full resize-none py-2 leading-relaxed`}
      />
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-[0.76rem] text-text-3">
        <span>Geht an den nächsten Claude-Lauf dieses Kurses (Analyse, Aktualisieren oder Neu planen) und hat dort Vorrang bei Umfang und Schwerpunkt. Danach wird das Feld geleert.</span>
        {text.length > ANWEISUNG_MAX * 0.8 ? <span className="tabular">{text.length} / {ANWEISUNG_MAX}</span> : null}
      </div>
    </div>
  );
}

function Ablauf({
  m,
  schritte: s,
  laufend,
  onStart,
  anweisung,
  setAnweisung,
}: {
  m: ModulZustand;
  schritte: Schritt[];
  laufend: boolean;
  onStart: (a: Auftrag) => void;
  anweisung: string;
  setAnweisung: (t: string) => void;
}) {
  const { zustand } = useStore();
  const claude = zustand!.claude;
  const projektUrl = zustand!.einstellungen.claude.projekt_url;
  const hatThemen = !!m.modul?.themen?.length;

  const [neuBestaetigen, setNeuBestaetigen] = useState(false);
  useEffect(() => {
    if (!neuBestaetigen) return;
    const t = setTimeout(() => setNeuBestaetigen(false), 5000);
    return () => clearTimeout(t);
  }, [neuBestaetigen]);
  const plan = aktiverPlan(m);
  const delta = plan ? aenderungenBerechnen(m, isoHeute()) : null;

  const claudeAktion = (auftrag: Auftrag, schritt: Schritt, label: string, bereit: boolean, variante?: "leise") => {
    if (!claude.verfuegbar)
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <Kopieren klein text={befehl(auftrag, m.id, anweisung)} label="Befehl kopieren" />
          {projektUrl ? (
            <Knopf klein variante="leise" onClick={() => api("/api/url-oeffnen", { url: projektUrl }).catch(() => window.open(projektUrl, "_blank"))}>
              <ExternalLink size={13} /> Claude-Projekt
            </Knopf>
          ) : null}
        </div>
      );
    const primaer = schritt.status === "offen" || schritt.status === "veraltet";
    return (
      <Knopf klein variante={variante ?? (primaer && bereit ? "primaer" : "normal")} disabled={!bereit || laufend} onClick={() => onStart(auftrag)}>
        {variante ? null : <Sparkles size={13} />} {label}
      </Knopf>
    );
  };

  const fehler = m.probleme.filter((p) => p.schwere === "fehler");
  const einstellungen = <a href={hrefFuer({ name: "einstellungen" })} className="underline underline-offset-2">Einstellungen</a>;
  const hinweis = !claude.verfuegbar ? (
    <>Claude Code wurde nicht gefunden. Installieren (siehe README), dann unter {einstellungen} „Erneut prüfen“ – oder den Befehl kopieren und im Claude-Projekt senden.</>
  ) : claude.angemeldet === false ? (
    <>Claude Code ist nicht angemeldet. Im Terminal einmal <code>claude</code> starten und anmelden, dann unter {einstellungen} „Erneut prüfen“.</>
  ) : !plan && fehler.length ? (
    <>
      Claudes Dateien enthalten {fehler.length} Fehler – „Erneut analysieren“ lässt Claude sie korrigieren.
      <span className="mt-1 block text-text-3">{fehler.slice(0, 3).map((p) => `${p.datei} ${p.pfad ?? ""}: ${p.meldung}`).join(" | ")}</span>
    </>
  ) : null;

  return (
    <section className="rounded-xl border border-line bg-panel">
      {hinweis ? (
        <div className="flex items-start gap-2 border-b border-line px-5 py-3 text-[0.84rem] text-text-2">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-bad" />
          <div>{hinweis}</div>
        </div>
      ) : null}
      <ol className="divide-y divide-line">
        {s.map((x, i) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
            <SchrittIcon s={x} />
            <div className="min-w-0 flex-1">
              <div className="text-[0.92rem]">
                <span className="mr-1.5 text-text-3">{i + 1}.</span>
                {x.titel}
                <span className="ml-2 text-[0.75rem] text-text-3">{x.wer}</span>
              </div>
              <div className="text-[0.8rem] text-text-3">{x.text}</div>
            </div>
            {x.id === "material" && !m.materialDateien ? null : null}
            {x.id === "analyse" ? claudeAktion("vorbereiten", x, !m.modul?.analyse ? "Analyse starten" : x.status === "veraltet" ? "Neues Material einlesen" : "Erneut analysieren", m.materialDateien > 0) : null}
            {x.id === "rahmen" && hatThemen ? (
              <a href={hrefFuer({ name: "modul", id: m.id, tab: "themen" })}>
                <Knopf klein variante={x.status === "fertig" ? "leise" : "normal"}>Themen einschätzen</Knopf>
              </a>
            ) : null}
            {x.id === "plan" && !plan ? claudeAktion("planen", x, "Lernplan erstellen", hatThemen) : null}
            {x.id === "plan" && plan ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {!claude.verfuegbar ? (
                  claudeAktion("aktualisieren", x, "", hatThemen)
                ) : neuBestaetigen ? (
                  <Knopf klein variante="leise" disabled={laufend} onClick={() => (setNeuBestaetigen(false), onStart("planen"))} title="Plant alle Einheiten ab heute neu. Der bisherige Plan, dein Fortschritt und die Änderungsliste dienen als Grundlage.">
                    Wirklich komplett neu planen?
                  </Knopf>
                ) : (
                  <Knopf klein variante="leise" disabled={laufend} onClick={() => setNeuBestaetigen(true)} title="Alle Einheiten ab heute neu verteilen statt nur Änderungen einarbeiten – der bisherige Plan dient als Grundlage">
                    Komplett neu planen
                  </Knopf>
                )}
                {claude.verfuegbar ? claudeAktion("aktualisieren", x, "Lernplan aktualisieren", hatThemen) : null}
              </div>
            ) : null}
            {x.id === "plan" && plan && delta?.anlass && !laufend ? <AenderungsListe d={delta} version={plan.version} /> : null}
          </li>
        ))}
      </ol>
      {m.materialDateien ? <Zusatzanweisung text={anweisung} setText={setAnweisung} laufend={laufend} /> : null}
      {!m.materialDateien ? (
        <div className="border-t border-line px-5 py-4">
          <OrdnerDrop modul={m.id} kompakt />
        </div>
      ) : null}
      {!claude.verfuegbar ? (
        <p className="border-t border-line px-5 py-3 text-[0.8rem] text-text-3">
          Claude Code wurde auf diesem Mac nicht gefunden. Kopiere den Befehl und sende ihn im Claude-Projekt, das mit dem Ordner Lerndashboard verbunden ist.{" "}
          <a href="#/einstellungen" className="text-accent hover:underline">
            Einstellungen
          </a>
        </p>
      ) : null}
    </section>
  );
}

function AnalyseErgebnis({ m }: { m: ModulZustand }) {
  const a = m.modul!.analyse!;
  return (
    <Karte titel="Ergebnis der Analyse" beschreibung={`Stand ${datumMitWt(a.stand)}${a.evidenz ? `. ${a.evidenz}` : ""}`}>
      {a.zusammenfassung ? (
        <div className="text-[0.9rem]">
          <Markdown text={a.zusammenfassung} modul={m.id} basisPfad="Lernprogramm/00_Status/analyse.md" />
        </div>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[0.82rem] text-text-2">
        {m.modul?.themen?.length ? <span>{m.modul.themen.length} Themen</span> : null}
        {a.aufwand_stunden ? <span className="tabular">Aufwand bis Klausurreife ca. {a.aufwand_stunden} h (ohne Vorwissen)</span> : null}
        {a.material?.kategorien?.map((k) => (
          <span key={k.name} className="tabular">
            {k.anzahl} {k.name}
          </span>
        ))}
      </div>
      {a.hinweise?.length ? (
        <div className="mt-4">
          <div className="mb-1 text-[0.8rem] font-medium text-text-2">Hinweise und offene Fragen</div>
          <ul className="list-disc space-y-0.5 pl-5 text-[0.86rem] text-text-2 marker:text-text-3">
            {a.hinweise.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
          <p className="mt-2 text-[0.78rem] text-text-3">Antworten oder Korrekturen kannst du unten unter „Hinweise für Claude“ eintragen.</p>
        </div>
      ) : null}
    </Karte>
  );
}

/* ---------------- Formular ---------------- */

type Aendern = (f: (p: Planung) => Planung) => void;

function Zeile({ children, onEntfernen }: { children: React.ReactNode; onEntfernen?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-1.5">
      {children}
      {onEntfernen ? (
        <button onClick={onEntfernen} className="ml-auto rounded-md p-1.5 text-text-3 hover:bg-hover hover:text-bad" aria-label="Entfernen" title="Entfernen">
          <Trash2 size={14} />
        </button>
      ) : null}
    </div>
  );
}

function TermineKarte({ m, p, aendern }: { m: ModulZustand; p: Planung; aendern: Aendern }) {
  const vorschlaege = (m.modul?.analyse?.vorschlaege?.termine ?? []).filter((v) => !p.termine.some((t) => t.datum === v.datum && t.typ === v.typ));
  const setT = (id: string, teil: Partial<Termin>) => aendern((x) => ({ ...x, termine: x.termine.map((t) => (t.id === id ? { ...t, ...teil } : t)) }));
  const neu = (typ: TerminTyp) =>
    aendern((x) => ({ ...x, termine: [...x.termine, { id: neueId(typ), typ, titel: TERMIN_LABEL[typ], datum: "" as string }] }));
  return (
    <Karte titel="Prüfungen und Termine" beschreibung="Klausur, Bonustests, Testate, Abgaben. Claude plant Vorbereitung für jeden Termin ein.">
      {p.termine.map((t) => (
        <Zeile key={t.id} onEntfernen={() => aendern((x) => ({ ...x, termine: x.termine.filter((y) => y.id !== t.id) }))}>
          <select value={t.typ} onChange={(e) => setT(t.id, { typ: e.target.value as TerminTyp })} className={`${eingabeKlasse} w-36`}>
            {(Object.keys(TERMIN_LABEL) as TerminTyp[]).map((k) => (
              <option key={k} value={k}>
                {TERMIN_LABEL[k]}
              </option>
            ))}
          </select>
          <input value={t.titel} onChange={(e) => setT(t.id, { titel: e.target.value })} className={`${eingabeKlasse} min-w-40 flex-1`} placeholder="Bezeichnung" />
          <input type="date" value={t.datum} onChange={(e) => setT(t.id, { datum: e.target.value })} className={`${eingabeKlasse} w-40`} aria-label="Datum" />
          <input type="time" value={t.uhrzeit ?? ""} onChange={(e) => setT(t.id, { uhrzeit: e.target.value || undefined })} className={`${eingabeKlasse} w-28`} aria-label="Uhrzeit" />
        </Zeile>
      ))}
      {vorschlaege.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.82rem] text-text-2">
          <span>Von Claude im Material gefunden:</span>
          {vorschlaege.map((v) => (
            <Knopf key={v.id} klein variante="normal" onClick={() => aendern((x) => ({ ...x, termine: [...x.termine, v] }))}>
              <Plus size={13} /> {v.titel}, {datumMitWt(v.datum)}
            </Knopf>
          ))}
        </div>
      ) : null}
      <div className="mt-2 flex gap-1.5">
        <Knopf klein variante="leise" onClick={() => neu("klausur")}>
          <Plus size={13} /> Klausur
        </Knopf>
        <Knopf klein variante="leise" onClick={() => neu("bonustest")}>
          <Plus size={13} /> Bonustest oder Testat
        </Knopf>
        <Knopf klein variante="leise" onClick={() => neu("abgabe")}>
          <Plus size={13} /> Abgabe
        </Knopf>
      </div>
    </Karte>
  );
}

const DAUERN = [45, 60, 90, 120, 150, 180, 240];
const TAGE: { wert: Wochentag; label: string }[] = [
  { wert: "mo", label: "Mo" },
  { wert: "di", label: "Di" },
  { wert: "mi", label: "Mi" },
  { wert: "do", label: "Do" },
  { wert: "fr", label: "Fr" },
  { wert: "sa", label: "Sa" },
  { wert: "so", label: "So" },
];

function PensumKarte({ p, aendern, mb }: { p: Planung; aendern: Aendern; mb: ReturnType<typeof machbarkeit> }) {
  const pen = p.pensum;
  const setP = (teil: Partial<Planung["pensum"]>) => aendern((x) => ({ ...x, pensum: { ...x.pensum, ...teil } }));
  const reicht = mb.bedarf <= mb.verfuegbarMax;
  return (
    <Karte titel="Wann du lernst" beschreibung="Du legst Tage und Dauer fest, Claude füllt sie mit dem passenden Stoff.">
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        <Feld label="Lernstart">
          <input type="date" value={p.lernstart ?? ""} onChange={(e) => aendern((x) => ({ ...x, lernstart: e.target.value }))} className={`${eingabeKlasse} w-44`} />
        </Feld>
        <Feld label="Lernende" hinweis="Leer lassen: Tag vor der Klausur">
          <input type="date" value={p.lernende ?? ""} onChange={(e) => aendern((x) => ({ ...x, lernende: e.target.value || undefined }))} className={`${eingabeKlasse} w-44`} />
        </Feld>
        <Feld label="Lerntage" hinweis="An diesen Tagen plant Claude – sonst nirgends">
          <div className="flex flex-wrap gap-1">
            {TAGE.map((t) => {
              const an = pen.lerntage?.includes(t.wert);
              return (
                <button
                  key={t.wert}
                  type="button"
                  aria-pressed={!!an}
                  onClick={() => {
                    const neu = an ? (pen.lerntage ?? []).filter((x) => x !== t.wert) : [...(pen.lerntage ?? []), t.wert];
                    setP({ lerntage: neu, max_termine_pro_woche: Math.max(1, neu.length) });
                  }}
                  className={`h-8 w-9 rounded-lg border text-[0.8rem] ${an ? "border-accent bg-accent-soft text-accent" : "border-line-2 text-text-2 hover:text-text"}`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </Feld>
        <Feld label="Dauer pro Termin" hinweis="Claude wählt innerhalb der Spanne">
          <div className="flex items-center gap-2 text-sm text-text-2">
            <select value={pen.min_dauer_min} onChange={(e) => setP({ min_dauer_min: Number(e.target.value), max_dauer_min: Math.max(pen.max_dauer_min, Number(e.target.value)) })} className={`${eingabeKlasse} w-28`}>
              {DAUERN.map((d) => (
                <option key={d} value={d}>
                  {dauer(d)}
                </option>
              ))}
            </select>
            bis
            <select value={pen.max_dauer_min} onChange={(e) => setP({ max_dauer_min: Number(e.target.value), min_dauer_min: Math.min(pen.min_dauer_min, Number(e.target.value)) })} className={`${eingabeKlasse} w-28`}>
              {DAUERN.map((d) => (
                <option key={d} value={d}>
                  {dauer(d)}
                </option>
              ))}
            </select>
          </div>
        </Feld>
        {(pen.lerntage?.length ?? 0) > 1 ? (
          <Feld label="Davon höchstens pro Woche" hinweis="Weniger als Lerntage: Claude wählt je Woche die passenden">
            <Segmente
              label="Termine pro Woche"
              wert={Math.min(pen.max_termine_pro_woche, pen.lerntage!.length)}
              onChange={(v) => setP({ max_termine_pro_woche: v })}
              optionen={Array.from({ length: pen.lerntage!.length }, (_, i) => ({ wert: i + 1, label: `${i + 1}` }))}
            />
          </Feld>
        ) : null}
        <Feld label="Tageszeit">
          <Segmente
            label="Tageszeit"
            wert={pen.tageszeit ?? "egal"}
            onChange={(v) => setP({ tageszeit: v })}
            optionen={[
              { wert: "egal", label: "Egal" },
              { wert: "morgens", label: "Morgens" },
              { wert: "nachmittags", label: "Nachmittags" },
              { wert: "abends", label: "Abends" },
            ]}
          />
        </Feld>
      </div>
      <div className="mt-6 rounded-lg bg-panel-2 px-4 py-3">
        {mb.bedarf > 0 ? (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[0.86rem]">
              <span className={reicht ? "text-text" : "text-warn"}>
                {reicht ? "Der Rahmen reicht voraussichtlich." : "Der Rahmen wird knapp."} Bedarf ca. {Math.round(mb.bedarf)} h, möglich bis {Math.round(mb.verfuegbarMax)} h.
              </span>
              <span className="text-[0.76rem] text-text-3">grobe Schätzung aus Themenaufwand und Einschätzung</span>
            </div>
            <div className="relative mt-2.5 h-2 overflow-hidden rounded-full bg-line">
              <div className="absolute inset-y-0 left-0 rounded-full bg-accent/35" style={{ width: "100%" }} />
              <div className={`absolute inset-y-0 left-0 rounded-full ${reicht ? "bg-accent" : "bg-warn"}`} style={{ width: `${Math.min(100, (mb.bedarf / Math.max(mb.verfuegbarMax, 1)) * 100)}%` }} />
            </div>
            {!reicht ? <p className="mt-2 text-[0.8rem] text-text-2">Mehr Termine pro Woche, längere Termine oder eine Intensivphase vor der Klausur schaffen Luft. Claude weist im Plan darauf hin, was gekürzt wird.</p> : null}
          </>
        ) : (
          <span className="text-[0.84rem] text-text-3">Nach der Analyse siehst du hier, ob dein Rahmen voraussichtlich reicht.</span>
        )}
      </div>
    </Karte>
  );
}

function ZeitraeumeKarte({ p, aendern }: { p: Planung; aendern: Aendern }) {
  const setS = (id: string, teil: Partial<Zeitraum>) => aendern((x) => ({ ...x, sperrzeiten: x.sperrzeiten.map((z) => (z.id === id ? { ...z, ...teil } : z)) }));
  const setI = (id: string, teil: Partial<Intensivphase>) => aendern((x) => ({ ...x, intensivphasen: x.intensivphasen.map((z) => (z.id === id ? { ...z, ...teil } : z)) }));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Karte titel="Keine Lernzeit" beschreibung="Andere Klausuren, Urlaub, Praktikum. Hier plant Claude nichts für dieses Modul.">
        {p.sperrzeiten.map((z) => (
          <Zeile key={z.id} onEntfernen={() => aendern((x) => ({ ...x, sperrzeiten: x.sperrzeiten.filter((y) => y.id !== z.id) }))}>
            <input type="date" value={z.von} onChange={(e) => setS(z.id, { von: e.target.value })} className={`${eingabeKlasse} w-36`} aria-label="Von" />
            <input type="date" value={z.bis} onChange={(e) => setS(z.id, { bis: e.target.value })} className={`${eingabeKlasse} w-36`} aria-label="Bis" />
            <input value={z.grund ?? ""} onChange={(e) => setS(z.id, { grund: e.target.value })} placeholder="Grund" className={`${eingabeKlasse} min-w-24 flex-1`} />
          </Zeile>
        ))}
        <Knopf klein variante="leise" className="mt-2" onClick={() => aendern((x) => ({ ...x, sperrzeiten: [...x.sperrzeiten, { id: neueId("sperre"), von: "", bis: "" }] }))}>
          <Plus size={13} /> Zeitraum
        </Knopf>
      </Karte>
      <Karte titel="Intensivphasen" beschreibung="Kurzzeit-Lernphasen, z. B. die zwei Wochen vor der Klausur. Hier gilt das Wochenlimit nicht.">
        {p.intensivphasen.map((z) => (
          <div key={z.id} className="border-b border-line py-2 last:border-0">
            <Zeile onEntfernen={() => aendern((x) => ({ ...x, intensivphasen: x.intensivphasen.filter((y) => y.id !== z.id) }))}>
              <input type="date" value={z.von} onChange={(e) => setI(z.id, { von: e.target.value })} className={`${eingabeKlasse} w-36`} aria-label="Von" />
              <input type="date" value={z.bis} onChange={(e) => setI(z.id, { bis: e.target.value })} className={`${eingabeKlasse} w-36`} aria-label="Bis" />
            </Zeile>
            <div className="flex flex-wrap items-center gap-2 text-[0.82rem] text-text-2">
              <input type="number" min={1} max={12} step={0.5} value={z.stunden_pro_tag ?? ""} onChange={(e) => setI(z.id, { stunden_pro_tag: e.target.value ? Number(e.target.value) : undefined })} className={`${eingabeKlasse} w-16`} aria-label="Stunden pro Tag" />
              h an
              <input type="number" min={1} max={7} value={z.tage_pro_woche ?? ""} onChange={(e) => setI(z.id, { tage_pro_woche: e.target.value ? Number(e.target.value) : undefined })} className={`${eingabeKlasse} w-14`} aria-label="Tage pro Woche" />
              Tagen pro Woche
              <input value={z.grund ?? ""} onChange={(e) => setI(z.id, { grund: e.target.value })} placeholder="Ziel, z. B. Klausur" className={`${eingabeKlasse} min-w-24 flex-1`} />
            </div>
          </div>
        ))}
        <Knopf
          klein
          variante="leise"
          className="mt-2"
          onClick={() => aendern((x) => ({ ...x, intensivphasen: [...x.intensivphasen, { id: neueId("intensiv"), von: "", bis: "", stunden_pro_tag: 5, tage_pro_woche: 5 }] }))}
        >
          <Plus size={13} /> Intensivphase
        </Knopf>
      </Karte>
    </div>
  );
}

const HILFSMITTEL: { wert: HilfsmittelProfil; label: string }[] = [
  { wert: "closed_book", label: "Keine Hilfsmittel" },
  { wert: "gestellte_fs", label: "Gestellte Formelsammlung" },
  { wert: "eigene_fs", label: "Eigene Formelsammlung" },
  { wert: "open_book", label: "Open Book" },
  { wert: "muendlich", label: "Mündliche Prüfung" },
];

function RahmenKarte({ p, aendern }: { p: Planung; aendern: Aendern }) {
  const hinweisWert = useMemo(() => p.hinweise ?? "", [p.hinweise]);
  return (
    <Karte titel="Prüfung und Lernstil">
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        <Feld label="Hilfsmittel in der Prüfung">
          <div className="flex flex-col gap-2">
            <select value={p.hilfsmittel ?? ""} onChange={(e) => aendern((x) => ({ ...x, hilfsmittel: (e.target.value || undefined) as HilfsmittelProfil | undefined }))} className={`${eingabeKlasse} w-64`}>
              <option value="">Claude ermittelt aus dem Material</option>
              {HILFSMITTEL.map((h) => (
                <option key={h.wert} value={h.wert}>
                  {h.label}
                </option>
              ))}
            </select>
            {p.hilfsmittel === "eigene_fs" || p.hilfsmittel === "open_book" ? (
              <input value={p.hilfsmittel_detail ?? ""} onChange={(e) => aendern((x) => ({ ...x, hilfsmittel_detail: e.target.value }))} placeholder="z. B. 1 Blatt A4, beidseitig, handschriftlich" className={`${eingabeKlasse} w-full`} />
            ) : null}
          </div>
        </Feld>
        <Feld label="Vorlesung">
          <Segmente
            label="Vorlesung"
            wert={p.vorlesung}
            onChange={(v) => aendern((x) => ({ ...x, vorlesung: v }))}
            optionen={[
              { wert: "ignorieren", label: "Eigene Reihenfolge" },
              { wert: "vorarbeiten", label: "Vorarbeiten" },
              { wert: "nachziehen", label: "Nachziehen" },
            ]}
          />
        </Feld>
        <Feld label="Aufgaben">
          <Segmente
            label="Aufgabenstil"
            wert={p.aufgabenstil}
            onChange={(v) => aendern((x) => ({ ...x, aufgabenstil: v }))}
            optionen={[
              { wert: "viele_leichte", label: "Viele leichte zuerst" },
              { wert: "ausgewogen", label: "Ausgewogen" },
              { wert: "wenige_schwere", label: "Wenige schwere" },
            ]}
          />
        </Feld>
        <Feld label="Probeklausuren">
          <Segmente
            label="Probeklausuren"
            wert={p.probeklausur}
            onChange={(v) => aendern((x) => ({ ...x, probeklausur: v }))}
            optionen={[
              { wert: "frueh", label: "Auch früh als Standortbestimmung" },
              { wert: "spaet", label: "Erst am Ende" },
            ]}
          />
        </Feld>
      </div>
      <Feld label="Hinweise für Claude" className="mt-5">
        <textarea
          value={hinweisWert}
          onChange={(e) => aendern((x) => ({ ...x, hinweise: e.target.value }))}
          rows={3}
          placeholder="z. B. Dozent hat Kapitel 7 gestrichen. Laplace-Rücktransformation fällt mir schwer."
          className="w-full resize-y rounded-lg border border-line-2 bg-panel-2 px-3 py-2 text-sm placeholder:text-text-3"
        />
      </Feld>
    </Karte>
  );
}

function Feld({ label, hinweis, children, className = "" }: { label: string; hinweis?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="mb-1.5 text-[0.8rem] text-text-2">
        {label}
        {hinweis ? <span className="ml-2 text-text-3">{hinweis}</span> : null}
      </div>
      {children}
    </div>
  );
}
