import { useState, type ReactNode } from "react";
import { FolderUp } from "lucide-react";
import { dateienHochladen, useStore } from "../store";

interface Datei {
  pfad: string;
  datei: File;
}

/** Liest einen per Drag-and-drop abgelegten Ordner rekursiv (FileSystem-API von Safari/Chrome/Firefox). */
async function sammle(items: DataTransferItemList): Promise<{ wurzel?: string; dateien: Datei[] }> {
  const dateien: Datei[] = [];
  const eintraege = [...items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
  const wurzel = eintraege.length === 1 && eintraege[0].isDirectory ? eintraege[0].name : undefined;
  const lesen = (dir: FileSystemDirectoryEntry) =>
    new Promise<FileSystemEntry[]>((ok, nein) => {
      const r = dir.createReader();
      const alle: FileSystemEntry[] = [];
      const weiter = () => r.readEntries((e) => (e.length ? (alle.push(...e), weiter()) : ok(alle)), nein);
      weiter();
    });
  const lauf = async (e: FileSystemEntry, pfad: string): Promise<void> => {
    if (e.name.startsWith(".")) return;
    if (e.isFile) {
      const f = await new Promise<File>((ok, nein) => (e as FileSystemFileEntry).file(ok, nein));
      dateien.push({ pfad, datei: f });
    } else if (e.isDirectory) {
      for (const k of await lesen(e as FileSystemDirectoryEntry)) await lauf(k, `${pfad}/${k.name}`);
    }
  };
  for (const e of eintraege) {
    if (wurzel && e.isDirectory) for (const k of await lesen(e as FileSystemDirectoryEntry)) await lauf(k, k.name);
    else await lauf(e, e.name);
  }
  return { wurzel, dateien };
}

/**
 * Ablagefläche für Ordner/Dateien. `modul` = Zielmodul; fehlt es, wird aus dem Ordnernamen ein neues Modul.
 */
export function OrdnerDrop({ modul, kompakt, children, onFertig }: { modul?: string; kompakt?: boolean; children?: ReactNode; onFertig?: (modulId: string) => void }) {
  const { toast, neuLaden } = useStore();
  const [aktiv, setAktiv] = useState(false);
  const [stand, setStand] = useState<{ fertig: number; gesamt: number } | null>(null);

  const hochladen = async (wurzel: string | undefined, dateien: Datei[]) => {
    if (!dateien.length) return toast("Keine Dateien gefunden", "fehler");
    let ziel = modul;
    if (!ziel) {
      const name = wurzel ?? `Modul ${new Date().toLocaleDateString("de-DE")}`;
      const r = await fetch("/api/modul", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const d = await r.json();
      if (!r.ok) return toast(d.fehler ?? "Modul konnte nicht angelegt werden", "fehler");
      ziel = d.id as string;
    }
    setStand({ fertig: 0, gesamt: dateien.length });
    const fehler = await dateienHochladen(ziel, dateien, (fertig, gesamt) => setStand({ fertig, gesamt }));
    setStand(null);
    await neuLaden();
    if (fehler.length) toast(`${fehler.length} Dateien nicht übertragen: ${fehler[0]}`, "fehler");
    else toast(`${dateien.length} Dateien übernommen`);
    onFertig?.(ziel);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setAktiv(true);
      }}
      onDragLeave={() => setAktiv(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setAktiv(false);
        const { wurzel, dateien } = await sammle(e.dataTransfer.items);
        hochladen(wurzel, dateien);
      }}
      className={`rounded-xl border border-dashed text-center transition-colors ${aktiv ? "border-accent bg-accent-soft" : "border-line-2"} ${kompakt ? "px-4 py-3" : "px-6 py-8"}`}
    >
      {stand ? (
        <div className="text-sm text-text-2">
          Übertrage {stand.fertig} von {stand.gesamt} Dateien …
          <div className="mx-auto mt-2 h-1 max-w-xs overflow-hidden rounded-full bg-line">
            <div className="h-full bg-accent transition-[width]" style={{ width: `${(stand.fertig / stand.gesamt) * 100}%` }} />
          </div>
        </div>
      ) : (
        <>
          <div className={`flex items-center justify-center gap-2 ${kompakt ? "text-sm" : ""} text-text-2`}>
            <FolderUp size={kompakt ? 16 : 20} className="text-text-3" />
            {children ?? (modul ? "Dateien oder Ordner hierher ziehen" : "Ordner eines Fachs hierher ziehen")}
          </div>
          <div className="mt-1 text-[0.76rem] text-text-3">{modul ? `wird nach Module/${modul}/Material kopiert` : "wird als neues Modul nach Module/ kopiert"}</div>
        </>
      )}
    </div>
  );
}
