import { useEffect, useState } from "react";
import { ChevronRight, FolderOpen, ListTodo, Moon, Plus, Settings, Sun } from "lucide-react";
import { VERSION } from "../shared/version";
import { Fehlergrenze } from "./components/Fehlergrenze";
import { api, hrefFuer, useRoute, useStore } from "./store";
import { isoHeute, modulFarbe, tageZwischen } from "../shared/logik";
import { Viewer } from "./components/Viewer";
import { Toasts } from "./components/Overlays";
import { OrdnerDrop } from "./components/OrdnerDrop";
import { ToDo } from "./views/ToDo";
import { Druck } from "./views/Druck";
import { ModulAnsicht } from "./views/Modul";
import { EinstellungenAnsicht } from "./views/Einstellungen";
import { termineVon } from "./workflow";

export function App() {
  const route = useRoute();
  const { zustand, ladefehler } = useStore();

  if (ladefehler && !zustand)
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="max-w-md rounded-2xl border border-line bg-panel p-6">
          <h1 className="text-lg font-semibold">Server nicht erreichbar</h1>
          <p className="mt-2 text-sm text-text-2">
            Starte das Dashboard per Doppelklick auf <b className="text-text">Lerndashboard starten.command</b> oder im Terminal mit{" "}
            <code className="rounded bg-panel-2 px-1">node App/dist/lerndashboard.mjs</code>.
          </p>
          <p className="mt-2 text-sm text-bad">{ladefehler}</p>
        </div>
      </div>
    );

  if (route.name === "druck")
    return (
      <Fehlergrenze>
        <Druck id={route.id} pfad={route.pfad} />
      </Fehlergrenze>
    );

  // Server neuer als die geladene Oberfläche (nach einem Update): einfach neu laden
  if (zustand && zustand.version && neuer(zustand.version, VERSION) && einmalNeuLaden(zustand.version)) return null;
  if (zustand && zustand.version !== VERSION)
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="max-w-md rounded-2xl border border-line bg-panel p-6">
          <h1 className="text-lg font-semibold">Server veraltet</h1>
          <p className="mt-2 text-sm text-text-2">
            Im Hintergrund läuft {zustand.version ? `Version ${zustand.version}` : "eine ältere Version"}, die Oberfläche ist Version {VERSION}. Führe{" "}
            <b className="text-text">Lerndashboard starten.command</b> aus – es beendet die alte Version und startet die neue.
          </p>
          <NeustartKnopf />
        </div>
      </div>
    );

  return (
    <div className="flex min-h-screen">
      <Fehlergrenze>
        <Seitenleiste />
      </Fehlergrenze>
      <main className="min-w-0 flex-1 px-4 pb-24 pt-6 sm:px-8 lg:px-12">
        <MobilNav />
        <Fehlergrenze schluessel={location.hash}>
        {!zustand ? (
          <div className="text-text-3">Lädt …</div>
        ) : route.name === "einstellungen" ? (
          <EinstellungenAnsicht />
        ) : route.name === "modul" ? (
          <ModulAnsicht id={route.id} tab={route.tab} planId={route.plan} />
        ) : (
          <ToDo />
        )}
        </Fehlergrenze>
      </main>
      <Fehlergrenze>
        <Viewer />
      </Fehlergrenze>
      <Toasts />
    </div>
  );
}

function MobilNav() {
  const route = useRoute();
  const { zustand } = useStore();
  const k = (aktiv: boolean) => `shrink-0 rounded-lg px-2.5 py-1 text-sm ${aktiv ? "bg-hover text-text" : "text-text-2"}`;
  return (
    <nav className="-mx-4 -mt-6 mb-6 flex gap-1 overflow-x-auto border-b border-line bg-panel px-3 py-2 md:hidden">
      <a href="#/" className={k(route.name === "heute")}>ToDo</a>
      {zustand?.module.filter((m) => !m.fortschritt.abgeschlossen).map((m) => (
        <a key={m.id} href={hrefFuer({ name: "modul", id: m.id, tab: "plan" })} className={k(route.name === "modul" && route.id === m.id)}>
          {m.modul?.titel ?? m.id}
        </a>
      ))}
    </nav>
  );
}

