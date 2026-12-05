import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Auftrag, AppZustand, AufgabenStatus, DateiRef, Einstellungen, FortschrittOp, KursLink, Lauf, ModulZustand, Planung, Stufe } from "../shared/types";
import { wendeOpAn } from "../shared/ops";
import { STANDARD_EINSTELLUNGEN } from "../shared/types";

export async function api<T = any>(pfad: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const res = await fetch(pfad, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new Error(SERVER_WEG);
  });
  const daten = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(daten.fehler ?? `HTTP ${res.status}`);
  return daten as T;
}

export const SERVER_WEG = "Dashboard-Server nicht erreichbar – „Lerndashboard starten.command“ erneut starten.";

export const dateiUrl = (modul: string, pfad: string, seite?: number) =>
  `/datei/${encodeURIComponent(modul)}/${pfad.split("/").map(encodeURIComponent).join("/")}${seite ? `#page=${seite}` : ""}`;

export interface ViewerEintrag extends DateiRef {
  modul: string;
  label?: string;
}

interface Toast {
  id: number;
  text: string;
  ton: "ok" | "fehler";
  aktion?: { label: string; fn: () => void };
}

interface StoreWert {
  zustand: AppZustand | null;
  verbunden: boolean;
  ladefehler: string | null;
  laeufe: Lauf[];
  modul: (id: string) => ModulZustand | undefined;
  fortschritt: (modul: string, ops: FortschrittOp[], rueckgaengig?: FortschrittOp[]) => Promise<void>;
  setzeStatus: (modul: string, key: string, status: AufgabenStatus | null, extra?: { minuten?: number }) => Promise<void>;
  verschiebe: (modul: string, key: string, von: string, nach: string | null) => Promise<void>;
  setzeStufe: (modul: string, id: string, stufe: Stufe) => Promise<void>;
  /** false, wenn nicht gespeichert werden konnte */
  speicherePlanung: (modul: string, p: Planung) => Promise<boolean>;
  speichereEinstellungen: (e: Einstellungen) => Promise<void>;
  speichereLinks: (modul: string, links: KursLink[]) => Promise<void>;
  ankiOeffnen: (modul: string) => Promise<void>;
  /** true, wenn der Lauf gestartet wurde */
  starteLauf: (modul: string, auftrag: Auftrag, anweisung?: string) => Promise<boolean>;
  stoppeLauf: (modul: string) => Promise<void>;
  fortsetzeLauf: (modul: string) => Promise<void>;
  verwerfeLauf: (modul: string) => Promise<void>;
  oeffneIn: (modul: string, pfad: string | undefined, mit: "vorschau" | "standard" | "finder") => Promise<void>;
  viewer: ViewerEintrag[] | null;
  viewerIndex: number;
  zeige: (eintraege: ViewerEintrag[], index?: number) => void;
  /** Eintrag als zusätzlichen Tab in die offene Vorschau (z. B. Formelblatt neben Aufgabe/Lösung) */
  zeigeDazu: (eintrag: ViewerEintrag) => void;
  setzeFormelblatt: (modul: string, pfad: string | null) => Promise<void>;
  setViewerIndex: (i: number) => void;
  schliesseViewer: () => void;
  toast: (text: string, ton?: "ok" | "fehler", aktion?: Toast["aktion"]) => void;
  toasts: Toast[];
  neuLaden: () => Promise<void>;
}

