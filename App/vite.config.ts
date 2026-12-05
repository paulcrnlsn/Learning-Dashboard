import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** pdf.js-Hilfsdaten (CMaps, Standardschriften, WASM-Decoder, ICC) unter /pdfjs/ bereitstellen */
const PDFJS_ORDNER = ["cmaps", "standard_fonts", "wasm", "iccs"];
function pdfjsDaten(): Plugin {
  const quelle = path.dirname(require_resolve("pdfjs-dist/package.json"));
  let outDir = "dist/client";
  return {
    name: "pdfjs-daten",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/pdfjs", (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? "").split("?")[0]).replace(/^\/+/, "");
        const abs = path.resolve(quelle, rel);
        if (!PDFJS_ORDNER.some((o) => abs.startsWith(path.join(quelle, o) + path.sep)) || !fs.existsSync(abs)) return next();
        if (abs.endsWith(".wasm")) res.setHeader("Content-Type", "application/wasm");
        fs.createReadStream(abs).pipe(res);
      });
    },
    closeBundle() {
      for (const o of PDFJS_ORDNER) fs.cpSync(path.join(quelle, o), path.join(outDir, "pdfjs", o), { recursive: true });
    },
  };
}
function require_resolve(id: string) {
  // ESM-Konfiguration: Paketpfad über node_modules auflösen
  return path.join(process.cwd(), "node_modules", id);
}

const API = `http://127.0.0.1:${process.env.LERNDASHBOARD_PORT ?? process.env.PORT ?? 4747}`;

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsDaten()],
  build: { outDir: "dist/client", emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: API, changeOrigin: false },
      "/datei": { target: API, changeOrigin: false },
    },
  },
});
