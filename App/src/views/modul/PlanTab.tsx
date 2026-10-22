import { useState } from "react";
import { ChevronDown, ChevronRight, FileText, Flag, Printer, TriangleAlert } from "lucide-react";
import type { ModulZustand, Plan } from "../../../shared/types";
import { addTage, isoHeute, kalenderwoche, tageZwischen, wochenStart, type EinheitInfo } from "../../../shared/logik";
import { hrefFuer, useStore } from "../../store";
import { datumKurz, datumMitWt, datumVoll, dauer, STUFE_LABEL } from "../../format";
import { EinheitBlock } from "../../components/EinheitBlock";
import { Markdown } from "../../components/Markdown";
import { Zeitleiste } from "../../components/Zeitleiste";
import { Knopf, Leer } from "../../components/ui";
import { aktiverPlan, planGrund, termineVon, zeitleisteAusPlan } from "../../workflow";

export function PlanTab({ m, infos, planId, farbe }: { m: ModulZustand; infos: EinheitInfo[]; planId?: string; farbe: string }) {
  const { zeige } = useStore();
  const heute = isoHeute();
  const plan = m.plaene.find((p) => p.id === planId) ?? aktiverPlan(m) ?? m.plaene[0];
  const [alteZeigen, setAlteZeigen] = useState(false);
  const [strategieOffen, setStrategieOffen] = useState(false);
  const fehler = m.probleme.filter((p) => p.schwere === "fehler");

  if (!plan)
    return (
      <Leer
        titel="Noch kein Lernplan"
        aktion={
          <a href={hrefFuer({ name: "modul", id: m.id, tab: "planung" })}>
            <Knopf variante="primaer">Zur Planung</Knopf>
          </a>
        }
      >
        Unter Planung analysiert Claude das Material, du setzt Einschätzung und Rahmen, dann entsteht hier der Plan.
      </Leer>
    );

  const grund = planGrund(m);
  const veraltet = !!grund;
  const liste = infos.filter((i) => i.plan.id === plan.id);
  const wochen = new Map<string, EinheitInfo[]>();
  for (const i of liste) {
    const ws = wochenStart(i.datum);
    wochen.set(ws, [...(wochen.get(ws) ?? []), i]);
  }
  const aktuelleWoche = wochenStart(heute);
  const alte = [...wochen.keys()].filter((w) => w < aktuelleWoche);
  const horizontEndet = plan.geplant_bis && plan.geplant_bis < plan.zeitraum.ende && tageZwischen(heute, plan.geplant_bis) <= 7;

  return (
    <div className="flex flex-col gap-8">
      {m.plaene.filter((p) => !p.archiviert).length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          {m.plaene.filter((p) => !p.archiviert || p.id === plan.id).map((p) => (
            <a
              key={p.id}
              href={hrefFuer({ name: "modul", id: m.id, tab: "plan", plan: p.id })}
              className={`rounded-lg px-3 py-1.5 text-sm ${p.id === plan.id ? "bg-hover text-text" : "text-text-2 hover:text-text"} ${p.archiviert ? "opacity-50" : ""}`}
            >
              {p.titel}
            </a>
          ))}
        </div>
      ) : null}

      {fehler.length ? (
        <div className="flex items-start gap-3 rounded-xl border border-bad/40 bg-bad-soft px-4 py-3 text-sm">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-bad" />
          <div>
            <div className="text-text">Die Plan-Dateien enthalten {fehler.length} Fehler. Starte „Lernplan aktualisieren“ unter Planung, Claude korrigiert sie.</div>
            <div className="mt-1 text-text-3">{fehler.slice(0, 3).map((p) => `${p.datei} ${p.pfad ?? ""}: ${p.meldung}`).join(" | ")}</div>
          </div>
        </div>
      ) : null}

      {veraltet || horizontEndet ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-sm">
          <span className="text-text-2">{veraltet ? `${grund}.` : `Der Plan ist nur bis ${datumMitWt(plan.geplant_bis!)} tagesgenau.`}</span>
          <a href={hrefFuer({ name: "modul", id: m.id, tab: "planung" })}>
            <Knopf klein>Plan aktualisieren</Knopf>
          </a>
        </div>
      ) : null}

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">{plan.titel}</h2>
          <span className="text-[0.8rem] text-text-3">
            {datumVoll(plan.zeitraum.start)} bis {datumVoll(plan.zeitraum.ende)}
            {plan.version ? `, Version ${plan.version}` : ""}
          </span>
        </div>
        <div className="mt-4 rounded-xl border border-line bg-panel px-5 pb-3 pt-4">
          <Zeitleiste daten={zeitleisteAusPlan(plan, termineVon(m))} farbe={farbe} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {plan.strategie ? (
            <Knopf klein variante="leise" onClick={() => setStrategieOffen((o) => !o)}>
              {strategieOffen ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Strategie und Begründung
            </Knopf>
          ) : null}
          <Knopf klein variante="leise" onClick={() => window.open(hrefFuer({ name: "druck", id: m.id }), "_blank")}>
            <Printer size={14} /> Als PDF drucken
          </Knopf>
          {(plan.dokumente ?? []).map((d, i) => (
            <Knopf key={i} klein variante="leise" onClick={() => zeige([{ ...d, modul: m.id }])}>
              <FileText size={14} /> {d.titel ?? d.pfad.split("/").pop()}
            </Knopf>
          ))}
        </div>
        {strategieOffen && plan.strategie ? (
          <div className="einblenden mt-3 rounded-xl border border-line bg-panel px-6 py-5">
            <Markdown text={plan.strategie} modul={m.id} basisPfad="Lernprogramm/03_Plan/strategie.md" />
          </div>
        ) : null}
      </section>

      {plan.meilensteine?.length ? <Meilensteine plan={plan} m={m} /> : null}

      <section className="flex flex-col gap-7">
        {alte.length ? (
          <button onClick={() => setAlteZeigen((x) => !x)} className="inline-flex w-fit items-center gap-1 text-sm text-text-2 hover:text-text">
            {alteZeigen ? <ChevronDown size={15} /> : <ChevronRight size={15} />} Vergangene Wochen ({alte.length})
          </button>
        ) : null}
        {[...wochen.entries()]
          .filter(([w]) => alteZeigen || w >= aktuelleWoche)
          .map(([w, l]) => {
            const g = l.reduce((s, i) => s + i.gesamt, 0);
            const e = l.reduce((s, i) => s + i.erledigt, 0);
            return (
              <div key={w}>
                <div className="mb-2.5 flex items-baseline gap-3">
                  <h3 className={`text-sm font-medium ${w === aktuelleWoche ? "text-accent" : "text-text"}`}>KW {kalenderwoche(w)}</h3>
                  <span className="text-[0.8rem] text-text-3">
                    {datumKurz(w)} bis {datumKurz(addTage(w, 6))}, {dauer(l.reduce((s, i) => s + i.minutenGeplant, 0))}, {e} von {g} erledigt
                  </span>
                </div>
                <div className="flex flex-col gap-2.5">
                  {l.map((i) => (
                    <div key={i.einheit.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
                      <div className={`whitespace-nowrap pt-3 text-right text-[0.82rem] ${i.datum === heute ? "font-medium text-accent" : i.datum < heute ? "text-text-3" : "text-text-2"}`}>
                        {datumMitWt(i.datum)}
                      </div>
                      <EinheitBlock info={i} zeigeModul={false} zeigePlan={false} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
      </section>
    </div>
  );
}

const MS_KEY = "lerndashboard.meilensteineOffen";
function leseOffen(): boolean {
  try {
    return localStorage.getItem(MS_KEY) === "1";
  } catch {
    return false;
  }
}

/** Standardmäßig eingeklappt: Kopfzeile zeigt nur den nächsten Meilenstein. */
function Meilensteine({ plan, m }: { plan: Plan; m: ModulZustand }) {
  const heute = isoHeute();
  const [offen, setOffen] = useState(leseOffen);
  const alle = [...plan.meilensteine!].sort((a, b) => a.datum.localeCompare(b.datum));
  const naechster = alle.find((ms) => ms.datum >= heute);
  const erreicht = alle.filter((ms) => ms.datum < heute).length;
  const umschalten = () => {
    setOffen((o) => {
      try {
        localStorage.setItem(MS_KEY, o ? "0" : "1");
      } catch {
        /* egal */
      }
      return !o;
    });
  };
  return (
    <section>
      <button onClick={umschalten} aria-expanded={offen} className="group flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 text-left">
        <span className="inline-flex items-center gap-1 text-sm font-medium text-text-2 group-hover:text-text">
          {offen ? <ChevronDown size={15} /> : <ChevronRight size={15} />} Meilensteine
        </span>
        <span className="text-[0.8rem] text-text-3">
          {erreicht} von {alle.length} hinter dir
          {naechster && !offen ? (
            <>
              {" · nächster: "}
              <span className="text-text-2">{naechster.titel}</span>, {datumMitWt(naechster.datum)}
            </>
          ) : null}
        </span>
      </button>
      {offen ? (
        <ol className="einblenden mt-2.5 divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          {alle.map((ms) => {
            const vorbei = ms.datum < heute;
            return (
              <li key={ms.id} className="flex items-start gap-3 px-4 py-2.5">
                <Flag size={14} className={`mt-1 shrink-0 ${vorbei ? "text-text-3" : "text-accent"}`} />
                <div className="min-w-0 flex-1">
                  <div className={vorbei ? "text-text-3" : "text-text"}>{ms.titel}</div>
                  {ms.kriterium ? <div className="text-[0.8rem] text-text-3">{ms.kriterium}</div> : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {(ms.themen ?? []).map((t) => {
                    const s = m.fortschritt.themen[t]?.at(-1)?.stufe;
                    return (
                      <span key={t} className="rounded-md bg-panel-2 px-1.5 py-0.5 text-[0.72rem] text-text-2" title={s ? STUFE_LABEL[s] : "nicht eingeschätzt"}>
                        {t}
                      </span>
                    );
                  })}
                  <span className="tabular w-16 text-right text-[0.82rem] text-text-3">{datumMitWt(ms.datum)}</span>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