const Ctx = createContext<StoreWert | null>(null);
export const useStore = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("StoreProvider fehlt");
  return c;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [zustand, setZustand] = useState<AppZustand | null>(null);
  const [laeufe, setLaeufe] = useState<Lauf[]>([]);
  const [verbunden, setVerbunden] = useState(false);
  const [ladefehler, setLadefehler] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerEintrag[] | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ausstehend = useRef(0);

  const neuLaden = useCallback(async () => {
    try {
      const roh = await api<AppZustand>("/api/zustand");
      const z: AppZustand = {
        ...roh,
        einstellungen: roh.einstellungen ?? STANDARD_EINSTELLUNGEN(),
        claude: roh.claude ?? { verfuegbar: false },
        laeufe: roh.laeufe ?? [],
        module: roh.module.map((m) => ({ ...m, planung: m.planung ?? null, materialDateien: m.materialDateien ?? 0, materialPfade: m.materialPfade ?? [], inventar: m.inventar ?? null, links: m.links ?? [], formelblatt: m.formelblatt ?? null, materialInfo: m.materialInfo ?? [], materialGleich: m.materialGleich ?? [], planBasis: m.planBasis ?? null })),
      };
      if (ausstehend.current === 0) setZustand(z);
      setLaeufe(z.laeufe ?? []);
      setLadefehler(null);
    } catch (e: any) {
      setLadefehler(e.message);
    }
  }, []);

  useEffect(() => {
    neuLaden();
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout>;
    const verbinde = () => {
      es = new EventSource("/api/events");
      es.addEventListener("zustand", () => {
        setVerbunden(true);
        neuLaden();
      });
      es.addEventListener("laeufe", (ev) => {
        try {
          setLaeufe(JSON.parse((ev as MessageEvent).data));
        } catch {
          /* egal */
        }
      });
      es.onerror = () => {
        setVerbunden(false);
        es?.close();
        retry = setTimeout(verbinde, 2000);
      };
    };
    verbinde();
    const sichtbar = () => document.visibilityState === "visible" && neuLaden();
    document.addEventListener("visibilitychange", sichtbar);
    return () => {
      es?.close();
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", sichtbar);
    };
  }, [neuLaden]);

  const toast = useCallback((text: string, ton: "ok" | "fehler" = "ok", aktion?: Toast["aktion"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, ton, aktion }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), aktion ? 6000 : ton === "fehler" ? 8000 : 3000);
  }, []);

  const mitSchreiben = useCallback(
    async (fn: () => Promise<void>): Promise<boolean> => {
      ausstehend.current++;
      try {
        await fn();
        return true;
      } catch (e: any) {
        toast(`Nicht gespeichert: ${e.message}`, "fehler");
        return false;
      } finally {
        ausstehend.current--;
        if (ausstehend.current === 0) neuLaden();
      }
    },
    [neuLaden, toast],
  );

  const aendereModul = (modul: string, f: (m: ModulZustand) => ModulZustand) =>
    setZustand((z) => (z ? { ...z, module: z.module.map((m) => (m.id === modul ? f(m) : m)) } : z));

  const fortschrittRef = useRef<StoreWert["fortschritt"]>(async () => {});
  const fortschritt = useCallback<StoreWert["fortschritt"]>(
    async (modul, ops, rueckgaengig) => {
      aendereModul(modul, (m) => {
        const f = structuredClone(m.fortschritt);
        try {
          for (const op of ops) wendeOpAn(f, op);
        } catch {
          return m;
        }
        return { ...m, fortschritt: f };
      });
      await mitSchreiben(async () => {
        await api("/api/fortschritt", { modul, ops });
        if (rueckgaengig) toast("Verschoben", "ok", { label: "Rückgängig", fn: () => fortschrittRef.current(modul, rueckgaengig) });
      });
    },
    [mitSchreiben, toast],
  );
  fortschrittRef.current = fortschritt;

  const modul = useCallback((id: string) => zustand?.module.find((m) => m.id === id), [zustand]);

  const wert = useMemo<StoreWert>(
    () => ({
      zustand,
      verbunden,
      ladefehler,
      laeufe,
      modul,
      fortschritt,
      setzeStatus: (m, key, status, extra) => fortschritt(m, [{ op: "aufgabe", key, status, ...extra }]),
      verschiebe: (m, key, von, nach) => {
        const alt = zustand?.module.find((x) => x.id === m)?.fortschritt.verschiebungen[key];
        const zurueck = alt ? { op: "verschieben" as const, key, von: alt.von, nach: alt.nach } : { op: "verschieben" as const, key, von, nach: null };
        return fortschritt(m, [{ op: "verschieben", key, von, nach }], [zurueck]);
      },
      setzeStufe: (m, id, stufe) => fortschritt(m, [{ op: "thema", id, stufe }]),
      speicherePlanung: async (m, p) => {
        aendereModul(m, (x) => ({ ...x, planung: p }));
        return mitSchreiben(async () => {
          await api("/api/planung", { modul: m, planung: p });
        });
      },
      speichereEinstellungen: async (e) => {
        setZustand((z) => (z ? { ...z, einstellungen: e } : z));
        await mitSchreiben(async () => {
          await api("/api/einstellungen", { einstellungen: e });
        });
      },
      setzeFormelblatt: async (m, pfad) => {
        aendereModul(m, (x) => ({ ...x, formelblatt: pfad ? { pfad, quelle: "festgelegt" } : x.formelblatt?.quelle === "erkannt" ? x.formelblatt : null }));
        await mitSchreiben(async () => {
          await api("/api/links", { modul: m, formelblatt: pfad });
        });
      },
      speichereLinks: async (m, links) => {
        aendereModul(m, (x) => ({ ...x, links }));
        await mitSchreiben(async () => {
          await api("/api/links", { modul: m, links });
        });
      },
      ankiOeffnen: async (m) => {
        try {
          await api("/api/anki-oeffnen", { modul: m });
          toast("Anki geöffnet – Import im Dialog bestätigen");
        } catch (e: any) {
          toast(e.message, "fehler");
        }
      },
      starteLauf: async (m, auftrag, anweisung) => {
        try {
          const r = await api<{ lauf: Lauf }>("/api/claude/start", { modul: m, auftrag, ...(anweisung?.trim() ? { anweisung: anweisung.trim() } : {}) });
          setLaeufe((l) => [...l.filter((x) => x.modul !== m), r.lauf]);
          return true;
        } catch (e: any) {
          toast(e.message, "fehler");
          return false;
        }
      },
      stoppeLauf: async (m) => {
        await api("/api/claude/stopp", { modul: m }).catch((e) => toast(e.message, "fehler"));
      },
      fortsetzeLauf: async (m) => {
        try {
          const r = await api<{ lauf: Lauf }>("/api/claude/fortsetzen", { modul: m });
          setLaeufe((l) => [...l.filter((x) => x.modul !== m), r.lauf]);
        } catch (e: any) {
          toast(e.message, "fehler");
        }
      },
      verwerfeLauf: async (m) => {
        await api("/api/claude/verwerfen", { modul: m }).catch((e) => toast(e.message, "fehler"));
      },
      oeffneIn: async (m, pfad, mit) => {
        try {
          await api("/api/oeffnen", { modul: m, pfad, mit });
        } catch (e: any) {
          toast(e.message, "fehler");
        }
      },
      viewer,
      viewerIndex,
      zeige: (e, i = 0) => {
        setViewer(e);
        setViewerIndex(i);
      },
      zeigeDazu: (e) => {
        // Als weiteren Tab an die offene Vorschau hängen (bleibt geladen), sonst neu öffnen
        if (!viewer?.length) {
          setViewer([e]);
          setViewerIndex(0);
          return;
        }
        const i = viewer.findIndex((v) => v.modul === e.modul && v.pfad === e.pfad);
        if (i !== -1) return setViewerIndex(i);
        setViewer([...viewer, e]);
        setViewerIndex(viewer.length);
      },
      setViewerIndex,
      schliesseViewer: () => setViewer(null),
      toast,
      toasts,
      neuLaden,
    }),
    [zustand, verbunden, ladefehler, laeufe, modul, fortschritt, mitSchreiben, viewer, viewerIndex, toast, toasts, neuLaden],
  );
  return <Ctx.Provider value={wert}>{children}</Ctx.Provider>;
}

