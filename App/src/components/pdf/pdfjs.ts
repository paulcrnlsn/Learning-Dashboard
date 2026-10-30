/**
 * pdf.js laden (nur bei Bedarf – eigener Chunk). Legacy-Build: der normale Build nutzt brandneue
 * JS-Funktionen (z. B. Map.getOrInsertComputed), die Safari/Chrome noch nicht überall haben. pdf_viewer.mjs erwartet die Bibliothek unter
 * globalThis.pdfjsLib, deshalb wird der Viewer-Teil erst danach dynamisch importiert.
 */
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import "pdfjs-dist/legacy/web/pdf_viewer.css";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
(globalThis as any).pdfjsLib = pdfjsLib;

let viewerLib: Promise<typeof import("pdfjs-dist/legacy/web/pdf_viewer.mjs")> | null = null;

export async function ladePdfJs() {
  viewerLib ??= import("pdfjs-dist/legacy/web/pdf_viewer.mjs");
  return { pdfjsLib, viewer: await viewerLib };
}

/** Hilfsdaten (CMaps, Standardschriften, WASM-Decoder für JPEG 2000/JBIG2 in Scans) liegen unter /pdfjs/ */
export const PDFJS_DATEN = {
  cMapUrl: "/pdfjs/cmaps/",
  cMapPacked: true,
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  wasmUrl: "/pdfjs/wasm/",
  iccUrl: "/pdfjs/iccs/",
};
