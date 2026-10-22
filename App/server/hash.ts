import fs from "node:fs";
import { createHash } from "node:crypto";

/** SHA-256 einer Datei, zwischengespeichert nach Pfad + Größe + Änderungszeit */
const cache = new Map<string, string>();
export async function sha256(datei: string, groesse: number, mtime: number): Promise<string | undefined> {
  const k = `${datei}|${groesse}|${mtime}`;
  const c = cache.get(k);
  if (c) return c;
  try {
    const h = createHash("sha256");
    await new Promise<void>((ok, nein) => fs.createReadStream(datei).on("data", (d) => h.update(d)).on("end", ok).on("error", nein));
    const x = h.digest("hex");
    if (cache.size > 20000) cache.clear();
    cache.set(k, x);
    return x;
  } catch {
    return undefined;
  }
}
