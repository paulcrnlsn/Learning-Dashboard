/**
 * Eigener PDF-Betrachter auf Basis von pdf.js.
 * - startet immer in Seitenbreite und passt sich beim Ziehen des Seitenfensters an
 * - springt zur angegebenen Seite (Aufgabe/Lösung)
 * - bleibt geladen, solange die Vorschau offen ist (Wechsel Aufgabe ↔ Lösung ohne Neuladen)
 */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Columns2, Minus, MoveHorizontal, Plus } from "lucide-react";
import { ladePdfJs, PDFJS_DATEN } from "./pdfjs";

type Modus = "page-width" | "page-fit" | "frei";

const MODUS_KEY = "lerndashboard.pdfModus";
const leseModus = (): Modus => {
  try {
    return localStorage.getItem(MODUS_KEY) === "page-fit" ? "page-fit" : "page-width";
  } catch {
    return "page-width";
  }
};
const merkeModus = (m: Modus) => {
  try {
    if (m !== "frei") localStorage.setItem(MODUS_KEY, m);
  } catch {
    /* egal */
  }
};

export default function PdfAnsicht({ url, seite, aktiv, onFehler }: { url: string; seite?: number; aktiv: boolean; onFehler: (meldung: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<any>(null);
  const modusRef = useRef<Modus>(leseModus());
  const [modus, setModus] = useState<Modus>(modusRef.current);
  const [seiten, setSeiten] = useState(0);
  const [aktuell, setAktuell] = useState(1);
  const [prozent, setProzent] = useState(100);
  const [laedt, setLaedt] = useState(true);
  const [eingabe, setEingabe] = useState<string | null>(null);
  const seiteRef = useRef(seite);
  seiteRef.current = seite;

  // Dokument laden – nur bei neuer URL
  useEffect(() => {
    let abgebrochen = false;
    let task: any = null;
    let doc: any = null;
    const container = containerRef.current!;
    (async () => {
      try {
        const { pdfjsLib, viewer: lib } = await ladePdfJs();
        if (abgebrochen) return;
        const eventBus = new lib.EventBus();
        const linkService = new lib.PDFLinkService({ eventBus, externalLinkTarget: lib.LinkTarget.BLANK, externalLinkRel: "noopener noreferrer" });
        const viewer = new lib.PDFViewer({
          container,
          eventBus,
          linkService,
          textLayerMode: 1, // Text markier- und kopierbar
          annotationMode: pdfjsLib.AnnotationMode.ENABLE, // Links ja, Formularfelder nein
        });
        linkService.setViewer(viewer);
        viewerRef.current = viewer;
        eventBus.on("pagesinit", () => {
          viewer.currentScaleValue = modusRef.current === "frei" ? "page-width" : modusRef.current;
          const s = seiteRef.current;
          if (s && s > 1) viewer.currentPageNumber = Math.min(s, viewer.pagesCount);
          setLaedt(false);
        });
        eventBus.on("pagechanging", (e: { pageNumber: number }) => setAktuell(e.pageNumber));
        eventBus.on("scalechanging", (e: { scale: number }) => setProzent(Math.round(e.scale * 100)));

        task = pdfjsLib.getDocument({ url, ...PDFJS_DATEN });
        doc = await task.promise;
        if (abgebrochen) return void doc.destroy();
        setSeiten(doc.numPages);
        viewer.setDocument(doc);
        linkService.setDocument(doc, null);
      } catch (e: any) {
        if (!abgebrochen) onFehler(e?.message ?? String(e));
      }
    })();
    return () => {
      abgebrochen = true;
      viewerRef.current?.setDocument?.(null);
      viewerRef.current = null;
      task?.destroy?.();
      doc?.destroy?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // Andere Seite im selben Dokument (z. B. andere Aufgabe aus demselben Blatt)
  useEffect(() => {
    const v = viewerRef.current;
    if (v?.pagesCount && seite) v.currentPageNumber = Math.min(seite, v.pagesCount);
  }, [seite]);

  // Breite neu anpassen, wenn sich das Fenster ändert (Seitenfenster ziehen, Vollbreite)
  useEffect(() => {
    const c = containerRef.current!;
    let letzte = c.clientWidth;
    const ro = new ResizeObserver(() => {
      const v = viewerRef.current;
      if (!v?.pagesCount || c.clientWidth === 0 || c.clientWidth === letzte) return;
      letzte = c.clientWidth;
      if (modusRef.current !== "frei") v.currentScaleValue = modusRef.current;
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const setzeModus = (m: Modus) => {
    modusRef.current = m;
    setModus(m);
    merkeModus(m);
    if (m !== "frei" && viewerRef.current?.pagesCount) viewerRef.current.currentScaleValue = m;
  };
  const zoom = (richtung: 1 | -1) => {
    const v = viewerRef.current;
    if (!v?.pagesCount) return;
    if (richtung > 0) v.increaseScale();
    else v.decreaseScale();
    modusRef.current = "frei";
    setModus("frei");
  };
  const gehe = (n: number) => {
    const v = viewerRef.current;
    if (v?.pagesCount) v.currentPageNumber = Math.max(1, Math.min(v.pagesCount, n));
  };

  // Tastatur nur für die sichtbare Ansicht
  useEffect(() => {
    if (!aktiv) return;
    const f = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.metaKey || e.ctrlKey) && (e.key === "+" || e.key === "=")) (e.preventDefault(), zoom(1));
      else if ((e.metaKey || e.ctrlKey) && e.key === "-") (e.preventDefault(), zoom(-1));
      else if ((e.metaKey || e.ctrlKey) && e.key === "0") (e.preventDefault(), setzeModus("page-width"));
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktiv]);

  const knopf = "grid h-7 w-7 place-items-center rounded-md text-text-2 hover:bg-hover hover:text-text disabled:opacity-40";
  const modusKnopf = (aktivM: boolean) => `inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[0.78rem] ${aktivM ? "bg-hover text-text" : "text-text-2 hover:bg-hover hover:text-text"}`;

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-line bg-panel px-3 py-1">
        <button className={knopf} onClick={() => gehe(aktuell - 1)} disabled={aktuell <= 1} aria-label="Vorherige Seite">
          <ChevronUp size={16} />
        </button>
        <button className={knopf} onClick={() => gehe(aktuell + 1)} disabled={!seiten || aktuell >= seiten} aria-label="Nächste Seite">
          <ChevronDown size={16} />
        </button>
        <span className="tabular flex items-center gap-1 text-[0.8rem] text-text-2">
          <input
            aria-label="Seite"
            value={eingabe ?? String(aktuell)}
            onFocus={(e) => (setEingabe(String(aktuell)), e.currentTarget.select())}
            onChange={(e) => setEingabe(e.target.value.replace(/\D/g, ""))}
            onBlur={() => setEingabe(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                gehe(Number(eingabe));
                setEingabe(null);
                e.currentTarget.blur();
              }
            }}
            className="h-6 w-10 rounded border border-line-2 bg-panel-2 text-center text-[0.8rem] text-text outline-none focus:border-accent"
          />
          / {seiten || "–"}
        </span>
        <div className="flex-1" />
        <button className={knopf} onClick={() => zoom(-1)} aria-label="Verkleinern" title="Verkleinern (⌘ −)">
          <Minus size={15} />
        </button>
        <span className="tabular w-11 text-center text-[0.78rem] text-text-3">{prozent} %</span>
        <button className={knopf} onClick={() => zoom(1)} aria-label="Vergrößern" title="Vergrößern (⌘ +)">
          <Plus size={15} />
        </button>
        <button className={modusKnopf(modus === "page-width")} onClick={() => setzeModus("page-width")} title="Seitenbreite (⌘ 0)">
          <MoveHorizontal size={14} /> Breite
        </button>
        <button className={modusKnopf(modus === "page-fit")} onClick={() => setzeModus("page-fit")} title="Ganze Seite">
          <Columns2 size={14} /> Seite
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        {/* pdf.js verlangt einen absolut positionierten Container */}
        <div ref={containerRef} className="pdf-container absolute inset-0 overflow-auto bg-panel-2">
          <div className="pdfViewer" />
        </div>
        {laedt ? <div className="pointer-events-none absolute inset-x-0 top-10 text-center text-sm text-text-3">Lädt …</div> : null}
      </div>
    </div>
  );
}