function Seitenleiste() {
  const route = useRoute();
  const { zustand, verbunden, laeufe, toast } = useStore();
  const [neu, setNeu] = useState(false);
  const [hell, setHell] = useState(() => {
    try {
      return localStorage.getItem("ld-theme") === "light";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (hell) document.documentElement.setAttribute("data-theme", "light");
    else document.documentElement.removeAttribute("data-theme");
    try {
      localStorage.setItem("ld-theme", hell ? "light" : "dark");
    } catch {
      /* egal */
    }
  }, [hell]);
  const heute = isoHeute();
  const nav = (aktiv: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[0.9rem] transition-colors ${aktiv ? "bg-hover text-text" : "text-text-2 hover:bg-hover/60 hover:text-text"}`;

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-panel px-3 py-4 md:flex">
      <a href="#/" className="mb-6 flex items-center gap-2.5 px-2.5">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="6" fill="var(--accent)" />
          <path d="M7 12.5l3.2 3.2L17 9" stroke="var(--on-accent)" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[0.95rem] font-semibold tracking-tight">Lerndashboard</span>
      </a>
      <nav className="flex flex-col gap-0.5">
        <a href="#/" className={nav(route.name === "heute")}>
          <ListTodo size={16} strokeWidth={1.8} /> ToDo
        </a>
      </nav>

      <div className="mb-1 mt-7 flex items-center justify-between px-2.5">
        <span className="text-xs font-medium text-text-3">Module</span>
        <span className="flex items-center">
          {zustand?.plattform === "darwin" ? (
            <button onClick={() => api("/api/module-oeffnen", {}).catch((e) => toast(e.message, "fehler"))} title="Ordner Module im Finder öffnen" aria-label="Ordner Module im Finder öffnen" className="rounded-md p-1 text-text-3 hover:bg-hover hover:text-text">
              <FolderOpen size={15} />
            </button>
          ) : null}
          <button onClick={() => setNeu((n) => !n)} title="Modul hinzufügen" aria-label="Modul hinzufügen" className="rounded-md p-1 text-text-3 hover:bg-hover hover:text-text">
            <Plus size={15} />
          </button>
        </span>
      </div>
      {neu ? (
        <div className="mb-2">
          <OrdnerDrop
            kompakt
            onFertig={(id) => {
              setNeu(false);
              location.hash = hrefFuer({ name: "modul", id, tab: "planung" });
            }}
          >
            Ordner hierher ziehen
          </OrdnerDrop>
        </div>
      ) : null}
      <nav className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
        {zustand?.module.map((m, i) => {
          if (m.fortschritt.abgeschlossen) return null;
          const termine = termineVon(m).filter((t) => t.datum >= heute).sort((a, b) => a.datum.localeCompare(b.datum));
          const laeuft = laeufe.some((l) => l.modul === m.id && l.status === "laeuft");
          return (
            <a key={m.id} href={hrefFuer({ name: "modul", id: m.id, tab: "plan" })} className={nav(route.name === "modul" && route.id === m.id)}>
              <span className={`h-2 w-2 shrink-0 rounded-full ${laeuft ? "animate-pulse" : ""}`} style={{ background: modulFarbe(m, i) }} />
              <span className="min-w-0 flex-1 truncate">{m.modul?.titel ?? m.id}</span>
              {termine[0] ? <span className="tabular text-xs text-text-3">{tageZwischen(heute, termine[0].datum)} T</span> : null}
            </a>
          );
        })}
        {zustand?.module.some((m) => m.fortschritt.abgeschlossen) ? (
          <details className="mt-3 group">
            <summary className="flex cursor-pointer list-none items-center gap-1 px-2.5 py-1 text-xs font-medium text-text-3 hover:text-text">
              <ChevronRight size={12} className="transition-transform group-open:rotate-90" /> Abgeschlossen
            </summary>
            {zustand.module.map((m, i) =>
              m.fortschritt.abgeschlossen ? (
                <a key={m.id} href={hrefFuer({ name: "modul", id: m.id, tab: "plan" })} className={nav(route.name === "modul" && route.id === m.id)}>
                  <span className="h-2 w-2 shrink-0 rounded-full opacity-50" style={{ background: modulFarbe(m, i) }} />
                  <span className="min-w-0 flex-1 truncate text-text-3">{m.modul?.titel ?? m.id}</span>
                </a>
              ) : null,
            )}
          </details>
        ) : null}
        {zustand && !zustand.module.length && !neu ? (
          <button onClick={() => setNeu(true)} className="px-2.5 text-left text-sm text-text-3 hover:text-text">
            Noch keine Module. Ordner hinzufügen
          </button>
        ) : null}
      </nav>

      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
        <a href="#/einstellungen" className={`${nav(route.name === "einstellungen")} flex-1`}>
          <Settings size={16} strokeWidth={1.8} /> Einstellungen
        </a>
        <button onClick={() => setHell((h) => !h)} className="rounded-md p-1.5 text-text-3 hover:bg-hover hover:text-text" title={hell ? "Dunkel" : "Hell"} aria-label="Darstellung wechseln">
          {hell ? <Moon size={15} /> : <Sun size={15} />}
        </button>
      </div>
      <div className="mt-2 flex items-center gap-1.5 px-2.5 text-[0.72rem] text-text-3" title={verbunden ? "Mit dem Ordner synchronisiert" : "Keine Live-Verbindung"}>
        <span className={`h-1.5 w-1.5 rounded-full ${verbunden ? "bg-ok" : "bg-warn"}`} />
        {verbunden ? "Synchron mit Ordner" : "Verbinde …"}
      </div>
    </aside>
  );
}

/** Startet den Hintergrunddienst neu (ab 2.6) und lädt, sobald die neue Version antwortet. */
function NeustartKnopf() {
  const [status, setStatus] = useState<"bereit" | "laeuft" | "fehler">("bereit");
  const [meldung, setMeldung] = useState("");
  const starten = async () => {
    setStatus("laeuft");
    try {
      await api("/api/neustart", {});
    } catch (e: any) {
      setStatus("fehler");
      setMeldung(/unbekannter Endpunkt/.test(e.message) ? "Die laufende Version kann sich noch nicht selbst neu starten – bitte einmal „Lerndashboard starten.command“ ausführen." : e.message);
      return;
    }
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const v = await fetch("/api/version", { cache: "no-store" }).then((r) => r.json());
        if (v.version === VERSION) return location.reload();
      } catch {
        /* Server startet gerade */
      }
    }
    setStatus("fehler");
    setMeldung("Der Server ist nicht wieder hochgekommen. Bitte „Lerndashboard starten.command“ ausführen.");
  };
  return (
    <div className="mt-4">
      <div className="flex gap-2">
        <button onClick={starten} disabled={status === "laeuft"} className="h-9 rounded-lg bg-accent px-3.5 text-sm font-medium text-on-accent disabled:opacity-50">
          {status === "laeuft" ? "Startet neu …" : "Jetzt neu starten"}
        </button>
        <button onClick={() => location.reload()} className="h-9 rounded-lg px-3.5 text-sm text-text-2 hover:bg-hover hover:text-text">
          Neu laden
        </button>
      </div>
      {status === "fehler" ? <p className="mt-2 text-[0.82rem] text-bad">{meldung}</p> : null}
    </div>
  );
}

const neuer = (a: string, b: string) => {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

/** Höchstens zweimal je Version automatisch neu laden – verhindert eine Schleife, falls die Dateien noch alt sind */
function einmalNeuLaden(version: string): boolean {
  try {
    const k = `lerndashboard.reload.${version}`;
    const n = Number(sessionStorage.getItem(k) ?? 0);
    if (n >= 2) return false;
    sessionStorage.setItem(k, String(n + 1));
  } catch {
    return false;
  }
  location.reload();
  return true;
}
