import { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, CircleDashed, File, FileText, Folder, FolderOpen, ScanText, Search, TriangleAlert } from "lucide-react";
import type { DateiEintrag, InventarEintrag, ModulZustand } from "../../../shared/types";
import { api, useStore } from "../../store";
import { groesse } from "../../format";
import { OrdnerDrop } from "../../components/OrdnerDrop";

export function MaterialTab({ m }: { m: ModulZustand }) {
  const { zustand, zeige } = useStore();
  const [baum, setBaum] = useState<DateiEintrag[] | null>(null);
  const [filter, setFilter] = useState("");
  const [weitereOffen, setWeitereOffen] = useState(false);
  const stand = zustand?.stand;
  useEffect(() => {
    api<DateiEintrag[]>(`/api/baum?modul=${encodeURIComponent(m.id)}`).then(setBaum).catch(() => setBaum([]));
  }, [m.id, stand]);

  const kuratiert = m.modul?.dokumente ?? [];
  const bekannte = new Set(kuratiert.map((d) => d.pfad));
  const weitere = m.dokumenteGefunden.filter((d) => !bekannte.has(d.pfad) && !d.pfad.endsWith(".json"));
  const material = baum?.find((e) => e.name === "Material")?.kinder ?? [];
  const f = filter.trim().toLowerCase();
  const inv = new Map((m.inventar?.dateien ?? []).map((d) => [d.pfad, d]));
  const passt = (e: DateiEintrag): boolean => (e.typ === "datei" ? e.pfad.toLowerCase().includes(f) : (e.kinder ?? []).some(passt));

  return (
    <div className="flex flex-col gap-9">
      {kuratiert.length || weitere.length ? (
        <section>
          <h2 className="mb-3 text-base font-semibold">Von Claude erstellt</h2>
          {kuratiert.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {kuratiert.map((d) => (
                <button key={d.id} onClick={() => zeige([{ ...d, modul: m.id }])} className="flex items-start gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-left hover:border-line-2">
                  <FileText size={18} className="mt-0.5 shrink-0 text-accent" />
                  <span className="min-w-0">
                    <span className="block text-[0.92rem]">{d.titel}</span>
                    <span className="block truncate text-[0.76rem] text-text-3">{d.pfad.replace(/^Lernprogramm\//, "")}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          {weitere.length ? (
            <div className="mt-3">
              <button onClick={() => setWeitereOffen((o) => !o)} className="inline-flex items-center gap-1 text-[0.84rem] text-text-2 hover:text-text">
                {weitereOffen ? <ChevronDown size={15} /> : <ChevronRight size={15} />} Arbeitsdateien ({weitere.length})
              </button>
              {weitereOffen ? (
                <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
                  {weitere.map((d) => (
                    <li key={d.pfad}>
                      <button onClick={() => zeige([{ modul: m.id, pfad: d.pfad }])} className="flex w-full items-center gap-3 px-4 py-2 text-left text-[0.84rem] hover:bg-panel-2">
                        <File size={14} className="shrink-0 text-text-3" />
                        <span className="min-w-0 flex-1 truncate">{d.pfad.replace(/^Lernprogramm\//, "")}</span>
                        <span className="tabular shrink-0 text-[0.76rem] text-text-3">{groesse(d.groesse)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      <EinleseBericht m={m} onDatei={(p) => zeige([{ modul: m.id, pfad: p }])} />

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Material</h2>
          <div className="flex h-8 items-center gap-2 rounded-lg border border-line-2 bg-panel-2 px-2.5">
            <Search size={14} className="text-text-3" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtern" className="w-44 bg-transparent text-sm outline-none placeholder:text-text-3" />
          </div>
        </div>
        {baum === null ? (
          <div className="text-text-3">Lädt …</div>
        ) : material.length ? (
          <div className="rounded-xl border border-line bg-panel py-1.5">
            {(f ? material.filter(passt) : material).map((e) => (
              <Knoten key={e.pfad} e={e} tiefe={0} filter={f} passt={passt} inv={m.inventar ? inv : null} onDatei={(p) => zeige([{ modul: m.id, pfad: p }])} />
            ))}
          </div>
        ) : null}
        <div className="mt-3">
          <OrdnerDrop modul={m.id} kompakt />
        </div>
      </section>
    </div>
  );
}

function Knoten({
  e,
  tiefe,
  filter,
  passt,
  inv,
  onDatei,
}: {
  e: DateiEintrag;
  tiefe: number;
  filter: string;
  passt: (e: DateiEintrag) => boolean;
  inv: Map<string, InventarEintrag> | null;
  onDatei: (p: string) => void;
}) {
  const [offen, setOffen] = useState(tiefe === 0);
  const istOffen = offen || !!filter;
  if (e.typ === "datei")
    return (
      <button onClick={() => onDatei(e.pfad)} className="flex w-full items-center gap-2.5 py-1.5 pr-4 text-left text-[0.86rem] hover:bg-panel-2" style={{ paddingLeft: 16 + tiefe * 18 }}>
        <File size={14} className="shrink-0 text-text-3" />
        <span className="min-w-0 flex-1 truncate">{e.name}</span>
        {inv ? <InventarMarke d={inv.get(e.pfad)} /> : null}
        <span className="tabular w-16 shrink-0 text-right text-[0.76rem] text-text-3">{groesse(e.groesse ?? 0)}</span>
      </button>
    );
  const kinder = (e.kinder ?? []).filter((k) => !filter || passt(k));
  return (
    <div>
      <button onClick={() => setOffen(!offen)} className="flex w-full items-center gap-2.5 py-1.5 pr-4 text-left text-[0.86rem] hover:bg-panel-2" style={{ paddingLeft: 16 + tiefe * 18 }}>
        {istOffen ? <FolderOpen size={14} className="shrink-0 text-text-2" /> : <Folder size={14} className="shrink-0 text-text-2" />}
        <span className="flex-1 truncate">{e.name}</span>
        <span className="text-[0.76rem] text-text-3">{e.kinder?.length ?? 0}</span>
      </button>
      {istOffen ? kinder.map((k) => <Knoten key={k.pfad} e={k} tiefe={tiefe + 1} filter={filter} passt={passt} inv={inv} onDatei={onDatei} />) : null}
    </div>
  );
}

const EXTRAKTION_LABEL: Record<string, string> = {
  text: "Text gelesen",
  ocr: "per OCR gelesen",
  visuell: "Seiten visuell gelesen",
  teilweise: "nur teilweise lesbar",
  nicht_lesbar: "nicht lesbar",
  ignoriert: "bewusst ignoriert",
};

function InventarMarke({ d }: { d?: InventarEintrag }) {
  if (!d)
    return (
      <span className="flex shrink-0 items-center gap-1 text-[0.74rem] text-accent" title="Noch nicht eingelesen – „Neues Material einlesen“ unter Planung">
        <CircleDashed size={12} /> neu
      </span>
    );
  const problem = d.extraktion === "nicht_lesbar" || d.extraktion === "teilweise" || d.verlaesslichkeit === "niedrig";
  const titel = [EXTRAKTION_LABEL[d.extraktion], d.verlaesslichkeit ? `Verlässlichkeit ${d.verlaesslichkeit}` : "", d.seiten ? `${d.seiten} Seiten` : "", d.kategorie ?? "", d.hinweis ?? ""].filter(Boolean).join(", ");
  return (
    <span className={`flex shrink-0 items-center gap-1.5 text-[0.74rem] ${problem ? "text-warn" : "text-text-3"}`} title={titel}>
      {d.aufgaben ? <span className="tabular">{d.aufgaben} Aufg.</span> : null}
      {problem ? <TriangleAlert size={12} /> : d.extraktion === "ocr" || d.extraktion === "visuell" ? <ScanText size={12} /> : <CheckCircle2 size={12} className="text-ok" />}
    </span>
  );
}

/** Zusammenfassung: Was hat Claude eingelesen, was nicht, wo ist es unsicher? */
function EinleseBericht({ m, onDatei }: { m: ModulZustand; onDatei: (p: string) => void }) {
  if (!m.materialPfade.length) return null;
  if (!m.inventar)
    return (
      <section className="rounded-xl border border-line bg-panel px-5 py-4 text-sm text-text-2">
        Noch kein Einlese-Bericht. Er entsteht bei der Analyse (Tab Planung) und zeigt danach für jede Datei, ob und wie Claude sie gelesen hat.
      </section>
    );
  const inv = new Map(m.inventar.dateien.map((d) => [d.pfad, d]));
  const neu = m.materialPfade.filter((p) => !inv.has(p));
  const eingelesen = m.materialPfade.filter((p) => inv.has(p));
  const probleme = eingelesen.map((p) => inv.get(p)!).filter((d) => d.extraktion === "nicht_lesbar" || d.extraktion === "teilweise" || d.verlaesslichkeit === "niedrig");
  const ocr = eingelesen.filter((p) => ["ocr", "visuell"].includes(inv.get(p)!.extraktion)).length;
  const aufgaben = m.inventar.dateien.reduce((s, d) => s + (d.aufgaben ?? 0), 0);
  const seiten = m.inventar.dateien.reduce((s, d) => s + (d.seiten ?? 0), 0);
  return (
    <section className="rounded-xl border border-line bg-panel">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-3.5">
        <h2 className="text-[0.95rem] font-semibold">Einlese-Bericht</h2>
        <span className="text-[0.78rem] text-text-3">Stand {m.inventar.stand.split("-").reverse().join(".")}</span>
      </header>
      <div className="px-5 py-4">
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <span className={neu.length ? "text-accent" : "text-ok"}>
            {eingelesen.length} von {m.materialPfade.length} Dateien eingelesen
          </span>
          {seiten ? <span className="tabular text-text-2">{seiten} Seiten</span> : null}
          {aufgaben ? <span className="tabular text-text-2">{aufgaben} Aufgaben im Register</span> : null}
          {ocr ? <span className="text-text-2">{ocr} per OCR oder visuell</span> : null}
          {probleme.length ? <span className="text-warn">{probleme.length} unsicher oder unlesbar</span> : null}
        </div>
        {neu.length || probleme.length ? (
          <ul className="mt-3 space-y-1 text-[0.84rem]">
            {neu.map((p) => (
              <li key={p}>
                <button onClick={() => onDatei(p)} className="flex items-center gap-2 text-left text-text-2 hover:text-text">
                  <CircleDashed size={13} className="shrink-0 text-accent" /> {p.replace(/^Material\//, "")} <span className="text-text-3">noch nicht eingelesen</span>
                </button>
              </li>
            ))}
            {probleme.map((d) => (
              <li key={d.pfad}>
                <button onClick={() => onDatei(d.pfad)} className="flex items-start gap-2 text-left text-text-2 hover:text-text">
                  <TriangleAlert size={13} className="mt-0.5 shrink-0 text-warn" />
                  <span>
                    {d.pfad.replace(/^Material\//, "")} <span className="text-text-3">{EXTRAKTION_LABEL[d.extraktion]}{d.hinweis ? `: ${d.hinweis}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[0.84rem] text-text-3">Alle Dateien sind eingelesen. Die Zahl je Datei im Baum unten zeigt, wie viele Aufgaben Claude daraus ins Register übernommen hat.</p>
        )}
      </div>
    </section>
  );
}
