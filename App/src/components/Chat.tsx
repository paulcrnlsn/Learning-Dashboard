import { useEffect, useRef, useState } from "react";
import { RotateCcw, Send, Settings2 } from "lucide-react";
import { api, SERVER_WEG, type ViewerEintrag } from "../store";
import { Markdown } from "./Markdown";
import { eingabeKlasse } from "./ui";

interface ChatStand {
  nachrichten: { von: "ich" | "gpt" | "fehler"; text: string }[];
  thread?: string;
  laeuft: boolean;
}
// Ein Chat pro Aufgabe (Schlüssel = Modul + erste Datei), im Browser gemerkt, damit er Neuladen und Neustart übersteht.
// shortcut: liegt im localStorage dieses Browsers (die letzten 50 Chats), nicht im Modulordner – dorthin verlegen, wenn Chats zwischen Browsern oder Rechnern geteilt werden sollen
const CHATS_KEY = "lerndashboard.chats";
const chats = new Map<string, ChatStand>(
  (() => {
    try {
      return JSON.parse(localStorage.getItem(CHATS_KEY) ?? "[]");
    } catch {
      return [];
    }
  })(),
);
function merkeChats() {
  const alle = [...chats].filter(([, c]) => c.nachrichten.length).map(([k, c]) => [k, { ...c, laeuft: false }]);
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(alle.slice(-50)));
  } catch {
    /* Speicher voll oder privates Fenster – dann eben nur bis zum Neuladen */
  }
}

/* ---------- Schnelleinstellungen: Weg, Modell, Fast Mode – pro Browser gemerkt; der API-Key liegt nur auf dem Server ---------- */
interface Wahl {
  weg: "cli" | "api";
  modell: string;
  schnell: boolean;
}
const WAHL_KEY = "lerndashboard.chat";
function gemerkteWahl(): Wahl {
  const standard: Wahl = { weg: "cli", modell: "", schnell: true };
  try {
    return { ...standard, ...JSON.parse(localStorage.getItem(WAHL_KEY) ?? "{}") };
  } catch {
    return standard;
  }
}

/** Liest die Antwort der API Zeile für Zeile ({delta} je Textstück, am Ende {thread} oder {fehler}) */
async function stream(body: unknown, zeile: (z: { delta?: string; thread?: string; fehler?: string }) => void) {
  const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {
    throw new Error(SERVER_WEG);
  });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).fehler ?? `HTTP ${res.status}`);
  const leser = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { value, done } = await leser.read();
    const zeilen = (rest + (value ?? "")).split("\n");
    rest = done ? "" : (zeilen.pop() ?? "");
    for (const z of zeilen) if (z) zeile(JSON.parse(z));
    if (done) return;
  }
}

