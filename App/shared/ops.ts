import type { Fortschritt, FortschrittOp } from "./types";
import { isValidDate } from "./validate";

export const jetzt = () => {
  // Lokale Zeit mit Offset, z. B. 2026-10-20T19:41:00+02:00
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(off / 60)}:${pad(off % 60)}`;
};
export const heute = () => jetzt().slice(0, 10);

const STATUS = ["erledigt", "schwer", "uebersprungen"];
const STUFEN = ["nie", "unsicher", "mit_anleitung", "sicher"];

export function wendeOpAn(f: Fortschritt, op: FortschrittOp): Fortschritt {
  switch (op.op) {
    case "aufgabe": {
      if (typeof op.key !== "string" || !op.key.includes("/")) throw new Error("ungültiger Schlüssel");
      if (op.status === null) {
        delete f.aufgaben[op.key];
      } else {
        if (!STATUS.includes(op.status)) throw new Error("ungültiger Status");
        const alt = f.aufgaben[op.key];
        f.aufgaben[op.key] = {
          status: op.status,
          am: jetzt(),
          ...(op.minuten !== undefined ? { minuten: Math.max(0, Math.round(op.minuten)) } : alt?.minuten ? { minuten: alt.minuten } : {}),
          ...(op.notiz !== undefined ? (op.notiz ? { notiz: String(op.notiz).slice(0, 2000) } : {}) : alt?.notiz ? { notiz: alt.notiz } : {}),
        };
      }
      break;
    }
    case "minuten": {
      const alt = f.aufgaben[op.key];
      const minuten = Math.max(0, Math.round((alt?.minuten ?? 0) + op.minuten));
      // Zeit auf eine noch offene Aufgabe buchen: Eintrag ohne Status ist nicht vorgesehen,
      // daher bleibt sie offen und die Minuten werden beim Abhaken übernommen (Client hält sie bis dahin).
      if (alt) f.aufgaben[op.key] = { ...alt, minuten };
      else throw new Error("Minuten nur für abgehakte Aufgaben – Status mitsenden");
      break;
    }
    case "verschieben": {
      if (!isValidDate(op.von)) throw new Error("ungültiges von-Datum");
      if (op.nach === null || op.nach === op.von) delete f.verschiebungen[op.key];
      else {
        if (!isValidDate(op.nach)) throw new Error("ungültiges nach-Datum");
        f.verschiebungen[op.key] = { von: op.von, nach: op.nach, am: jetzt() };
      }
      break;
    }
    case "thema": {
      if (!STUFEN.includes(op.stufe)) throw new Error("ungültige Stufe");
      const verlauf = f.themen[op.id] ?? [];
      const h = heute();
      // Mehrfache Änderungen am selben Tag überschreiben den Tageseintrag
      if (verlauf.length && verlauf[verlauf.length - 1].am === h) verlauf[verlauf.length - 1] = { stufe: op.stufe, am: h };
      else verlauf.push({ stufe: op.stufe, am: h });
      f.themen[op.id] = verlauf;
      break;
    }
    case "abschluss": {
      if (op.am === null) delete f.abgeschlossen;
      else if (isValidDate(op.am)) f.abgeschlossen = op.am;
      else throw new Error("ungültiges Datum");
      break;
    }
    default:
      throw new Error("unbekannte Operation");
  }
  f.aktualisiert = jetzt();
  return f;
}

