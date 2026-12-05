/**
 * Anki-Textdateien (05_Anki/deck.txt) modulsicher machen.
 *
 * Anki erkennt Notizen beim Import an der GUID – sammlungsweit, nicht pro Stapel. Tragen zwei Module
 * dieselbe GUID (z. B. ANKI-T01-001), aktualisiert der zweite Import die Notiz des ersten Moduls und
 * lässt sie in dessen Stapel liegen. Deshalb bekommt jede GUID das Modul als Präfix, jede Zeile einen
 * eigenen Stapel (#deck column – fehlende Stapel legt Anki an) und ein Modul-Tag.
 *
 * Idempotent: Eine bereits normalisierte Datei bleibt byte-gleich.
 */

export const ANKI_STAPEL_WURZEL = "Studium";

/** Modul-ID → Präfix für GUIDs und Tags (nur Buchstaben, Ziffern, _) */
export const ankiPraefix = (modulId: string) =>
  modulId
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "") || "Modul";

export const ankiStapel = (modulId: string) => `${ANKI_STAPEL_WURZEL}::${modulId.replace(/::/g, " ").trim()}`;

export interface AnkiErgebnis {
  text: string;
  karten: number;
  /** true, wenn die Eingabe noch nicht normalisiert war */
  geaendert: boolean;
  /** GUIDs, die in der Datei mehrfach vorkommen (Anki behält davon nur eine Notiz) */
  doppelt: string[];
  /** Zeilen, deren GUID in der Eingabe kein Modul-Präfix hatte */
  ohnePraefix: number;
}

const TRENNER: Record<string, string> = { tab: "\t", comma: ",", semicolon: ";", pipe: "|", space: " ", colon: ":" };

export function ankiNormalisieren(eingabe: string, modulId: string): AnkiErgebnis {
  const zeilen = eingabe.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const kopf = new Map<string, string>();
  let i = 0;
  for (; i < zeilen.length && zeilen[i].startsWith("#"); i++) {
    const m = /^#([^:]+):(.*)$/.exec(zeilen[i]);
    if (m) kopf.set(m[1].trim().toLowerCase(), m[2].trim());
  }
  const sepRoh = kopf.get("separator") || "tab"; // ein wörtlicher Tab wird durch trim() leer
  const sep = TRENNER[sepRoh.toLowerCase()] ?? sepRoh;
  const spalte = (k: string) => {
    const n = Number(kopf.get(k));
    return Number.isInteger(n) && n > 0 ? n - 1 : -1;
  };

  let reihen = zerlege(zeilen.slice(i).join("\n"), sep);
  let guidS = spalte("guid column");
  let tagsS = spalte("tags column");
  let deckS = spalte("deck column");
  // Ohne GUID-Spalte: vorne eine einfügen, die übrigen Indizes verschieben
  if (guidS === -1) {
    reihen = reihen.map((r) => ["", ...r]);
    guidS = 0;
    if (tagsS !== -1) tagsS++;
    if (deckS !== -1) deckS++;
  }
  let breite = Math.max(guidS + 1, ...reihen.map((r) => r.length), 0);
  if (tagsS === -1) tagsS = breite++;
  if (deckS === -1) deckS = breite++;
  breite = Math.max(breite, tagsS + 1, deckS + 1);

  const praefix = ankiPraefix(modulId);
  const stapel = ankiStapel(modulId);
  const gesehen = new Map<string, number>();
  let ohnePraefix = 0;

  for (const r of reihen) {
    while (r.length < breite) r.push("");
    let guid = r[guidS].trim();
    if (!guid) guid = `KARTE-${hash(r.filter((_, k) => k !== guidS && k !== tagsS && k !== deckS).join("\u0001"))}`;
    if (!guid.startsWith(praefix + "-")) {
      ohnePraefix++;
      guid = `${praefix}-${guid}`;
    }
    r[guidS] = guid;
    gesehen.set(guid, (gesehen.get(guid) ?? 0) + 1);
    const tags = r[tagsS].split(/\s+/).filter(Boolean);
    if (!tags.includes(praefix)) tags.unshift(praefix);
    r[tagsS] = tags.join(" ");
    r[deckS] = stapel;
  }

  const kopfAus = [
    "#separator:tab",
    `#html:${kopf.get("html") ?? "true"}`,
    ...(kopf.has("notetype") ? [`#notetype:${kopf.get("notetype")}`] : []),
    `#guid column:${guidS + 1}`,
    `#tags column:${tagsS + 1}`,
    `#deck column:${deckS + 1}`,
  ];
  const umbruch = kopf.get("html") === "false" ? " " : "<br>";
  const text = [...kopfAus, ...reihen.map((r) => r.map((f) => f.replace(/\t/g, " ").replace(/\n/g, umbruch)).join("\t"))].join("\n") + "\n";
  return {
    text,
    karten: reihen.length,
    geaendert: text !== eingabe,
    doppelt: [...gesehen].filter(([, n]) => n > 1).map(([g]) => g),
    ohnePraefix,
  };
}

/** Zeilen und Felder trennen wie Anki: Ein Feld, das mit " beginnt, darf Trenner und Zeilenumbrüche enthalten ("" = "). Felder bleiben roh. */
function zerlege(text: string, sep: string): string[][] {
  const reihen: string[][] = [];
  let reihe: string[] = [];
  let feld = "";
  let zitat = false;
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (zitat) {
      if (c === '"' && text[k + 1] === '"') (feld += '""'), k++;
      else (feld += c), (zitat = c !== '"');
    } else if (c === '"' && feld.trim() === "") (feld += c), (zitat = true);
    else if (text.startsWith(sep, k)) reihe.push(feld), (feld = ""), (k += sep.length - 1);
    else if (c === "\n") reihe.push(feld), reihen.push(reihe), (reihe = []), (feld = "");
    else feld += c;
  }
  reihe.push(feld);
  reihen.push(reihe);
  return reihen.filter((r) => r.join("").trim() !== "");
}

function hash(s: string): string {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return (h >>> 0).toString(36);
}