/** Chat zu den offenen Dateien: über Codex bzw. Claude Code (Abo) oder live über die OpenAI-API (eigener Key). */
export function Chat({ dateien }: { dateien: ViewerEintrag[] }) {
  const key = `${dateien[0].modul}|${dateien[0].pfad}`;
  if (!chats.has(key)) chats.set(key, { nachrichten: [], laeuft: false });
  const c = chats.get(key)!;
  const [text, setText] = useState("");
  const [, neu] = useState(0);
  const [wahl, setWahlRoh] = useState(gemerkteWahl);
  const [offen, setOffen] = useState(false);
  const setWahl = (w: Partial<Wahl>) => {
    const n = { ...wahl, ...w };
    setWahlRoh(n);
    try {
      localStorage.setItem(WAHL_KEY, JSON.stringify(n));
    } catch {
      /* privates Fenster – dann eben nicht gemerkt */
    }
  };
  const ende = useRef<HTMLDivElement>(null);
  const letzte = c.nachrichten[c.nachrichten.length - 1];
  useEffect(() => {
    ende.current?.scrollIntoView({ block: "end" }); // in Klammern: neuere Browser geben ein Promise zurück, das React sonst als Aufräumfunktion aufruft
  }, [c.nachrichten.length, c.laeuft, letzte?.text.length]);

  const senden = async () => {
    const frage = text.trim();
    if (!frage || c.laeuft) return;
    setText("");
    const perApi = wahl.weg === "api";
    // Nach einem Wechsel des Wegs passt die alte Unterhaltung nicht mehr: neu beginnen und den Verlauf als Text mitgeben
    const thread = c.thread && c.thread.startsWith("api:") === perApi ? c.thread : undefined;
    const verlauf = thread ? undefined : c.nachrichten.filter((n) => n.von !== "fehler");
    const anfrage = { modul: dateien[0].modul, dateien: dateien.map(({ pfad, label, seite }) => ({ pfad, label, seite })), frage, thread, verlauf };
    c.nachrichten.push({ von: "ich", text: frage });
    c.laeuft = true;
    neu((n) => n + 1);
    try {
      if (perApi) {
        const antwort: ChatStand["nachrichten"][number] = { von: "gpt", text: "" };
        await stream({ ...anfrage, weg: "api", modell: wahl.modell, schnell: wahl.schnell }, (z) => {
          if (z.fehler) throw new Error(z.fehler);
          if (z.thread) c.thread = z.thread;
          if (z.delta) {
            if (!antwort.text) c.nachrichten.push(antwort);
            antwort.text += z.delta;
            neu((n) => n + 1);
          }
        });
      } else {
        const r = await api<{ antwort: string; thread: string }>("/api/chat", anfrage);
        c.thread = r.thread;
        c.nachrichten.push({ von: "gpt", text: r.antwort });
      }
    } catch (e) {
      c.nachrichten.push({ von: "fehler", text: (e as Error).message });
    }
    c.laeuft = false;
    merkeChats();
    neu((n) => n + 1);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-6 py-6 md:px-10" aria-live="polite">
        {c.nachrichten.length === 0 ? (
          <p className="text-sm text-text-3">
            Stell eine Frage zu {dateien.map((d) => d.label ?? d.pfad.split("/").pop()).join(" und ")} – die Dateien werden automatisch mitgegeben. Über das Zahnrad wählst du, wer antwortet: ChatGPT über Codex (ohne Codex: Claude
            Code) oder live über die OpenAI-API mit eigenem Key.
          </p>
        ) : null}
        {c.nachrichten.map((n, i) =>
          n.von === "ich" ? (
            <div key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl bg-accent-soft px-3.5 py-2 text-sm">{n.text}</div>
          ) : n.von === "fehler" ? (
            <div key={i} className="text-sm text-bad" role="alert">{n.text}</div>
          ) : (
            <Markdown key={i} text={n.text} modul={dateien[0].modul} basisPfad={dateien[0].pfad} />
          ),
        )}
        {c.laeuft && letzte?.von !== "gpt" ? <p className="animate-pulse text-sm text-text-3">Denkt nach …</p> : null}
        <div ref={ende} />
      </div>
      <form
        className="relative flex shrink-0 items-end gap-2 border-t border-line px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          senden();
        }}
      >
        {offen ? <Einstellungen wahl={wahl} setWahl={setWahl} /> : null}
        {c.nachrichten.length && !c.laeuft ? (
          <button
            type="button"
            className="inline-flex h-9 items-center rounded-lg px-2.5 text-text-2 hover:bg-hover hover:text-text"
            title="Neuen Chat beginnen"
            aria-label="Neuen Chat beginnen"
            onClick={() => {
              chats.delete(key);
              merkeChats();
              neu((n) => n + 1);
            }}
          >
            <RotateCcw size={16} />
          </button>
        ) : null}
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Eingabe sendet, Umschalt+Eingabe macht eine neue Zeile
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              senden();
            }
          }}
          rows={2}
          aria-label="Nachricht"
          placeholder="z. B. „Erklär mir den Lösungsweg von Aufgabe 2 Schritt für Schritt“"
          className={`${eingabeKlasse} h-auto min-h-[4.5rem] flex-1 resize-none py-2 leading-relaxed`}
        />
        <div className="flex flex-col items-stretch gap-1">
          <button
            type="button"
            aria-expanded={offen}
            onClick={() => setOffen(!offen)}
            title="Chat-Einstellungen: Weg, Modell, Fast Mode, API-Key"
            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs hover:bg-hover hover:text-text ${offen ? "bg-hover text-text" : "text-text-2"}`}
          >
            <Settings2 size={14} /> {wahl.weg === "api" ? "API" : "Codex"}
          </button>
          <button type="submit" disabled={!text.trim() || c.laeuft} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-on-accent disabled:opacity-50">
            <Send size={15} /> Senden
          </button>
        </div>
      </form>
    </div>
  );
}

function Einstellungen({ wahl, setWahl }: { wahl: Wahl; setWahl: (w: Partial<Wahl>) => void }) {
  const [info, setInfo] = useState<{ hinterlegt: boolean; modelle: string[] } | null>(null);
  const [keyText, setKeyText] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    api("/api/chat/key").then(setInfo, (e) => setFehler(e.message));
  }, []);
  const speichern = (key: string) =>
    api<{ hinterlegt: boolean }>("/api/chat/key", { key }).then(
      (r) => {
        setInfo((i) => i && { ...i, hinterlegt: r.hinterlegt });
        setKeyText("");
        setFehler(null);
      },
      (e) => setFehler(e.message),
    );
  const wegKnopf = (weg: Wahl["weg"], titel: string, unter: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={wahl.weg === weg}
      onClick={() => setWahl({ weg })}
      className={`flex-1 rounded-lg border px-3 py-2 text-left ${wahl.weg === weg ? "border-accent bg-accent-soft" : "border-line-2 hover:bg-hover"}`}
    >
      <div className="text-sm font-medium">{titel}</div>
      <div className="text-xs text-text-3">{unter}</div>
    </button>
  );
  return (
    <div className="absolute bottom-full right-4 z-10 mb-2 w-[min(26rem,calc(100%-2rem))] space-y-3 rounded-xl border border-line-2 bg-panel p-4 shadow-2xl" role="group" aria-label="Chat-Einstellungen">
      <div className="flex gap-2" role="radiogroup" aria-label="Wer antwortet">
        {wegKnopf("cli", "Codex / Claude", "über dein Abo, Antwort am Stück")}
        {wegKnopf("api", "OpenAI-API", "eigener Key, Antwort live")}
      </div>
      {wahl.weg === "api" ? (
        <>
          <div className="flex items-center gap-3">
            <label className="flex flex-1 items-center gap-2 text-sm">
              Modell
              <select value={wahl.modell || info?.modelle[0] || ""} onChange={(e) => setWahl({ modell: e.target.value })} className={`${eingabeKlasse} min-w-0 flex-1`}>
                {(info?.modelle ?? []).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm" title="Schnellere Antworten (OpenAI „Fast mode“), dafür teurer pro Anfrage">
              <input type="checkbox" checked={wahl.schnell} onChange={(e) => setWahl({ schnell: e.target.checked })} /> Fast Mode
            </label>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="chat-api-key" className="text-sm">
              API-Key {info?.hinterlegt ? <span className="text-ok">– hinterlegt</span> : <span className="text-text-3">– noch keiner hinterlegt</span>}
            </label>
            <div className="flex gap-2">
              <input
                id="chat-api-key"
                type="password"
                autoComplete="off"
                value={keyText}
                onChange={(e) => setKeyText(e.target.value)}
                onKeyDown={(e) => {
                  // sonst sendet Enter die Chat-Nachricht ab
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (keyText.trim()) speichern(keyText.trim());
                  }
                }}
                placeholder={info?.hinterlegt ? "neuen Key eintragen, um ihn zu ersetzen" : "sk-…"}
                className={`${eingabeKlasse} min-w-0 flex-1`}
              />
              <button type="button" disabled={!keyText.trim()} onClick={() => speichern(keyText.trim())} className="h-9 rounded-lg border border-line-2 px-3 text-sm hover:bg-hover disabled:opacity-50">
                Speichern
              </button>
              {info?.hinterlegt ? (
                <button type="button" onClick={() => speichern("")} className="h-9 rounded-lg border border-line-2 px-3 text-sm text-bad hover:bg-hover">
                  Entfernen
                </button>
              ) : null}
            </div>
            <p className="text-xs text-text-3">Der Key wird nur auf diesem Rechner gespeichert (Datei .openai-key im Lerndashboard-Ordner) und nie wieder angezeigt.</p>
          </div>
        </>
      ) : null}
      {fehler ? <p className="text-sm text-bad" role="alert">{fehler}</p> : null}
    </div>
  );
}
