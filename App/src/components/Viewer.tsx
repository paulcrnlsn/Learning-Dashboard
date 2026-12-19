import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AppWindow, Sigma, Download, ExternalLink, FolderSearch, Layers, Maximize2, Minimize2, Printer, X } from "lucide-react";
import { dateiUrl, hrefFuer, useStore, type ViewerEintrag } from "../store";
import { Markdown } from "./Markdown";
import { Chat } from "./Chat";

const endung = (p: string) => p.slice(p.lastIndexOf(".") + 1).toLowerCase();
const TEXT = ["md", "txt", "tex", "csv", "json", "py", "m", "log"];
const BILD = ["png", "jpg", "jpeg", "gif", "svg", "webp"];
const PdfAnsicht = lazy(() => import("./pdf/PdfAnsicht"));

/* ---------- Breite des Seitenfensters: ziehbar, pro Browser gemerkt ---------- */
const BREITE_KEY = "lerndashboard.viewerBreite";
const MIN_BREITE = 380;
const RAND = 48; // links bleibt immer ein Streifen der App sichtbar (zum Schließen per Klick)
const maxBreite = () => Math.max(MIN_BREITE, window.innerWidth - RAND);
const standardBreite = () => Math.min(1100, Math.round(window.innerWidth * 0.64));
const begrenzt = (b: number) => Math.round(Math.min(maxBreite(), Math.max(MIN_BREITE, b)));
function gemerkteBreite(): number | null {
  try {
    const n = Number(localStorage.getItem(BREITE_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}
function merkeBreite(b: number | null) {
  try {
    if (b === null) localStorage.removeItem(BREITE_KEY);
    else localStorage.setItem(BREITE_KEY, String(Math.round(b)));
  } catch {
    /* privates Fenster o. Ä. – dann eben nicht gemerkt */
  }
}

function useViewerBreite() {
  const [breite, setBreite] = useState<number>(() => begrenzt(gemerkteBreite() ?? standardBreite()));
  const [ziehen, setZiehen] = useState(false);
  const [, neu] = useState(0);
  const start = useRef<{ x: number; b: number } | null>(null);
  useEffect(() => {
    const f = () => neu((n) => n + 1); // bei Fenstergröße neu begrenzen
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const setzen = useCallback((b: number) => {
    const x = begrenzt(b);
    setBreite(x);
    merkeBreite(x);
  }, []);
  const griff = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = { x: e.clientX, b: breite };
      setZiehen(true);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!start.current) return;
      setBreite(begrenzt(start.current.b + (start.current.x - e.clientX)));
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!start.current) return;
      start.current = null;
      setZiehen(false);
      setzen(breite);
      e.currentTarget.releasePointerCapture(e.pointerId);
    },
    onDoubleClick: () => {
      merkeBreite(null);
      setBreite(begrenzt(standardBreite()));
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "ArrowLeft") setzen(breite + 60);
      else if (e.key === "ArrowRight") setzen(breite - 60);
      else return;
      e.preventDefault();
    },
  };
  const voll = breite >= maxBreite() - 1;
  return { breite: begrenzt(breite), ziehen, griff, voll, umschalten: () => setzen(voll ? standardBreite() : maxBreite()) };
}

