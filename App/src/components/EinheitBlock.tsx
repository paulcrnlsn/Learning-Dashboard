import { useState } from "react";
import { ArrowRight, BookOpen, CalendarClock, Check, ChevronDown, FileCheck2, FileText, Flame, MoreHorizontal, RefreshCw, RotateCcw, SkipForward } from "lucide-react";
import type { Aufgabe, AufgabenFortschritt, AufgabenStatus } from "../../shared/types";
import { addTage, aufgabeMitKey, einheitKey, isoHeute, type EinheitInfo } from "../../shared/logik";
import { useStore } from "../store";
import { ART_LABEL, datumMitWt, dauer, relativTag, STATUS_LABEL } from "../format";
import { EingabeDialog, Menu, MenuPunkt, MenuTrenner, textFarbe } from "./ui";
import { Markdown } from "./Markdown";

const WAHL: { status: AufgabenStatus; icon: typeof Check; aktiv: string; label: string }[] = [
  { status: "erledigt", icon: Check, aktiv: "bg-ok text-on-accent border-ok", label: "Verstanden" },
  { status: "schwer", icon: Flame, aktiv: "bg-warn text-on-accent border-warn", label: "Verstanden, aber sehr schwer – kommt zur Wiederholung" },
  { status: "uebersprungen", icon: SkipForward, aktiv: "bg-text-3 text-on-accent border-text-3", label: "Übersprungen – halte ich nicht für prüfungsrelevant" },
];

/** Drei Antworten je Aufgabe; ein Klick auf die aktive setzt zurück. */
export function StatusWahl({ fp, onWahl }: { fp?: AufgabenFortschritt; onWahl: (s: AufgabenStatus | null) => void }) {
  return (
    <div className="flex shrink-0 gap-0.5" role="group" aria-label="Status">
      {WAHL.map((w) => {
        const aktiv = fp?.status === w.status;
        const Icon = w.icon;
        return (
          <button
            key={w.status}
            onClick={(e) => {
              e.stopPropagation();
              onWahl(aktiv ? null : w.status);
            }}
            aria-pressed={aktiv}
            aria-label={w.label}
            title={aktiv ? `${w.label} – Klick setzt zurück` : w.label}
            className={`grid h-[22px] w-[22px] place-items-center rounded-[6px] border transition-colors ${aktiv ? w.aktiv : fp ? "border-transparent text-text-3/50 hover:text-text-2" : "border-line-2 text-text-3 hover:border-text-3 hover:text-text"}`}
          >
            <Icon size={13} strokeWidth={aktiv ? 2.8 : 2.2} />
          </button>
        );
      })}
    </div>
  );
}

type Dialog = { art: "datum" };

