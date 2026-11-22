import { CheckCircle2, FolderSearch, Link2, Loader2, RotateCcw, Sigma, TriangleAlert } from "lucide-react";
import { alleEinheiten, isoHeute, modulFarbe, tageZwischen } from "../../shared/logik";
import { hrefFuer, useStore } from "../store";
import { datumMitWt, dauer } from "../format";
import { Balken, Leer } from "../components/ui";
import { schritte, termineVon } from "../workflow";
import { PlanTab } from "./modul/PlanTab";
import { ThemenTab } from "./modul/ThemenTab";
import { MaterialTab } from "./modul/MaterialTab";
import { PlanungTab } from "./modul/PlanungTab";

const TABS = [
  ["plan", "Lernplan"],
  ["themen", "Themen"],
  ["material", "Material"],
  ["planung", "Planung"],
] as const;

export function ModulAnsicht({ id, tab, planId }: { id: string; tab: string; planId?: string }) {
  const { zustand, oeffneIn, laeufe, fortschritt, zeige } = useStore();
  const index = zustand!.module.findIndex((m) => m.id === id);
  const m = zustand!.module[index];
  if (!m) return <Leer titel="Modul nicht gefunden">Der Ordner „{id}“ existiert nicht mehr unter Module/.</Leer>;
  const farbe = modulFarbe(m, index);
  const heute = isoHeute();
  const infos = alleEinheiten([m]).map((i) => ({ ...i, farbe }));
  const gesamt = infos.reduce((s, i) => s + i.gesamt, 0);
  const erledigt = infos.reduce((s, i) => s + i.erledigt, 0);
  const minuten = Object.values(m.fortschritt.aufgaben).reduce((s, a) => s + (a.minuten ?? 0), 0);
  const lauf = laeufe.find((l) => l.modul === m.id && l.status === "laeuft");
  const planungOffen = schritte(m, lauf?.auftrag).some((s) => s.status !== "fertig");
  const fehler = m.probleme.filter((p) => p.schwere === "fehler").length;

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: farbe }} />
              <h1 className="text-[1.65rem] font-semibold tracking-tight">{m.modul?.titel ?? m.id}</h1>
            </div>
            <p className="mt-1 text-text-2">{[m.modul?.langtitel, m.modul?.semester].filter(Boolean).join(", ") || `Module/${m.id}`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {termineVon(m)
              .filter((t) => t.datum >= heute)
              .sort((a, b) => a.datum.localeCompare(b.datum))
              .slice(0, 3)
              .map((t) => {
                const n = tageZwischen(heute, t.datum);
                return (
                  <div key={t.id} className="rounded-xl border border-line bg-panel px-3 py-1.5" title={t.hinweis}>
                    <div className="text-[0.84rem]">
                      {t.titel} <span className={`tabular ${n <= 14 ? "text-bad" : "text-text-2"}`}>in {n} {n === 1 ? "Tag" : "Tagen"}</span>
                    </div>
                    <div className="text-[0.72rem] text-text-3">
                      {datumMitWt(t.datum)}
                      {t.uhrzeit ? `, ${t.uhrzeit}` : ""}
                      {t.ort ? `, ${t.ort}` : ""}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.84rem] text-text-2">
          {gesamt ? (
            <div className="flex w-60 items-center gap-3">
              <Balken wert={erledigt} gesamt={gesamt} farbe={farbe} />
              <span className="tabular shrink-0">
                {erledigt} von {gesamt}
              </span>
            </div>
          ) : null}
          {minuten ? <span className="tabular">{dauer(minuten)} erfasst</span> : null}
          {zustand!.plattform === "darwin" ? (
            <button onClick={() => oeffneIn(m.id, undefined, "standard")} className="inline-flex items-center gap-1.5 hover:text-text">
              <FolderSearch size={14} /> Im Finder
            </button>
          ) : null}
          {m.formelblatt ? (
            <button
              onClick={() => zeige([{ modul: m.id, pfad: m.formelblatt!.pfad, label: "Formelblatt" }])}
              className="inline-flex items-center gap-1.5 hover:text-text"
              title={`${m.formelblatt.pfad.replace(/^Material\//, "")}${m.formelblatt.quelle === "erkannt" ? " (automatisch erkannt – im Tab Material änderbar)" : ""}`}
            >
              <Sigma size={14} /> Formelblatt
            </button>
          ) : null}
          {m.fortschritt.abgeschlossen ? (
            <span className="inline-flex items-center gap-1.5 text-ok">
              <CheckCircle2 size={14} /> Abgeschlossen am {datumMitWt(m.fortschritt.abgeschlossen)}
              <button onClick={() => fortschritt(m.id, [{ op: "abschluss", am: null }])} className="ml-2 inline-flex items-center gap-1 text-text-3 hover:text-text">
                <RotateCcw size={13} /> Wieder aktivieren
              </button>
            </span>
          ) : (
            <button onClick={() => fortschritt(m.id, [{ op: "abschluss", am: heute }])} className="inline-flex items-center gap-1.5 hover:text-text" title="Kurs aus der ToDo-Liste nehmen, z. B. nach bestandener Prüfung">
              <CheckCircle2 size={14} /> Kurs abschließen
            </button>
          )}
          {[...m.links, ...(m.modul?.links ?? []).filter((l) => !m.links.some((x) => x.url === l.url))].map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-text">
              <Link2 size={14} /> {l.titel}
            </a>
          ))}
        </div>
      </header>

      <nav className="mb-7 flex gap-5 overflow-x-auto border-b border-line" role="tablist">
        {TABS.map(([t, label]) => (
          <a
            key={t}
            role="tab"
            aria-selected={tab === t}
            href={hrefFuer({ name: "modul", id: m.id, tab: t })}
            className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-[0.9rem] ${tab === t ? "border-text font-medium text-text" : "border-transparent text-text-2 hover:text-text"}`}
          >
            {label}
            {t === "planung" && lauf ? <Loader2 size={13} className="animate-spin text-accent" /> : null}
            {t === "planung" && !lauf && (planungOffen || fehler) ? <span className={`h-1.5 w-1.5 rounded-full ${fehler ? "bg-bad" : "bg-accent"}`} /> : null}
            {t === "plan" && fehler ? <TriangleAlert size={13} className="text-bad" /> : null}
          </a>
        ))}
      </nav>

      {tab === "themen" ? (
        <ThemenTab m={m} farbe={farbe} infos={infos} />
      ) : tab === "material" ? (
        <MaterialTab m={m} />
      ) : tab === "planung" ? (
        <PlanungTab m={m} farbe={farbe} />
      ) : (
        <PlanTab m={m} infos={infos} planId={planId} farbe={farbe} />
      )}
    </div>
  );
}
