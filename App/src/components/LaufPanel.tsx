import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, CircleDot, Loader2, PauseCircle, Play, Square, TriangleAlert, MessageSquareText } from "lucide-react";
import type { Lauf } from "../../shared/types";
import { useStore } from "../store";
import { Knopf } from "./ui";

const AUFTRAG = { vorbereiten: "Analyse", planen: "Lernplan", aktualisieren: "Plan-Update" };

export function LaufPanel({ lauf }: { lauf: Lauf }) {
  const { stoppeLauf, fortsetzeLauf, verwerfeLauf, zustand } = useStore();
  const abo = ["claude.ai", "oauth_token"].includes(zustand?.claude.anmeldung ?? "");
  const [jetzt, setJetzt] = useState(Date.now());
  const liste = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (lauf.status !== "laeuft") return;
    const i = setInterval(() => setJetzt(Date.now()), 1000);
    return () => clearInterval(i);
  }, [lauf.status]);
  useEffect(() => {
    liste.current?.scrollTo({ top: liste.current.scrollHeight });
  }, [lauf.ereignisse.length]);
  const sek = Math.floor(((lauf.ende ?? jetzt) - lauf.start) / 1000);
  const dauer = `${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, "0")}`;
  const laeuft = lauf.status === "laeuft";

  return (
    <section className="rounded-xl border border-line bg-panel">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        {laeuft ? (
          <Loader2 size={16} className="animate-spin text-accent" />
        ) : lauf.status === "fertig" ? (
          <CheckCircle2 size={16} className="text-ok" />
        ) : lauf.status === "pausiert" ? (
          <PauseCircle size={16} className="text-warn" />
        ) : (
          <TriangleAlert size={16} className="text-bad" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">
            {AUFTRAG[lauf.auftrag]}{" "}
            {laeuft
              ? (lauf.versuch ?? 1) > 1
                ? "wird fortgesetzt"
                : "läuft"
              : lauf.status === "fertig"
                ? "fertig"
                : lauf.status === "pausiert"
                  ? "pausiert"
                  : lauf.status === "abgebrochen"
                    ? "abgebrochen"
                    : "unterbrochen"}
          </div>
          <div className="tabular text-xs text-text-3">
            {lauf.status === "pausiert"
              ? `${lauf.limit ? "Nutzungslimit erreicht. " : ""}Geht automatisch ${lauf.fortsetzen_um && lauf.fortsetzen_um > jetzt ? `um ${new Date(lauf.fortsetzen_um).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr` : "gleich"} weiter – ohne von vorn zu beginnen.`
              : `Claude Code, ${dauer} min${(lauf.versuch ?? 1) > 1 ? `, Versuch ${lauf.versuch}` : ""}${lauf.kosten_usd !== undefined && !abo ? `, geschätzt ${lauf.kosten_usd.toFixed(2)} USD` : ""}`}
          </div>
        </div>
        {laeuft ? (
          <Knopf klein variante="gefahr" onClick={() => stoppeLauf(lauf.modul)}>
            <Square size={11} fill="currentColor" /> Abbrechen
          </Knopf>
        ) : lauf.status === "pausiert" ? (
          <div className="flex gap-1.5">
            <Knopf klein variante="leise" onClick={() => verwerfeLauf(lauf.modul)}>
              Nicht fortsetzen
            </Knopf>
            <Knopf klein variante="primaer" onClick={() => fortsetzeLauf(lauf.modul)}>
              <Play size={12} /> Jetzt fortsetzen
            </Knopf>
          </div>
        ) : lauf.status === "fehler" || (lauf.status === "abgebrochen" && lauf.session_id) ? (
          <Knopf klein variante="primaer" onClick={() => fortsetzeLauf(lauf.modul)}>
            <Play size={12} /> Fortsetzen
          </Knopf>
        ) : null}
      </header>
      {lauf.anweisung ? (
        <div className="flex gap-2 border-b border-line px-5 py-2.5 text-[0.82rem]">
          <MessageSquareText size={14} className="mt-0.5 shrink-0 text-accent" />
          <div className="min-w-0">
            <span className="text-text-3">Zusatzanweisung: </span>
            <span className="whitespace-pre-wrap text-text-2">{lauf.anweisung}</span>
          </div>
        </div>
      ) : null}
      <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="border-b border-line px-5 py-3 md:border-b-0 md:border-r">
          <div className="mb-2 text-xs font-medium text-text-3">Schritte</div>
          {lauf.todos?.length ? (
            <ul className="space-y-1.5">
              {lauf.todos.map((t, i) => (
                <li key={i} className="flex items-start gap-2 text-[0.84rem]">
                  {t.status === "completed" ? (
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-ok" />
                  ) : t.status === "in_progress" ? (
                    <CircleDot size={15} className="mt-0.5 shrink-0 text-accent" />
                  ) : (
                    <Circle size={15} className="mt-0.5 shrink-0 text-text-3" />
                  )}
                  <span className={t.status === "completed" ? "text-text-3" : "text-text"}>{t.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.84rem] text-text-3">{laeuft ? "Claude legt die Aufgabenliste an …" : "Keine Aufgabenliste übermittelt."}</p>
          )}
        </div>
        <ol ref={liste} className="max-h-72 space-y-1 overflow-y-auto px-5 py-3 text-[0.8rem]">
          {lauf.ereignisse.map((e, i) => (
            <li key={i} className={e.art === "fehler" ? "text-bad" : e.art === "text" ? "text-text" : "text-text-3"}>
              {e.text}
            </li>
          ))}
          {lauf.ergebnis && !laeuft ? <li className="mt-2 whitespace-pre-wrap border-t border-line pt-2 text-text">{lauf.ergebnis}</li> : null}
        </ol>
      </div>
    </section>
  );
}