export function EinheitBlock({ info, zeigeModul = true, zeigePlan = true }: { info: EinheitInfo; zeigeModul?: boolean; zeigePlan?: boolean }) {
  const { modul: modulVon, setzeStatus, verschiebe, zeige } = useStore();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [ablaufOffen, setAblaufOffen] = useState(false);
  const heute = isoHeute();
  const m = modulVon(info.modulId);
  if (!m) return null;
  const f = m.fortschritt;
  const e = info.einheit;
  const ekey = einheitKey(info.plan.id, e.id);
  const fertig = info.erledigt === info.gesamt;
  const ueberfaellig = !fertig && info.datum < heute;
  const zeilen = aufgabeMitKey(info);
  const nurEinheit = zeilen.length === 1 && !zeilen[0].aufgabe;

  const oeffne = (a: Aufgabe, index: 0 | 1) => {
    const eintraege = [
      ...(a.quelle ? [{ ...a.quelle, modul: m.id, label: "Aufgabe" }] : []),
      ...(a.loesung ? [{ ...a.loesung, modul: m.id, label: "Lösung" }] : []),
    ];
    zeige(eintraege, a.quelle ? index : 0);
  };

  return (
    <article className={`rounded-xl border bg-panel ${ueberfaellig ? "border-bad/35" : "border-line"}`}>
      <header className="flex items-start gap-3 px-4 py-3">
        <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ background: info.farbe }} />
        {nurEinheit ? (
          <div className="pt-0.5">
            <StatusWahl fp={f.aufgaben[zeilen[0].key]} onWahl={(st) => setzeStatus(m.id, zeilen[0].key, st)} />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className={`font-medium leading-snug ${fertig ? "text-text-3" : "text-text"}`}>{e.titel}</h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[0.8rem] text-text-3">
            {zeigeModul ? (
              <a href={`#/modul/${encodeURIComponent(m.id)}/plan`} className="hover:underline" style={{ color: textFarbe(info.farbe) }}>
                {info.modulTitel}
              </a>
            ) : null}
            {zeigePlan && m.plaene.length > 1 ? <span>{info.plan.titel}</span> : null}
            {e.ziel ? <span className="text-text-2">{e.ziel}</span> : null}
          </div>
          {e.aenderung && e.aenderung.version === info.plan.version && !fertig ? (
            <div className="mt-1 inline-flex max-w-full items-start gap-1.5 rounded-md bg-accent-soft px-2 py-0.5 text-[0.76rem] text-accent" title={`Beim Update auf Version ${e.aenderung.version} geändert`}>
              <RefreshCw size={12} className="mt-[3px] shrink-0" />
              <span>Neu in v{e.aenderung.version}: {e.aenderung.grund}</span>
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-3 pt-0.5">
          <div className="text-right">
            <div className="tabular text-[0.82rem] text-text-2">
              {e.uhrzeit ? <span className="text-text">{e.uhrzeit} </span> : null}
              {dauer(info.minutenGeplant)}
            </div>
            {info.verschoben ? (
              <div className="text-[0.75rem] text-warn">verschoben von {datumMitWt(e.datum)}</div>
            ) : ueberfaellig ? (
              <div className="text-[0.75rem] text-bad">fällig {relativTag(heute, info.datum)}</div>
            ) : info.gesamt > 1 ? (
              <div className={`tabular text-[0.75rem] ${fertig ? "text-ok" : "text-text-3"}`}>
                {info.erledigt} von {info.gesamt}
              </div>
            ) : null}
          </div>
          <Menu label="Einheit verschieben" knopf={<MoreHorizontal size={17} />}>
            {(zu) => (
              <>
                {info.datum !== heute ? (
                  <MenuPunkt onClick={() => (zu(), verschiebe(m.id, ekey, e.datum, heute))}>
                    <CalendarClock size={15} /> Auf heute holen
                  </MenuPunkt>
                ) : null}
                <MenuPunkt onClick={() => (zu(), verschiebe(m.id, ekey, e.datum, addTage(info.datum < heute ? heute : info.datum, 1)))}>
                  <ArrowRight size={15} /> Einen Tag später
                </MenuPunkt>
                <MenuPunkt onClick={() => (zu(), setDialog({ art: "datum" }))}>
                  <CalendarClock size={15} /> Datum wählen …
                </MenuPunkt>
                {info.verschoben ? (
                  <MenuPunkt onClick={() => (zu(), verschiebe(m.id, ekey, e.datum, null))}>
                    <RotateCcw size={15} /> Zurück auf {datumMitWt(e.datum)}
                  </MenuPunkt>
                ) : null}
                <MenuTrenner />
                <MenuPunkt
                  onClick={() => {
                    zu();
                    zeilen.filter((z) => !f.aufgaben[z.key]).forEach((z) => setzeStatus(m.id, z.key, "erledigt"));
                  }}
                >
                  <Check size={15} /> Alles als verstanden abhaken
                </MenuPunkt>
              </>
            )}
          </Menu>
        </div>
      </header>

      {e.ablauf ? (
        <div className="border-t border-line px-4 py-2">
          <button onClick={() => setAblaufOffen((o) => !o)} className="inline-flex items-center gap-1 text-[0.8rem] text-text-2 hover:text-text">
            <ChevronDown size={14} className={`transition-transform ${ablaufOffen ? "" : "-rotate-90"}`} /> Ablauf
          </button>
          {ablaufOffen ? (
            <div className="pb-1 pt-1 text-[0.9rem]">
              <Markdown text={e.ablauf} modul={m.id} basisPfad="Lernprogramm/03_Plan/x" />
            </div>
          ) : null}
        </div>
      ) : null}

      {!nurEinheit ? (
        <ul className="border-t border-line py-1">
          {zeilen.map(({ aufgabe: a, key }) => {
            if (!a) return null;
            const fp = f.aufgaben[key];
            return (
              <li key={key} className="flex items-start gap-3 py-1.5 pl-4 pr-3 hover:bg-panel-2">
                <div className="pt-[1px]">
                  <StatusWahl fp={fp} onWahl={(st) => setzeStatus(m.id, key, st)} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`text-[0.92rem] leading-snug ${fp ? "text-text-3" : "text-text"}`}>
                    {a.titel}
                    {a.prio === "P1" && !fp ? <span className="ml-2 rounded bg-accent-soft px-1 py-px align-[1px] text-[0.68rem] font-medium text-accent">P1</span> : null}
                  </div>
                  <div className="flex flex-wrap gap-x-2.5 text-[0.76rem] text-text-3">
                    {a.art ? <span>{ART_LABEL[a.art]}</span> : null}
                    {a.dauer_min ? <span className="tabular">{a.dauer_min} min</span> : null}
                    {fp?.minuten ? <span className="tabular">gebraucht {fp.minuten} min</span> : null}
                    {fp && fp.status !== "erledigt" ? <span className={fp.status === "schwer" ? "text-warn" : ""}>{STATUS_LABEL[fp.status]}</span> : null}
                  </div>
                  {a.hinweis && !fp ? <div className="mt-0.5 text-[0.8rem] text-text-2">{a.hinweis}</div> : null}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {a.quelle ? (
                    <button
                      onClick={() => oeffne(a, 0)}
                      title={`${a.quelle.pfad}${a.quelle.seite ? `, Seite ${a.quelle.seite}` : ""}`}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[0.78rem] text-text-2 hover:bg-hover hover:text-text"
                    >
                      {a.art === "theorie" || a.art === "lesen" ? <BookOpen size={14} /> : <FileText size={14} />}
                      <span className="hidden sm:inline">{a.art === "theorie" || a.art === "lesen" ? "Lesen" : "Aufgabe"}</span>
                    </button>
                  ) : null}
                  {a.loesung ? (
                    <button
                      onClick={() => oeffne(a, 1)}
                      title={`${a.loesung.pfad}${a.loesung.seite ? `, Seite ${a.loesung.seite}` : ""}`}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[0.78rem] text-text-2 hover:bg-hover hover:text-text"
                    >
                      <FileCheck2 size={14} />
                      <span className="hidden sm:inline">Lösung</span>
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {dialog?.art === "datum" ? (
        <EingabeDialog
          titel="Einheit verschieben"
          hinweis={`„${e.titel}“, geplant für ${datumMitWt(e.datum)}`}
          typ="date"
          start={info.datum}
          aktion="Verschieben"
          onAbbrechen={() => setDialog(null)}
          onSenden={(d) => {
            setDialog(null);
            verschiebe(m.id, ekey, e.datum, d);
          }}
        />
      ) : null}
    </article>
  );
}
