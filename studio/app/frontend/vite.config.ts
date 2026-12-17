import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import wails from "@wailsio/runtime/plugins/vite";
// The ring uses the same function as the command line, on the same backlog, run
// when the app is built: one formula, no second copy to keep in step.
import { progress } from "../../progress.mjs";
import issues from "../../issues.json" with { type: "json" };
import { iconShapes } from "./iconShapes.mjs";
import { dataPackages, goEntries, npmEntries, problems, render } from "./licences.mjs";

// PDF.js reads fonts, character maps and decoders from one folder. They ship
// with the app under pdfjs/, so a PDF never sends the app to the internet.
const pdfjs = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
const pdfParts = ["standard_fonts", "cmaps", "iccs", "wasm"];
function pdfFiles(): Plugin {
  return {
    name: "doyen-pdfjs-files",
    configureServer(server) {
      server.middlewares.use("/pdfjs/", (request, response, next) => {
        const [part, name] = (request.url ?? "").replace(/^\//, "").split("/");
        if (!pdfParts.includes(part) || !name || name.includes("..")) return next();
        try {
          response.end(readFileSync(join(pdfjs, part, decodeURIComponent(name))));
        } catch {
          next();
        }
      });
    },
    generateBundle() {
      for (const part of pdfParts)
        for (const name of readdirSync(join(pdfjs, part)))
          this.emitFile({ type: "asset", fileName: `pdfjs/${part}/${name}`, source: readFileSync(join(pdfjs, part, name)) });
    },
  };
}

// The kit's icons, as one path each, for drawing to find an icon. Written once,
// and read by the window only when someone opens the icon finder.
function iconShapesFile(): Plugin {
  let text = "";
  const shapes = () => (text ||= iconShapes());
  return {
    name: "doyen-icon-shapes",
    configureServer(server) {
      server.middlewares.use("/icon-shapes.txt", (_request, response) => {
        response.setHeader("Content-Type", "text/plain; charset=utf-8");
        response.end(shapes());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "icon-shapes.txt", source: shapes() });
    },
  };
}

// Every open-source part Studio ships, with its licence in full, goes into
// licences.txt, which the About screen shows. A part with no licence Studio can
// read, or one it hasn't agreed to ship, stops the build.
function licences(): Plugin {
  return {
    name: "doyen-licences",
    apply: "build",
    generateBundle() {
      const entries = [...npmEntries([...this.getModuleIds(), ...dataPackages()]), ...goEntries("..")];
      const wrong = problems(entries);
      if (wrong.length) this.error(`Licences to check before shipping:\n${wrong.join("\n")}`);
      this.emitFile({ type: "asset", fileName: "licences.txt", source: render(entries) });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    __BACKLOG__: JSON.stringify(progress(issues)),
  },
  server: {
    host: "127.0.0.1",
    port: Number(process.env.WAILS_VITE_PORT) || 9245,
    strictPort: true,
  },
  plugins: [react(), wails("./bindings"), pdfFiles(), iconShapesFile(), licences()],
});
