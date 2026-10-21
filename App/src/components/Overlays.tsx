import { X } from "lucide-react";
import { useStore } from "../store";

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`einblenden pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-2 text-sm shadow-xl shadow-black/30 ${t.ton === "fehler" ? "border-bad/40 bg-panel-2 text-bad" : "border-line-2 bg-panel-2 text-text"}`}
        >
          {t.ton === "fehler" ? <X size={15} /> : null}
          {t.text}
          {t.aktion ? (
            <button onClick={t.aktion.fn} className="font-medium text-accent hover:underline">
              {t.aktion.label}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
