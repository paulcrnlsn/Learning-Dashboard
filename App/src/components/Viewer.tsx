import { useEffect, useState } from "react";
import { AppWindow, ExternalLink, FolderSearch, Printer, X } from "lucide-react";
import { dateiUrl, hrefFuer, useStore, type ViewerEintrag } from "../store";
import { Markdown } from "./Markdown";

const endung = (p: string) => p.slice(p.lastIndexOf(".") + 1).toLowerCase();
const TEXT = ["md", "txt", "tex", "csv", "json", "py", "m", "log"];
const BILD = ["png", "jpg", "jpeg", "gif", "svg", "webp"];

export function Viewer() {
  const { viewer, viewerIndex, setViewerIndex, schliesseViewer, zustand, oeffneIn } = useStore();
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && schliesseViewer();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [schliesseViewer]);
  if (!viewer?.length) return null;
  const e = viewer[Math.min(viewerIndex, viewer.length - 1)];
  const name = e.pfad.split("/").pop() ?? e.pfad;
  const mac = zustand?.plattform === "darwin";
  const ext = endung(e.pfad);
  const ikon = "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-text-2 hover:bg-hover hover:text-text";

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-label={`Vorschau ${name}`}>
      <button className="absolute inset-0 cursor-default bg-black/45" aria-label="Vorschau schließen" onClick={schliesseViewer} />
      <section className="drawer-in relative flex h-full w-full max-w-[min(1100px,100vw)] flex-col border-l border-line bg-panel shadow-2xl md:w-[64vw]">
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
          {viewer.length > 1 ? (
            <div className="flex rounded-lg border border-line-2 bg-panel-2 p-0.5" role="tablist">
              {viewer.map((v, i) => (
                <button
                  key={i}
                  role="tab"
                  aria-selected={i === viewerIndex}
                  onClick={() => setViewerIndex(i)}
                  className={`rounded-md px-3 py-1 text-sm ${i === viewerIndex ? "bg-hover font-medium text-text" : "text-text-2 hover:text-text"}`}
                >
                  {v.label ?? v.pfad.split("/").pop()}
                </button>
              ))}
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">
              {name}
              {e.seite ? <span className="ml-2 font-normal text-text-3">Seite {e.seite}</span> : null}
            </div>
            <div className="truncate text-xs text-text-3">{e.pfad}</div>
          </div>
          <div className="flex items-center gap-0.5">
            {mac ? (
              <button className={ikon} onClick={() => oeffneIn(e.modul, e.pfad, ext === "pdf" ? "vorschau" : "standard")} title={ext === "pdf" ? "In Vorschau öffnen" : "Mit Standard-App öffnen"}>
                <AppWindow size={16} /> <span className="hidden sm:inline">{ext === "pdf" ? "Vorschau" : "Öffnen"}</span>
              </button>
            ) : null}
            {ext === "md" ? (
              <button className={ikon} onClick={() => window.open(hrefFuer({ name: "druck", id: e.modul, pfad: e.pfad }), "_blank")} title="Drucken oder als PDF sichern" aria-label="Drucken">
                <Printer size={16} />
              </button>
            ) : null}
            {mac ? (
              <button className={ikon} onClick={() => oeffneIn(e.modul, e.pfad, "finder")} title="Im Finder zeigen" aria-label="Im Finder zeigen">
                <FolderSearch size={16} />
              </button>
            ) : null}
            <a className={ikon} href={dateiUrl(e.modul, e.pfad, e.seite)} target="_blank" rel="noreferrer" title="In neuem Tab öffnen" aria-label="In neuem Tab öffnen">
              <ExternalLink size={16} />
            </a>
            <button className={ikon} onClick={schliesseViewer} title="Schließen (Esc)" aria-label="Schließen">
              <X size={18} />
            </button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          <Inhalt key={`${e.modul}/${e.pfad}#${e.seite ?? ""}`} e={e} />
        </div>
      </section>
    </div>
  );
}

function Inhalt({ e }: { e: ViewerEintrag }) {
  const ext = endung(e.pfad);
  const url = dateiUrl(e.modul, e.pfad);
  if (ext === "pdf") return <iframe title={e.pfad} src={dateiUrl(e.modul, e.pfad, e.seite)} className="h-full w-full border-0 bg-panel-2" />;
  if (BILD.includes(ext)) return <div className="p-6"><img src={url} alt={e.pfad} className="mx-auto max-w-full" /></div>;
  if (["mp4", "mov"].includes(ext)) return <div className="p-6"><video src={url} controls className="mx-auto max-h-[80vh] max-w-full" /></div>;
  if (["mp3", "m4a"].includes(ext)) return <div className="p-6"><audio src={url} controls className="w-full" /></div>;
  if (ext === "html") return <iframe title={e.pfad} src={url} sandbox="" className="h-full w-full border-0 bg-white" />;
  if (TEXT.includes(ext)) return <TextInhalt e={e} />;
  return <div className="p-8 text-text-2">Für diesen Dateityp gibt es keine Vorschau. Öffne die Datei über die Knöpfe oben.</div>;
}

function TextInhalt({ e }: { e: ViewerEintrag }) {
  const [text, setText] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    fetch(dateiUrl(e.modul, e.pfad), { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status === 404 ? "Datei nicht gefunden" : `HTTP ${r.status}`))))
      .then(setText)
      .catch((err) => setFehler(err.message));
  }, [e.modul, e.pfad]);
  if (fehler) return <div className="p-8 text-bad">{fehler}</div>;
  if (text === null) return <div className="p-8 text-text-3">Lädt …</div>;
  return (
    <div className="px-6 py-6 md:px-10">
      {e.pfad.toLowerCase().endsWith(".md") ? <Markdown text={text} modul={e.modul} basisPfad={e.pfad} /> : <pre className="whitespace-pre-wrap font-mono text-sm leading-relaxed">{text}</pre>}
    </div>
  );
}
