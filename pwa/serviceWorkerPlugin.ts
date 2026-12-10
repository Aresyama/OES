import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

const templateDir =
  import.meta.dirname ?? dirname(fileURLToPath(import.meta.url));

/** Files from public/ that belong to the installable application shell. */
const PUBLIC_SHELL = [
  "/manifest.webmanifest",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

/** Build outputs that are part of the shell: the HTML entry and hashed scripts, styles and fonts. */
export const isShellAsset = (fileName: string) =>
  fileName === "index.html" || /^assets\/.+\.(js|css|woff2)$/.test(fileName);

/**
 * Emits dist/sw.js from pwa/service-worker.js with this build's explicit
 * precache list and a build id derived from its content. Disabled with
 * VITE_SERVICE_WORKER=off, which instead ships a worker that removes itself
 * and its caches (rollback through the normal deployment process).
 */
export function serviceWorkerPlugin(): Plugin {
  return {
    name: "conferenceapp-service-worker",
    apply: "build",
    enforce: "post",
    // After Vite's HTML plugin has added index.html to the bundle.
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const files = Object.keys(bundle).filter(isShellAsset).sort();
        const precache = [...files.map((f) => `/${f}`), ...PUBLIC_SHELL];
        const buildId = createHash("sha256")
          .update(files.join("\n"))
          .digest("hex")
          .slice(0, 16);
        const template = readFileSync(
          join(templateDir, "service-worker.js"),
          "utf8",
        );
        const source =
          process.env.VITE_SERVICE_WORKER === "off"
            ? readFileSync(
                join(templateDir, "service-worker-remove.js"),
                "utf8",
              )
            : template
                .replace(
                  "const BUILD_ID = __BUILD_ID__",
                  `const BUILD_ID = ${JSON.stringify(buildId)}`,
                )
                .replace(
                  "const PRECACHE = __PRECACHE__",
                  `const PRECACHE = ${JSON.stringify(precache)}`,
                );
        this.emitFile({ type: "asset", fileName: "sw.js", source });
      },
    },
  };
}
