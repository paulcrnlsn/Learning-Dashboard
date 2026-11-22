import type { Auftrag } from "../shared/types";

/** Befehle für Claude – müssen zu Abschnitt „Befehle“ im Lernprogramm-Prompt passen. */
const WORT: Record<Auftrag, string> = { vorbereiten: "Vorbereiten", planen: "Planen", aktualisieren: "Aktualisieren" };
export const befehl = (auftrag: Auftrag, modulId: string, anweisung?: string) =>
  `${WORT[auftrag]} Module/${modulId}${anweisung?.trim() ? `\n\nZusatzanweisung für diesen Lauf:\n${anweisung.trim()}` : ""}`;
