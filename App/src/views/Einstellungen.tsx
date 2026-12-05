import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Power, RefreshCw, TriangleAlert, XCircle } from "lucide-react";
import type { Einstellungen } from "../../shared/types";
import { api, useStore } from "../store";
import { Karte, Knopf, Kopieren, Segmente, eingabeKlasse } from "../components/ui";

const ANMELDUNG: Record<string, { text: string; abo: boolean }> = {
  "claude.ai": { text: "Angemeldet mit deinem Claude-Abo. Läufe zählen zu den Nutzungslimits deines Abos, es entstehen keine API-Kosten.", abo: true },
  oauth_token: { text: "Angemeldet mit einem Abo-Token (claude setup-token). Läufe zählen zu den Nutzungslimits deines Abos.", abo: true },
  api_key: { text: "Angemeldet mit einem API-Schlüssel. Läufe werden nach Verbrauch über die Anthropic Console abgerechnet.", abo: false },
  api_key_helper: { text: "Angemeldet über einen API-Key-Helper. Läufe werden nach Verbrauch abgerechnet.", abo: false },
  third_party: { text: "Angemeldet über einen Cloud-Anbieter (Bedrock, Vertex o. Ä.). Abrechnung dort.", abo: false },
};

export function EinstellungenAnsicht() {
  const { zustand, speichereEinstellungen, neuLaden, toast } = useStore();
  const [e, setE] = useState<Einstellungen>(zustand!.einstellungen);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [suche, setSuche] = useState(false);
  const [dienst, setDienst] = useState<{ dienst: boolean } | null>(null);
  const [beendet, setBeendet] = useState(false);
  useEffect(() => setE(zustand!.einstellungen), [zustand!.einstellungen.aktualisiert]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    api<{ dienst: boolean }>("/api/version").then(setDienst).catch(() => undefined);
  }, []);

  const aendern = (f: (x: Einstellungen) => Einstellungen) =>
    setE((x) => {
      const n = f(x);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => speichereEinstellungen(n), 600);
      return n;
    });
  const c = zustand!.claude;
  const anm = c.anmeldung ? ANMELDUNG[c.anmeldung] : undefined;
  const ics = `webcal://localhost:${location.port || 80}/api/kalender.ics`;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <h1 className="text-[1.65rem] font-semibold tracking-tight">Einstellungen</h1>
      </header>

      <Karte
        titel="Claude Code"
        beschreibung="Startet Analyse und Lernplan aus dem Dashboard. Läuft lokal auf deinem Mac mit der Anmeldung deiner Claude-Code-Installation."
        aktion={
          <Knopf
            klein
            variante="leise"
            disabled={suche}
            onClick={async () => {
              setSuche(true);
              await api("/api/claude/suchen", {}).catch((e) => toast(e.message, "fehler"));
              await neuLaden();
              setSuche(false);
            }}
          >
            <RefreshCw size={13} className={suche ? "animate-spin" : ""} /> Erneut prüfen
          </Knopf>
        }
      >
        <div className="flex items-start gap-3 text-sm">
          {c.verfuegbar && c.angemeldet !== false ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok" /> : <XCircle size={17} className="mt-0.5 shrink-0 text-bad" />}
          <div>
            {!c.verfuegbar ? (
              <>
                <div>Nicht gefunden.</div>
                {c.fehler ? <div className="mt-1 text-[0.82rem] text-text-2">{c.fehler}</div> : null}
                <div className="mt-1 text-[0.82rem] text-text-3">
                  Installieren mit <code className="rounded bg-panel-2 px-1">curl -fsSL https://claude.ai/install.sh | bash</code>, dann einmal <code className="rounded bg-panel-2 px-1">claude</code> im Terminal starten und mit deinem Claude-Konto anmelden.
                </div>
              </>
            ) : (
              <>
                <div>
                  {c.version} <span className="text-text-3">{c.pfad}</span>
                </div>
                {c.angemeldet === false ? (
                  <div className="mt-1 text-[0.84rem] text-bad">Nicht angemeldet. Einmal „claude“ im Terminal starten und anmelden.</div>
                ) : anm ? (
                  <div className={`mt-1 flex items-start gap-1.5 text-[0.84rem] ${anm.abo ? "text-text-2" : "text-warn"}`}>
                    {!anm.abo ? <TriangleAlert size={14} className="mt-0.5 shrink-0" /> : null}
                    {anm.text}
                  </div>
                ) : (
                  <div className="mt-1 text-[0.84rem] text-text-3">Anmeldeart unbekannt (ältere Claude-Code-Version). „claude auth status“ im Terminal zeigt sie an.</div>
                )}
              </>
            )}
          </div>
        </div>
        <div className="mt-5">
          <div className="mb-1.5 text-[0.8rem] text-text-2">Modell für Analyse und Lernplan</div>
          <Segmente
            label="Modell"
            wert={e.claude.modell ?? ""}
            onChange={(v) => aendern((x) => ({ ...x, claude: { ...x.claude, modell: v } }))}
            optionen={[
              { wert: "", label: "Standard deiner Installation" },
              { wert: "opus", label: "Opus" },
              { wert: "sonnet", label: "Sonnet" },
            ]}
          />
        </div>
        <div className="mt-5">
          <div className="mb-1.5 text-[0.8rem] text-text-2">
            Pfad zu Claude Code{" "}
            <span className="ml-1 text-text-3">
              optional – nur falls die automatische Suche (PATH, Homebrew, mise, asdf, Login-Shell) nichts findet; im Terminal: <code className="rounded bg-panel-2 px-1">which claude</code>
            </span>
          </div>
          <input
            value={e.claude.pfad ?? ""}
            onChange={(ev) => aendern((x) => ({ ...x, claude: { ...x.claude, pfad: ev.target.value.trim() } }))}
            placeholder="automatisch"
            spellCheck={false}
            className={`${eingabeKlasse} w-full font-mono text-[0.84rem]`}
          />
        </div>
        <div className="mt-5">
          <div className="mb-1.5 text-[0.8rem] text-text-2">
            Claude-Projekt <span className="ml-1 text-text-3">nur nötig ohne Claude Code: Link zum Projekt auf claude.ai</span>
          </div>
          <input
            value={e.claude.projekt_url ?? ""}
            onChange={(ev) => aendern((x) => ({ ...x, claude: { ...x.claude, projekt_url: ev.target.value.trim() } }))}
            placeholder="https://claude.ai/project/…"
            className={`${eingabeKlasse} w-full`}
          />
        </div>
      </Karte>

      <Karte titel="Kalender" beschreibung="Lerneinheiten und Prüfungen im Apple-Kalender: Ablage → Neues Kalenderabonnement, Adresse einfügen. Aktualisiert sich, solange das Dashboard läuft.">
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-md bg-panel-2 px-2 py-1 text-sm">{ics}</code>
          <Kopieren text={ics} klein />
        </div>
      </Karte>

      <Karte
        titel="Dashboard-Dienst"
        beschreibung="Mit „Lerndashboard starten.command“ läuft das Dashboard im Hintergrund weiter, auch nach einem Neustart des Macs, bis du es stoppst."
        aktion={
          <Knopf
            klein
            variante="gefahr"
            disabled={beendet}
            onClick={async () => {
              setBeendet(true);
              await api("/api/beenden", {}).catch(() => undefined);
            }}
          >
            <Power size={13} /> Beenden
          </Knopf>
        }
      >
        <p className="text-sm text-text-2">
          {beendet
            ? "Das Dashboard wird beendet. Neu starten mit „Lerndashboard starten.command“."
            : dienst?.dienst
              ? "Läuft als Hintergrunddienst. Beenden meldet ihn ab; er startet dann auch nach einem Neustart nicht mehr von selbst."
              : "Läuft im Vordergrund (Terminal oder Entwicklungsmodus)."}
        </p>
      </Karte>
    </div>
  );
}
