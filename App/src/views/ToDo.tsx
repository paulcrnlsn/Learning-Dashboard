import { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronRight, Loader2 } from "lucide-react";
import type { ModulZustand } from "../../shared/types";
import { addTage, alleEinheiten, einheitKey, isoHeute, kalenderwoche, modulFarbe, tageZwischen, wochenStart, type EinheitInfo } from "../../shared/logik";
import { hrefFuer, useStore } from "../store";
import { datumKurz, datumLang, datumMitWt, dauer } from "../format";
import { EinheitBlock } from "../components/EinheitBlock";
import { Balken, Knopf, Leer } from "../components/ui";
import { OrdnerDrop } from "../components/OrdnerDrop";
import { schritte, termineVon } from "../workflow";

const fertig = (i: EinheitInfo) => i.erledigt === i.gesamt;
const schl = (i: EinheitInfo) => `${i.modulId}/${i.plan.id}/${i.einheit.id}`;

export function ToDo() {
  const { zustand, verschiebe } = useStore();
  const heute = isoHeute();
  const aktive = zustand!.module.filter((m) => !m.fortschritt.abgeschlossen);
  const [filter, setFilter] = useState<string | null>(null);
  const [erledigteZeigen, setErledigteZeigen] = useState(false);

  const alle = useMemo(() => alleEinheiten(aktive), [aktive]);
  const sichtbar = alle.filter((i) => !filter || i.modulId === filter);
  const ws = wochenStart(heute);
  const we = addTage(ws, 6);

  const rueckstand = sichtbar.filter((i) => i.datum < ws && !fertig(i));
  const dieseWoche = sichtbar.filter((i) => i.datum >= ws && i.datum <= we && (erledigteZeigen || !fertig(i) || i.datum >= heute));
  const spaeter = sichtbar.filter((i) => i.datum > we && (erledigteZeigen || !fertig(i)));
  const wochen = new Map<string, EinheitInfo[]>();
  for (const i of spaeter) wochen.set(wochenStart(i.datum), [...(wochen.get(wochenStart(i.datum)) ?? []), i]);
  const minutenWoche = dieseWoche.filter((i) => !fertig(i)).reduce((s, i) => s + i.minutenGeplant, 0);

  if (!zustand!.module.length)
    return (
      <div className="mx-auto max-w-xl pt-16">
        <h1 className="text-2xl font-semibold tracking-tight">Willkommen</h1>
        <p className="mt-2 text-text-2">Zieh den Ordner eines Fachs hierher. Claude analysiert das Material, du legst fest, wann du lernst, und Claude sagt dir, was zu tun ist.</p>
        <div className="mt-6">
          <OrdnerDrop onFertig={(id) => (location.hash = hrefFuer({ name: "modul", id, tab: "planung" }))} />
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-7">
        <h1 className="text-[1.65rem] font-semibold tracking-tight">ToDo</h1>
        <p className="mt-1 text-text-2">
          {datumLang(heute)}, KW {kalenderwoche(heute)}. {!alle.length ? "Noch kein Lernplan – öffne ein Modul und starte unter Planung die Analyse." : minutenWoche ? `Diese Woche noch ${dauer(minutenWoche)}.` : "Für diese Woche ist alles erledigt."}
        </p>
      </header>

      <div className="flex flex-col gap-9">
        <Kurse module={zustand!.module} alle={alle} filter={filter} setFilter={setFilter} />

        {rueckstand.length ? (
          <Abschnitt
            titel="Nachholen"
            info={`${rueckstand.length} ${rueckstand.length === 1 ? "Einheit" : "Einheiten"} aus vergangenen Wochen`}
            aktion={
              <Knopf klein variante="leise" onClick={() => rueckstand.forEach((i) => verschiebe(i.modulId, einheitKey(i.plan.id, i.einheit.id), i.einheit.datum, heute))}>
                Alle auf heute
              </Knopf>
            }
          >
            <div className="flex flex-col gap-3">
              {rueckstand.map((i) => (
                <EinheitBlock key={schl(i)} info={i} />
              ))}
            </div>
          </Abschnitt>
        ) : null}

        <Abschnitt titel="Diese Woche" info={`${datumKurz(ws)} bis ${datumKurz(we)}`}>
          {dieseWoche.length ? (
            <div className="flex flex-col gap-3">
              {dieseWoche.map((i) => (
                <div key={schl(i)} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
                  <div className={`whitespace-nowrap pt-3 text-right text-[0.82rem] ${i.datum === heute ? "font-medium text-accent" : i.datum < heute ? "text-text-3" : "text-text-2"}`}>
                    {i.datum === heute ? "Heute" : datumMitWt(i.datum)}
                  </div>
                  <EinheitBlock info={i} />
                </div>
              ))}
            </div>
          ) : (
            <Leer titel="Diese Woche ist nichts geplant">{spaeter[0] ? `Weiter geht es ${datumMitWt(spaeter[0].datum)} mit „${spaeter[0].einheit.titel}“ – du kannst unten vorarbeiten.` : null}</Leer>
          )}
        </Abschnitt>

        {wochen.size ? (
          <Abschnitt titel="Danach" info="Zum Vorarbeiten: Einheit aufklappen und loslegen">
            <div className="flex flex-col gap-6">
              {[...wochen.entries()].map(([w, liste]) => (
                <div key={w}>
                  <div className="mb-2 flex items-baseline gap-3 text-[0.8rem]">
                    <span className="font-medium text-text-2">{w === addTage(ws, 7) ? "Nächste Woche" : `KW ${kalenderwoche(w)}`}</span>
                    <span className="text-text-3">
                      {datumKurz(w)} bis {datumKurz(addTage(w, 6))}, {dauer(liste.reduce((s, i) => s + i.minutenGeplant, 0))}
                    </span>
                  </div>
                  <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
                    {liste.map((i) => (
                      <Zeile key={schl(i)} info={i} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Abschnitt>
        ) : null}

        <label className="flex w-fit cursor-pointer items-center gap-2 text-[0.84rem] text-text-2">
          <input type="checkbox" checked={erledigteZeigen} onChange={(e) => setErledigteZeigen(e.target.checked)} className="accent-[var(--accent)]" />
          Erledigte Einheiten anzeigen
        </label>
      </div>
    </div>
  );
}

function Abschnitt({ titel, info, aktion, children }: { titel: string; info?: string; aktion?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-base font-semibold">{titel}</h2>
          {info ? <span className="text-[0.8rem] text-text-3">{info}</span> : null}
        </div>
        {aktion}
      </div>
      {children}
    </section>
  );
}

/** Kompakte Zeile für spätere Wochen – klappt zur vollen Einheit auf */
function Zeile({ info }: { info: EinheitInfo }) {
  const [offen, setOffen] = useState(false);
  const f = fertig(info);
  return (
    <div>
      <button onClick={() => setOffen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-panel-2" aria-expanded={offen}>
        <ChevronRight size={14} className={`shrink-0 text-text-3 transition-transform ${offen ? "rotate-90" : ""}`} />
        <span className="w-16 shrink-0 text-[0.8rem] text-text-3">{datumMitWt(info.datum)}</span>
        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: info.farbe }} />
        <span className={`min-w-0 flex-1 truncate text-[0.9rem] ${f ? "text-text-3 line-through" : "text-text"}`}>{info.einheit.titel}</span>
        <span className="hidden shrink-0 text-[0.78rem] text-text-3 sm:inline">{info.modulTitel}</span>
        <span className="tabular w-24 shrink-0 text-right text-[0.78rem] text-text-3">
          {info.erledigt ? `${info.erledigt}/${info.gesamt}, ` : ""}
          {dauer(info.minutenGeplant)}
        </span>
      </button>
      {offen ? (
        <div className="border-t border-line bg-bg/40 p-3">
          <EinheitBlock info={info} />
        </div>
      ) : null}
    </div>
  );
}

/** Kursübersicht: Stand je Kurs, nächster Termin, Abschluss */
function Kurse({ module, alle, filter, setFilter }: { module: ModulZustand[]; alle: EinheitInfo[]; filter: string | null; setFilter: (f: string | null) => void }) {
  const { laeufe, fortschritt } = useStore();
  const heute = isoHeute();
  const aktive = module.filter((m) => !m.fortschritt.abgeschlossen);
  if (!aktive.length) return null;
  return (
    <section className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
      {aktive.map((m) => {
        const idx = module.indexOf(m);
        const farbe = modulFarbe(m, idx);
        const eig = alle.filter((i) => i.modulId === m.id);
        const gesamt = eig.reduce((s, i) => s + i.gesamt, 0);
        const erledigt = eig.reduce((s, i) => s + i.erledigt, 0);
        const sollBisHeute = eig.filter((i) => i.datum < heute).reduce((s, i) => s + i.gesamt, 0);
        const differenz = erledigt - sollBisHeute; // >0 voraus, <0 Rückstand (in Aufgaben)
        const termine = termineVon(m).sort((a, b) => a.datum.localeCompare(b.datum));
        const naechster = termine.find((t) => t.datum >= heute);
        const letzterVorbei = termine.length > 0 && !naechster;
        const lauf = laeufe.find((l) => l.modul === m.id && (l.status === "laeuft" || l.status === "pausiert"));
        const offen = schritte(m, lauf?.auftrag).find((s) => s.status !== "fertig");
        const aktiv = filter === m.id;
        return (
          <div key={m.id} className={`flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 ${aktiv ? "bg-panel-2" : ""}`}>
            <button onClick={() => setFilter(aktiv ? null : m.id)} className="flex min-w-0 flex-1 basis-56 items-center gap-2.5 text-left" title={aktiv ? "Filter aufheben" : "Nur diesen Kurs zeigen"}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: farbe }} />
              <span className="min-w-0">
                <span className="block truncate text-[0.92rem]">{m.modul?.titel ?? m.id}</span>
                <span className="block text-[0.76rem] text-text-3">
                  {lauf ? (
                    lauf.status === "pausiert" ? (
                      <span className="text-warn">Claude pausiert (Nutzungslimit), geht automatisch weiter</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-accent">
                        <Loader2 size={11} className="animate-spin" /> Claude arbeitet
                      </span>
                    )
                  ) : !gesamt ? (
                    "Noch kein Lernplan"
                  ) : differenz >= 0 ? (
                    differenz > 0 ? `${differenz} Aufgaben voraus` : "Im Plan"
                  ) : (
                    <span className="text-warn">{-differenz} Aufgaben im Rückstand</span>
                  )}
                  {aktiv ? ", gefiltert" : ""}
                </span>
              </span>
            </button>
            {gesamt ? (
              <div className="flex w-44 items-center gap-2.5">
                <Balken wert={erledigt} gesamt={gesamt} farbe={farbe} />
                <span className="tabular shrink-0 text-[0.76rem] text-text-3">{Math.round((erledigt / gesamt) * 100)} %</span>
              </div>
            ) : null}
            <div className="w-40 text-[0.8rem] text-text-2">
              {naechster ? (
                <>
                  <span className={tageZwischen(heute, naechster.datum) <= 14 ? "text-bad" : ""}>{naechster.titel}</span>
                  <span className="text-text-3"> in {tageZwischen(heute, naechster.datum)} T</span>
                </>
              ) : letzterVorbei ? (
                <span className="text-text-3">Alle Termine vorbei</span>
              ) : null}
            </div>
            {letzterVorbei ? (
              <Knopf klein variante="normal" onClick={() => fortschritt(m.id, [{ op: "abschluss", am: heute }])}>
                <Check size={13} /> Kurs abschließen
              </Knopf>
            ) : offen && offen.id !== "plan" ? (
              <a href={hrefFuer({ name: "modul", id: m.id, tab: "planung" })} className="inline-flex items-center gap-1 text-[0.8rem] text-accent hover:underline" title={offen.text}>
                {offen.status === "veraltet" ? "Neues Material einlesen" : offen.titel} <ArrowRight size={13} />
              </a>
            ) : offen?.status === "veraltet" ? (
              <a href={hrefFuer({ name: "modul", id: m.id, tab: "planung" })} className="inline-flex items-center gap-1 text-[0.8rem] text-accent hover:underline" title={offen.text}>
                Plan aktualisieren <ArrowRight size={13} />
              </a>
            ) : (
              <a href={hrefFuer({ name: "modul", id: m.id, tab: "plan" })} className="text-text-3 hover:text-text" aria-label="Zum Kurs">
                <ArrowRight size={14} />
              </a>
            )}
          </div>
        );
      })}
    </section>
  );
}
