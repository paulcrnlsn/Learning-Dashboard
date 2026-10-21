import { isoHeute } from "../../shared/logik";
import { datumKurz, datumMitWt } from "../format";
import { prozentImZeitraum, type ZeitleistenDaten } from "../workflow";

const FARBE = {
  regulaer: "color-mix(in oklab, var(--accent) 32%, transparent)",
  intensiv: "var(--accent)",
  pruefung: "var(--warn)",
  sperre: "",
};

/** Horizontaler Zeitstrahl: Lernphasen, Sperrzeiten, Termine und heute */
export function Zeitleiste({ daten, farbe }: { daten: ZeitleistenDaten; farbe?: string }) {
  const heute = isoHeute();
  const pos = (d: string) => prozentImZeitraum(daten.start, daten.ende, d);
  // Sperren zuletzt zeichnen, damit sie oben liegen
  const segmente = [...daten.segmente].sort((a, b) => (a.art === "sperre" ? 1 : 0) - (b.art === "sperre" ? 1 : 0) || (a.art === "intensiv" ? 1 : 0) - (b.art === "intensiv" ? 1 : 0));
  const termine = daten.termine.filter((t) => t.datum >= daten.start && t.datum <= daten.ende);
  const monate: string[] = [];
  for (let d = new Date(daten.start + "T12:00:00"); d.toISOString().slice(0, 10) <= daten.ende; d.setMonth(d.getMonth() + 1, 1)) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
    if (iso > daten.start) monate.push(iso);
  }
  const MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

  return (
    <div className="select-none">
      <div className="relative h-14">
        {/* Monatsraster */}
        {monate.map((m) => (
          <div key={m} className="absolute top-0 h-9 border-l border-line" style={{ left: `${pos(m)}%` }}>
            <span className="absolute left-1 top-0 text-[0.68rem] text-text-3">{MON[Number(m.slice(5, 7)) - 1]}</span>
          </div>
        ))}
        {/* Balken */}
        <div className="absolute inset-x-0 top-4 h-3 overflow-hidden rounded-full bg-line/70">
          {segmente.map((s, i) => {
            const l = pos(s.von);
            const r = pos(s.bis);
            return (
              <div
                key={i}
                title={`${s.titel}: ${datumMitWt(s.von)} bis ${datumMitWt(s.bis)}`}
                className={`absolute inset-y-0 ${s.art === "sperre" ? "schraffur bg-panel" : ""}`}
                style={{ left: `${l}%`, width: `${Math.max(0.6, r - l)}%`, background: s.art === "sperre" ? undefined : s.art === "regulaer" && farbe ? `color-mix(in oklab, ${farbe} 35%, transparent)` : FARBE[s.art] }}
              />
            );
          })}
        </div>
        {/* heute */}
        {heute >= daten.start && heute <= daten.ende ? (
          <div className="absolute top-2.5 h-6 w-0.5 rounded bg-text" style={{ left: `${pos(heute)}%` }} title="Heute" />
        ) : null}
        {/* Termine */}
        {termine.map((t) => (
          <div key={t.id} className="absolute top-8 -translate-x-1/2 text-center" style={{ left: `${pos(t.datum)}%` }} title={`${t.titel}, ${datumMitWt(t.datum)}`}>
            <div className={`mx-auto h-2 w-2 rotate-45 ${t.typ === "klausur" || t.typ === "muendlich" ? "bg-bad" : "bg-warn"}`} />
            <div className="mt-0.5 whitespace-nowrap text-[0.68rem] text-text-2">{datumKurz(t.datum)}</div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[0.72rem] text-text-3">
        <Legende f={farbe ? `color-mix(in oklab, ${farbe} 35%, transparent)` : FARBE.regulaer}>Regelmäßig</Legende>
        {daten.segmente.some((s) => s.art === "intensiv") ? <Legende f={FARBE.intensiv}>Intensiv</Legende> : null}
        {daten.segmente.some((s) => s.art === "sperre") ? <Legende schraffur>Keine Lernzeit</Legende> : null}
        {termine.length ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rotate-45 bg-bad" /> Prüfung
            <span className="ml-2 h-1.5 w-1.5 rotate-45 bg-warn" /> Test/Abgabe
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Legende({ f, schraffur, children }: { f?: string; schraffur?: boolean; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-3.5 rounded-sm ${schraffur ? "schraffur bg-panel" : ""}`} style={f ? { background: f } : undefined} />
      {children}
    </span>
  );
}
