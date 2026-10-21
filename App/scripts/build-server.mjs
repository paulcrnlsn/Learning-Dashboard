import { build } from "esbuild";
await build({
  entryPoints: ["server/main.ts"],
  outfile: "dist/lerndashboard.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  banner: { js: "// Lerndashboard-Server – gebündelt, keine Abhängigkeiten. Quelle: App/server/" },
  logLevel: "info",
});
