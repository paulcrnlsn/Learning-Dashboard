import { useMemo } from "react";
import { FileText } from "lucide-react";
import type { ModulZustand, Stufe } from "../../../shared/types";
import { istAbgeschlossen, type EinheitInfo } from "../../../shared/logik";
import { useStore } from "../../store";
import { datumKurz, STUFE_LABEL, STUFEN } from "../../format";
import { Leer } from "../../components/ui";

export function stufeFarbe(s?: Stufe) {
  switch (s) {
    case "sicher":
      return "var(--ok)";
    case "mit_anleitung":
      return "var(--accent)";
    case "unsicher":
      return "var(--warn)";
    case "nie":
      return "var(--bad)";
    default:
      return "var(--text-3)";
  }
}

export function ThemenTab({ m, infos }: { m: ModulZustand; farbe: string; infos: EinheitInfo[] }) {
  const { setzeStufe, zeige } = useStore();
  const themen = m.modul?.themen ?? [];
  const tiefe = useMemo(() => {
    const t = new Map<string, number>();
    const berechne = (id: string, pfad = new Set<string>()): number => {
      if (t.has(id)) return t.get(id)!;
      if (pfad.has(id)) return 0;
      pfad.add(id);
      const th = themen.find((x) => x.id === id);
      const d = th?.voraussetzungen?.length ? 1 + Math.max(...th.voraussetzungen.map((v) => berechne(v, pfad))) : 0;
      t.set(id, d);
      return d;
    };
    themen.forEach((th) => berechne(th.id));
    return t;
  }, [themen]);

  if (!themen.length) return <Leer titel="Noch keine Themen">Claude legt den Themenkatalog bei der Analyse an (Tab Planung).</Leer>;

  const ebenen = Math.max(...tiefe.values()) + 1;
  const eingeschaetzt = themen.filter((t) => m.fortschritt.themen[t.id]?.length).length;
  const statistik = (id: string) => {
    let g = 0;
    let e = 0;
    for (const i of infos)
      (i.einheit.aufgaben ?? []).forEach((a, idx) => {
        if (!(a.themen ?? i.einheit.themen ?? []).includes(id)) return;
        g++;
        if (istAbgeschlossen(m.fortschritt.aufgaben[i.keys[idx]])) e++;
      });
    return { g, e };
  };

  return (
    <div className="flex flex-col gap-10">
      <section>
        <h2 className="text-base font-semibold">Lernpfad</h2>
        <p className="mt-1 text-[0.86rem] text-text-2">Von links nach rechts: Jedes Thema baut nur auf Themen weiter links auf. Die Farbe zeigt deine Einschätzung.</p>
        <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
          {Array.from({ length: ebenen }, (_, d) => (
            <div key={d} className="flex min-w-48 flex-col gap-2">
              {themen
                .filter((t) => tiefe.get(t.id) === d)
                .map((t) => {
                  const s = m.fortschritt.themen[t.id]?.at(-1)?.stufe;
                  return (
                    <a key={t.id} href={`#thema-${t.id}`} onClick={(e) => (e.preventDefault(), document.getElementById(`thema-${t.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }))} className="flex items-start gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-[0.84rem] hover:border-line-2">
                      <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full" style={{ background: stufeFarbe(s) }} />
                      <span>
                        <span className="text-text-3">{t.id}</span> {t.titel}
                      </span>
                    </a>
                  );
                })}
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">Selbsteinschätzung</h2>
          <span className="text-[0.8rem] text-text-3">
            {eingeschaetzt} von {themen.length} eingeschätzt
          </span>
        </div>
        <p className="mt-1 text-[0.86rem] text-text-2">Ehrlich einschätzen lohnt sich: Claude verteilt danach Zeit, Einstiegsaufgaben und Wiederholungen.</p>
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          {themen.map((t) => {
            const verlauf = m.fortschritt.themen[t.id] ?? [];
            const aktuell = verlauf.at(-1)?.stufe;
            const st = statistik(t.id);
            return (
              <li key={t.id} id={`thema-${t.id}`} className="flex scroll-mt-24 flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-0 flex-1 basis-80">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[0.8rem] text-text-3">{t.id}</span>
                    <span className="font-medium">{t.titel}</span>
                    {t.relevanz === "hoch" ? <span className="rounded bg-panel-2 px-1.5 py-px text-[0.7rem] text-text-2">Relevanz hoch{t.relevanz_geschaetzt ? " (geschätzt)" : ""}</span> : null}
                  </div>
                  {t.beschreibung ? <p className="mt-0.5 text-[0.84rem] text-text-2">{t.beschreibung}</p> : null}
                  {t.kernkompetenzen?.length ? <p className="mt-1 text-[0.8rem] text-text-3">{t.kernkompetenzen.join("; ")}</p> : null}
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.78rem] text-text-3">
                    {t.voraussetzungen?.length ? <span>baut auf {t.voraussetzungen.join(", ")}</span> : null}
                    {t.aufwand_stunden ? <span className="tabular">ca. {t.aufwand_stunden} h Aufwand</span> : null}
                    {st.g ? (
                      <span className="tabular">
                        {st.e} von {st.g} Aufgaben erledigt
                      </span>
                    ) : null}
                    {verlauf.length > 1 ? <span>zuvor {verlauf.slice(-3, -1).map((v) => `${STUFE_LABEL[v.stufe]} (${datumKurz(v.am)})`).join(", ")}</span> : null}
                    {(t.dokumente ?? []).map((d, i) => (
                      <button key={i} onClick={() => zeige([{ ...d, modul: m.id }])} className="inline-flex items-center gap-1 text-accent hover:underline">
                        <FileText size={12} /> {d.titel ?? d.pfad.split("/").pop()}
                        {d.seite ? `, S. ${d.seite}` : ""}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid w-full grid-cols-4 overflow-hidden rounded-lg border border-line-2 md:w-[440px]" role="radiogroup" aria-label={`Einschätzung ${t.titel}`}>
                  {STUFEN.map((s) => {
                    const aktiv = aktuell === s;
                    return (
                      <button
                        key={s}
                        role="radio"
                        aria-checked={aktiv}
                        onClick={() => setzeStufe(m.id, t.id, s)}
                        className={`border-l border-line-2 px-2.5 py-1.5 text-[0.76rem] first:border-l-0 ${aktiv ? "font-medium text-text" : "text-text-3 hover:bg-hover hover:text-text"}`}
                        style={aktiv ? { background: `color-mix(in oklab, ${stufeFarbe(s)} 22%, transparent)`, color: stufeFarbe(s) } : undefined}
                      >
                        {STUFE_LABEL[s]}
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