export function Viewer() {
  const { viewer, viewerIndex, setViewerIndex, schliesseViewer, zustand, oeffneIn, ankiOeffnen, zeigeDazu } = useStore();
  const { breite, ziehen, griff, voll, umschalten } = useViewerBreite();
  // Chat-Tab: gemerkt pro geöffneter Datei, damit eine neu geöffnete Vorschau wieder mit der Datei beginnt
  const [chatFuer, setChatFuer] = useState<string | null>(null);
  const aktuellerEintrag = viewer?.[Math.min(viewerIndex, (viewer?.length ?? 1) - 1)];
  const fb = aktuellerEintrag ? zustand?.module.find((x) => x.id === aktuellerEintrag.modul)?.formelblatt : null;
  const zeigeFormelblatt = fb && aktuellerEintrag ? () => zeigeDazu({ modul: aktuellerEintrag.modul, pfad: fb.pfad, label: "Formelblatt" }) : null;
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") return schliesseViewer();
      // Option+1…9 wechselt den Tab; der Tab nach den Dateien ist der Chat. e.code, weil Option+1 auf dem Mac „¡“ tippt;
      // Cmd+Zahl ist in Safari schon belegt
      const nr = e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && /^Digit[1-9]$/.test(e.code) ? Number(e.code[5]) - 1 : NaN;
      if (viewer?.length && nr >= 0 && nr <= viewer.length) {
        e.preventDefault();
        setChatFuer(nr === viewer.length ? `${viewer[0].modul}|${viewer[0].pfad}` : null);
        if (nr < viewer.length) setViewerIndex(nr);
        return;
      }
      // „F“ öffnet das Formelblatt als weiteren Tab (nicht beim Tippen)
      const t = e.target as HTMLElement | null;
      if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey && !e.altKey && !(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) && zeigeFormelblatt) {
        e.preventDefault();
        zeigeFormelblatt();
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [schliesseViewer, zeigeFormelblatt, viewer, setViewerIndex]);
  if (!viewer?.length) return null;
  const e = viewer[Math.min(viewerIndex, viewer.length - 1)];
  const chatKey = `${viewer[0].modul}|${viewer[0].pfad}`;
  const chat = chatFuer === chatKey;
  const name = e.pfad.split("/").pop() ?? e.pfad;
  const mac = zustand?.plattform === "darwin";
  const ext = endung(e.pfad);
  const ikon = "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-text-2 hover:bg-hover hover:text-text";
  const istAnki = /^Lernprogramm\/05_Anki\/[^/]+\.txt$/.test(e.pfad);

  return (
    <div className={`fixed inset-0 z-40 flex justify-end ${ziehen ? "cursor-col-resize select-none" : ""}`} role="dialog" aria-label={`Vorschau ${name}`}>
      <button className="absolute inset-0 cursor-default bg-black/45" aria-label="Vorschau schließen" onClick={schliesseViewer} />
      <section className="drawer-in relative flex h-full w-full flex-col border-l border-line bg-panel shadow-2xl md:w-[var(--viewer-breite)]" style={{ "--viewer-breite": `${breite}px` } as React.CSSProperties}>
        <div
          {...griff}
          role="separator"
          aria-orientation="vertical"
          aria-label="Breite ändern (ziehen, Pfeiltasten; Doppelklick setzt zurück)"
          title="Ziehen zum Ändern der Breite, Doppelklick setzt zurück"
          tabIndex={0}
          className="group absolute inset-y-0 -left-1.5 z-10 hidden w-3 cursor-col-resize touch-none outline-none md:block"
        >
          <span className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${ziehen ? "bg-accent" : "bg-transparent group-hover:bg-line-2 group-focus-visible:bg-accent"}`} />
          <span className={`absolute left-1/2 top-1/2 h-10 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors ${ziehen ? "bg-accent" : "bg-line-2 group-hover:bg-text-3"}`} />
        </div>
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
          {
            <div className="flex rounded-lg border border-line-2 bg-panel-2 p-0.5" role="tablist">
              {viewer.map((v, i) => (
                <button
                  key={i}
                  role="tab"
                  aria-selected={!chat && i === viewerIndex}
                  onClick={() => {
                    setChatFuer(null);
                    setViewerIndex(i);
                  }}
                  title={i < 9 ? `⌥${i + 1}` : undefined}
                  className={`rounded-md px-3 py-1 text-sm ${!chat && i === viewerIndex ? "bg-hover font-medium text-text" : "text-text-2 hover:text-text"}`}
                >
                  {v.label ?? v.pfad.split("/").pop()}
                </button>
              ))}
              <button role="tab" aria-selected={chat} title={`Chat (⌥${viewer.length + 1})`} onClick={() => setChatFuer(chatKey)} className={`rounded-md px-3 py-1 text-sm ${chat ? "bg-hover font-medium text-text" : "text-text-2 hover:text-text"}`}>
                Chat
              </button>
            </div>
          }
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">
              {chat ? "Chat" : name}
              {!chat && e.seite ? <span className="ml-2 font-normal text-text-3">Seite {e.seite}</span> : null}
            </div>
            <div className="truncate text-xs text-text-3">{chat ? `Kontext: ${viewer.map((v) => v.pfad.split("/").pop()).join(", ")}` : e.pfad}</div>
          </div>
          <div className="flex items-center gap-0.5">
            {zeigeFormelblatt && e.pfad !== fb!.pfad ? (
              <button className={ikon} onClick={zeigeFormelblatt} title={`Formelblatt als weiteren Tab öffnen (F) – ${fb!.pfad.split("/").pop()}`}>
                <Sigma size={16} /> <span className="hidden sm:inline">Formelblatt</span>
              </button>
            ) : null}
            {istAnki ? (
              <>
                {mac ? (
                  <button className={ikon} onClick={() => ankiOeffnen(e.modul)} title="Modulsichere Kopie mit Anki öffnen (Import-Dialog)">
                    <Layers size={16} /> <span className="hidden sm:inline">In Anki importieren</span>
                  </button>
                ) : null}
                <a className={ikon} href={`/api/anki?modul=${encodeURIComponent(e.modul)}`} title="Modulsichere Importdatei herunterladen" aria-label="Für Anki herunterladen">
                  <Download size={16} />
                </a>
              </>
            ) : mac ? (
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
            <button className={`${ikon} hidden md:inline-flex`} onClick={umschalten} title={voll ? "Normale Breite" : "Volle Breite"} aria-label={voll ? "Normale Breite" : "Volle Breite"}>
              {voll ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button className={ikon} onClick={schliesseViewer} title="Schließen (Esc)" aria-label="Schließen">
              <X size={18} />
            </button>
          </div>
        </header>
        {/* Alle Einträge (z. B. Aufgabe und Lösung) bleiben geladen; nur der aktive ist sichtbar */}
        <div className={`relative min-h-0 flex-1 ${ziehen ? "pointer-events-none" : ""}`}>
          {viewer.map((v, i) => {
            const sichtbar = v === e && !chat;
            return (
              <div key={`${i}:${v.modul}/${v.pfad}`} className={`absolute inset-0 overflow-auto ${sichtbar ? "" : "invisible pointer-events-none"}`} aria-hidden={!sichtbar}>
                <Inhalt e={v} aktiv={sichtbar} />
              </div>
            );
          })}
          {chat ? (
            <div className="absolute inset-0 bg-panel">
              <Chat key={chatKey} dateien={viewer} />
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function Inhalt({ e, aktiv }: { e: ViewerEintrag; aktiv: boolean }) {
  const ext = endung(e.pfad);
  const url = dateiUrl(e.modul, e.pfad);
  if (ext === "pdf") return <PdfInhalt e={e} aktiv={aktiv} />;
  if (BILD.includes(ext)) return <div className="p-6"><img src={url} alt={e.pfad} className="mx-auto max-w-full" /></div>;
  if (["mp4", "mov"].includes(ext)) return <div className="p-6"><video src={url} controls className="mx-auto max-h-[80vh] max-w-full" /></div>;
  if (["mp3", "m4a"].includes(ext)) return <div className="p-6"><audio src={url} controls className="w-full" /></div>;
  if (ext === "html") return <iframe title={e.pfad} src={url} sandbox="" className="h-full w-full border-0 bg-white" />;
  if (TEXT.includes(ext)) return <TextInhalt e={e} />;
  return <div className="p-8 text-text-2">Für diesen Dateityp gibt es keine Vorschau. Öffne die Datei über die Knöpfe oben.</div>;
}

/** pdf.js-Betrachter; schlägt er fehl, übernimmt der eingebaute Betrachter des Browsers */
function PdfInhalt({ e, aktiv }: { e: ViewerEintrag; aktiv: boolean }) {
  const [fehler, setFehler] = useState<string | null>(null);
  if (fehler)
    return (
      <div className="flex h-full flex-col">
        <div className="shrink-0 border-b border-line px-4 py-1.5 text-[0.76rem] text-text-3" title={fehler}>
          Eigener Betrachter nicht verfügbar – eingebauter Browser-Betrachter.
        </div>
        <iframe title={e.pfad} src={dateiUrl(e.modul, e.pfad, e.seite)} className="min-h-0 w-full flex-1 border-0 bg-panel-2" />
      </div>
    );
  return (
    <Suspense fallback={<div className="p-8 text-text-3">Lädt …</div>}>
      <PdfAnsicht url={dateiUrl(e.modul, e.pfad)} seite={e.seite} aktiv={aktiv} onFehler={setFehler} />
    </Suspense>
  );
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
