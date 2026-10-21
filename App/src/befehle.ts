/** Befehle für Claude – müssen zu Abschnitt „Befehle“ im Lernprogramm-Prompt passen. */
export const befehl = (auftrag: "vorbereiten" | "planen", modulId: string) =>
  `${auftrag === "vorbereiten" ? "Vorbereiten" : "Planen"} Module/${modulId}`;