/** Lädt einen Ordner (per Drag-and-drop oder Auswahl) nach Module/<modul>/Material/ hoch. */
export async function dateienHochladen(modul: string, dateien: { pfad: string; datei: File }[], fortschritt?: (fertig: number, gesamt: number) => void) {
  let fertig = 0;
  const fehler: string[] = [];
  const queue = [...dateien];
  const arbeiter = async () => {
    for (let x = queue.shift(); x; x = queue.shift()) {
      try {
        const r = await fetch(`/api/hochladen?modul=${encodeURIComponent(modul)}&pfad=${encodeURIComponent(x.pfad)}`, { method: "PUT", body: x.datei });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).fehler ?? `HTTP ${r.status}`);
      } catch (e: any) {
        fehler.push(`${x.pfad}: ${e.message}`);
      }
      fortschritt?.(++fertig, dateien.length);
    }
  };
  await Promise.all([arbeiter(), arbeiter(), arbeiter()]);
  return fehler;
}

/* ---------- Mini-Router (Hash) ---------- */

export type Route =
  | { name: "heute" }
  | { name: "einstellungen" }
  | { name: "druck"; id: string; pfad?: string }
  | { name: "modul"; id: string; tab: string; plan?: string };

export function parseHash(h: string): Route {
  const teile = h.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  if (teile[0] === "einstellungen") return { name: "einstellungen" };
  if (teile[0] === "druck" && teile[1]) return { name: "druck", id: teile[1], pfad: teile.slice(2).join("/") || undefined };
  if (teile[0] === "modul" && teile[1]) return { name: "modul", id: teile[1], tab: teile[2] ?? "plan", plan: teile[3] };
  return { name: "heute" };
}
export function hrefFuer(r: Route): string {
  if (r.name === "einstellungen") return "#/einstellungen";
  if (r.name === "druck") return `#/druck/${encodeURIComponent(r.id)}${r.pfad ? "/" + r.pfad.split("/").map(encodeURIComponent).join("/") : ""}`;
  if (r.name === "modul") return `#/modul/${encodeURIComponent(r.id)}/${r.tab}${r.plan ? "/" + encodeURIComponent(r.plan) : ""}`;
  return "#/";
}
export function useRoute(): Route {
  const [r, setR] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const f = () => setR(parseHash(location.hash));
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return r;
}
