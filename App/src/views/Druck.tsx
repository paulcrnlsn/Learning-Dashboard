import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { alleEinheiten, addTage, kalenderwoche, wochenStart, type EinheitInfo } from "../../shared/logik";
import { dateiUrl, useStore } from "../store";
import { ART_LABEL, datumKurz, datumMitWt, datumVoll, dauer, TERMIN_LABEL } from "../format";
import { Markdown } from "../components/Markdown";
import { aktiverPlan, termineVon } from "../workflow";

/** Druckfassung: Lernplan (aus lernplan.plan.json) oder eine Markdown-Datei. Keine KI nötig. */
export function Druck({ id, pfad }: { id: string; pfad?: string }) {
  const { zustand } = useStore();
  useEffect(() => {
    const vorher = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", "light");
    return () => {
      if (vorher) document.documentElement.setAttribute("data-theme", vorher);
      else document.documentElement.removeAttribute("data-theme");
    };
  }, []);
  const m = zustand?.module.find((x) => x.id === id);
  if (!zustand) return <div className="p-10 text-text-3">Lädt …</div>;
  if (!m) return <div className="p-10">Modul nicht gefunden.</div>;

  return (
    <div className="druck mx-auto max-w-[820px] px-8 py-10 text-[13.5px] text-text">
      <div className="no-print mb-8 flex items-center justify-between rounded-xl border border-line bg-panel-2 px-4 py-3 text-sm">
        <span className="text-text-2">Druckfassung. Im Druckdialog „Als PDF sichern“ wählen.</span>
        <button onClick={() => window.print()} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 font-medium text-on-accent">
          <Printer size={14} /> Drucken
        </button>
      </div>
      {pfad ? <DateiDruck modul={m.id} pfad={pfad} /> : <PlanDruck id={id} />}
    </div>
  );
}

function DateiDruck({ modul, pfad }: { modul: string; pfad: string }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    fetch(dateiUrl(modul, pfad), { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then(setText)
      .catch(() => setText("Datei nicht gefunden."));
  }, [modul, pfad]);
  if (text === null) return <div className="text-text-3">Lädt …</div>;
  return <Markdown text={text} modul={modul} basisPfad={pfad} />;
}

function PlanDruck({ id }: { id: string }) {
  const { zustand } = useStore();
  const m = zustand!.module.find((x) => x.id === id)!;
  const plan = aktiverPlan(m);
  if (!plan) return <div>Für dieses Modul gibt es noch keinen Lernplan.</div>;
  const infos = alleEinheiten([m]).filter((i) => i.plan.id === plan.id);
  const wochen = new Map<string, EinheitInfo[]>();
  for (const i of infos) wochen.set(wochenStart(i.datum), [...(wochen.get(wochenStart(i.datum)) ?? []), i]);
  const termine = termineVon(m);

  return (
    <article>
      <header className="mb-6 border-b border-line pb-4">
        <div className="text-sm text-text-3">{[m.modul?.langtitel, m.modul?.semester].filter(Boolean).join(", ")}</div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {m.modul?.titel ?? m.id}: {plan.titel}
        </h1>
        <div className="mt-1 text-sm text-text-2">
          {datumVoll(plan.zeitraum.start)} bis {datumVoll(plan.zeitraum.ende)}
          {plan.version ? `, Version ${plan.version}` : ""}
          {plan.erstellt ? `, erstellt ${datumVoll(plan.erstellt.slice(0, 10))}` : ""}
        </div>
      </header>

      {termine.length ? (
        <section className="mb-6">
          <h2 className="mb-2 text-base font-semibold">Termine</h2>
          <table className="w-full text-sm">
            <tbody>
              {termine.map((t) => (
                <tr key={t.id} className="border-b border-line">
                  <td className="py-1 pr-4 text-text-2">{TERMIN_LABEL[t.typ]}</td>
                  <td className="py-1 pr-4">{t.titel}</td>
                  <td className="py-1 text-right">
                    {datumMitWt(t.datum)}
                    {t.uhrzeit ? `, ${t.uhrzeit}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {plan.phasen?.length ? (
        <section className="mb-6">
          <h2 className="mb-2 text-base font-semibold">Phasen</h2>
          <ul className="text-sm">
            {plan.phasen.map((ph) => (
              <li key={ph.id}>
                {datumKurz(ph.von)} bis {datumKurz(ph.bis)}: {ph.titel}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {plan.strategie ? (
        <section className="mb-8">
          <Markdown text={plan.strategie} modul={m.id} basisPfad="Lernprogramm/03_Plan/x" />
        </section>
      ) : null}

      {plan.meilensteine?.length ? (
        <section className="mb-8">
          <h2 className="mb-2 text-base font-semibold">Meilensteine</h2>
          <ul className="text-sm">
            {plan.meilensteine.map((ms) => (
              <li key={ms.id} className="mb-1">
                <b>{datumMitWt(ms.datum)}</b> {ms.titel}
                {ms.kriterium ? <span className="text-text-2">, {ms.kriterium}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mb-8">
        <h2 className="mb-3 text-base font-semibold">Wochenplan</h2>
        {[...wochen.entries()].map(([w, liste]) => (
          <div key={w} className="mb-5">
            <h3 className="mb-1.5 border-b border-line pb-1 text-sm font-semibold">
              KW {kalenderwoche(w)}, {datumKurz(w)} bis {datumKurz(addTage(w, 6))}
            </h3>
            {liste.map((i) => (
              <div key={i.einheit.id} className="einheit mb-3">
                <div className="flex justify-between gap-3">
                  <b>
                    {datumMitWt(i.datum)}
                    {i.einheit.uhrzeit ? ` ${i.einheit.uhrzeit}` : ""}: {i.einheit.titel}
                  </b>
                  <span className="shrink-0 text-text-2">{dauer(i.minutenGeplant)}</span>
                </div>
                {i.einheit.ziel ? <div className="text-text-2">Ziel: {i.einheit.ziel}</div> : null}
                <ul className="mt-0.5 list-none pl-0">
                  {(i.einheit.aufgaben ?? []).map((a, idx) => {
                    const fp = m.fortschritt.aufgaben[i.keys[idx]];
                    return (
                      <li key={a.id} className="flex gap-2">
                        <span className="w-4 shrink-0">{fp ? "☑" : "☐"}</span>
                        <span>
                          {a.titel}
                          <span className="text-text-3">
                            {a.art ? `, ${ART_LABEL[a.art]}` : ""}
                            {a.dauer_min ? `, ${a.dauer_min} min` : ""}
                            {a.quelle ? `, ${a.quelle.pfad.split("/").pop()}${a.quelle.seite ? ` S. ${a.quelle.seite}` : ""}` : ""}
                            {a.loesung ? `, Lösung ${a.loesung.pfad.split("/").pop()}${a.loesung.seite ? ` S. ${a.loesung.seite}` : ""}` : ""}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </section>

      {plan.anhang ? (
        <section className="seitenumbruch">
          <Markdown text={plan.anhang} modul={m.id} basisPfad="Lernprogramm/03_Plan/x" />
        </section>
      ) : null}
    </article>
  );
}
