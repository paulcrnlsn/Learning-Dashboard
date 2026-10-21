import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { useStore } from "../store";

/** Modulfarbe als lesbare Textfarbe */
export const textFarbe = (farbe: string) => `color-mix(in oklab, ${farbe} 70%, var(--text))`;

export function Knopf({
  variante = "normal",
  klein,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primaer" | "normal" | "leise" | "gefahr"; klein?: boolean }) {
  const v = {
    primaer: "bg-accent text-on-accent hover:brightness-110 disabled:opacity-40",
    normal: "border border-line-2 bg-panel-2 text-text hover:bg-hover disabled:opacity-40",
    leise: "text-text-2 hover:bg-hover hover:text-text disabled:opacity-40",
    gefahr: "border border-line-2 text-bad hover:bg-bad-soft",
  }[variante];
  return (
    <button
      {...rest}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed ${klein ? "h-7 px-2.5 text-[0.8rem]" : "h-9 px-3.5 text-sm"} ${v} ${className}`}
    />
  );
}

export function Menu({
  knopf,
  children,
  ausrichtung = "rechts",
  label,
}: {
  knopf: ReactNode;
  children: (schliessen: () => void) => ReactNode;
  ausrichtung?: "links" | "rechts";
  label: string;
}) {
  const [offen, setOffen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!offen) return;
    const klick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOffen(false);
    const taste = (e: KeyboardEvent) => e.key === "Escape" && setOffen(false);
    document.addEventListener("mousedown", klick);
    document.addEventListener("keydown", taste);
    return () => {
      document.removeEventListener("mousedown", klick);
      document.removeEventListener("keydown", taste);
    };
  }, [offen]);
  return (
    <div className="relative" ref={ref}>
      <button
        aria-label={label}
        title={label}
        aria-expanded={offen}
        onClick={(e) => {
          e.stopPropagation();
          setOffen((o) => !o);
        }}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-3 hover:bg-hover hover:text-text"
      >
        {knopf}
      </button>
      {offen ? (
        <div className={`einblenden absolute z-30 mt-1 min-w-56 rounded-xl border border-line-2 bg-panel-2 p-1 shadow-2xl shadow-black/40 ${ausrichtung === "rechts" ? "right-0" : "left-0"}`} role="menu">
          {children(() => setOffen(false))}
        </div>
      ) : null}
    </div>
  );
}

export function MenuPunkt({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button role="menuitem" onClick={onClick} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-text hover:bg-hover">
      {children}
    </button>
  );
}
export const MenuTrenner = () => <div className="my-1 border-t border-line" />;

export function Kopieren({ text, label = "Kopieren", klein }: { text: string; label?: string; klein?: boolean }) {
  const [ok, setOk] = useState(false);
  const { toast } = useStore();
  return (
    <Knopf
      klein={klein}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        } catch {
          toast("Zwischenablage nicht verfügbar", "fehler");
        }
      }}
    >
      {ok ? <Check size={14} /> : <Copy size={14} />} {ok ? "Kopiert" : label}
    </Knopf>
  );
}

export function EingabeDialog({
  titel,
  hinweis,
  start = "",
  aktion,
  onAbbrechen,
  onSenden,
  typ = "text",
}: {
  titel: string;
  hinweis?: string;
  start?: string;
  aktion: string;
  onAbbrechen: () => void;
  onSenden: (text: string) => void;
  typ?: "text" | "date" | "number";
}) {
  const [text, setText] = useState(start);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[18vh]" onMouseDown={onAbbrechen}>
      <form
        className="einblenden w-full max-w-sm rounded-2xl border border-line-2 bg-panel p-5 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSenden(text.trim());
        }}
      >
        <h2 className="text-base font-semibold">{titel}</h2>
        {hinweis ? <p className="mt-1 text-sm text-text-2">{hinweis}</p> : null}
        <input
          autoFocus
          type={typ}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onAbbrechen()}
          className="mt-3 h-9 w-full rounded-lg border border-line-2 bg-panel-2 px-3"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Knopf type="button" variante="leise" onClick={onAbbrechen}>
            Abbrechen
          </Knopf>
          <Knopf type="submit" variante="primaer">
            {aktion}
          </Knopf>
        </div>
      </form>
    </div>
  );
}

export function Balken({ wert, gesamt, farbe = "var(--accent)", hoehe = 4 }: { wert: number; gesamt: number; farbe?: string; hoehe?: number }) {
  const p = gesamt ? Math.min(100, (wert / gesamt) * 100) : 0;
  return (
    <div className="w-full overflow-hidden rounded-full bg-line" style={{ height: hoehe }} role="progressbar" aria-valuenow={wert} aria-valuemax={gesamt}>
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${p}%`, background: farbe }} />
    </div>
  );
}

export function Leer({ titel, children, aktion }: { titel: string; children?: ReactNode; aktion?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-2 px-6 py-10 text-center">
      <div className="font-medium text-text">{titel}</div>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-sm text-text-2">{children}</div> : null}
      {aktion ? <div className="mt-4 flex justify-center">{aktion}</div> : null}
    </div>
  );
}

export function Segmente<T extends string | number>({
  wert,
  optionen,
  onChange,
  label,
}: {
  wert: T | undefined;
  optionen: { wert: T; label: string }[];
  onChange: (w: T) => void;
  label: string;
}) {
  return (
    <div className="inline-flex rounded-lg border border-line-2 bg-panel-2 p-0.5" role="radiogroup" aria-label={label}>
      {optionen.map((o) => (
        <button
          key={String(o.wert)}
          type="button"
          role="radio"
          aria-checked={wert === o.wert}
          onClick={() => onChange(o.wert)}
          className={`rounded-md px-2.5 py-1 text-[0.82rem] transition-colors ${wert === o.wert ? "bg-hover font-medium text-text shadow-[inset_0_0_0_1px_var(--line-2)]" : "text-text-2 hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Karte({ titel, beschreibung, aktion, children, className = "" }: { titel?: ReactNode; beschreibung?: ReactNode; aktion?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-panel ${className}`}>
      {titel ? (
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            <h2 className="text-[0.95rem] font-semibold">{titel}</h2>
            {beschreibung ? <p className="mt-0.5 text-[0.82rem] text-text-2">{beschreibung}</p> : null}
          </div>
          {aktion}
        </header>
      ) : null}
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export const eingabeKlasse = "h-9 rounded-lg border border-line-2 bg-panel-2 px-2.5 text-sm placeholder:text-text-3";
