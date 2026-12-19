import { useEffect, useRef, useState } from "react";
import { RotateCcw, Send } from "lucide-react";
import { api, type ViewerEintrag } from "../store";
import { Markdown } from "./Markdown";
import { eingabeKlasse } from "./ui";

interface ChatStand {
  nachrichten: { von: "ich" | "gpt" | "fehler"; text: string }[];
  thread?: string;
  laeuft: boolean;
}
// Überlebt das Schließen der Vorschau (bis zum Neuladen der Seite); Schlüssel = Modul + erste Datei
const chats = new Map<string, ChatStand>();

/** Chat mit ChatGPT (Codex-CLI auf dem Server) bzw. ersatzweise Claude Code; die offenen Dateien sind der Kontext. */
export function Chat({ dateien }: { dateien: ViewerEintrag[] }) {
  const key = `${dateien[0].modul}|${dateien[0].pfad}`;
  if (!chats.has(key)) chats.set(key, { nachrichten: [], laeuft: false });
  const c = chats.get(key)!;
  const [text, setText] = useState("");
  const [, neu] = useState(0);
  const ende = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ende.current?.scrollIntoView({ block: "end" }); // in Klammern: neuere Browser geben ein Promise zurück, das React sonst als Aufräumfunktion aufruft
  }, [c.nachrichten.length, c.laeuft]);

  const senden = async () => {
    const frage = text.trim();
    if (!frage || c.laeuft) return;
    setText("");
    c.nachrichten.push({ von: "ich", text: frage });
    c.laeuft = true;
    neu((n) => n + 1);
    try {
      const r = await api<{ antwort: string; thread: string }>("/api/chat", { modul: dateien[0].modul, dateien: dateien.map(({ pfad, label }) => ({ pfad, label })), frage, thread: c.thread });
      c.thread = r.thread;
      c.nachrichten.push({ von: "gpt", text: r.antwort });
    } catch (e) {
      c.nachrichten.push({ von: "fehler", text: (e as Error).message });
    }
    c.laeuft = false;
    neu((n) => n + 1);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-6 py-6 md:px-10" aria-live="polite">
        {c.nachrichten.length === 0 ? (
          <p className="text-sm text-text-3">
            Stell eine Frage zu {dateien.map((d) => d.label ?? d.pfad.split("/").pop()).join(" und ")} – die Dateien werden automatisch mitgegeben. Es antwortet ChatGPT (über Codex) oder, wenn Codex nicht installiert ist, Claude Code.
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
        {c.laeuft ? <p className="animate-pulse text-sm text-text-3">Denkt nach …</p> : null}
        <div ref={ende} />
      </div>
      <form
        className="flex shrink-0 items-end gap-2 border-t border-line px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          senden();
        }}
      >
        {c.nachrichten.length && !c.laeuft ? (
          <button
            type="button"
            className="inline-flex h-9 items-center rounded-lg px-2.5 text-text-2 hover:bg-hover hover:text-text"
            title="Neuen Chat beginnen"
            aria-label="Neuen Chat beginnen"
            onClick={() => {
              chats.delete(key);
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
          className={`${eingabeKlasse} h-auto min-h-[3.5rem] flex-1 resize-none py-2 leading-relaxed`}
        />
        <button type="submit" disabled={!text.trim() || c.laeuft} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-on-accent disabled:opacity-50">
          <Send size={15} /> Senden
        </button>
      </form>
    </div>
  );
}
