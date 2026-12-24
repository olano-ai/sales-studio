#!/usr/bin/env node
// Starts the standalone Sales Studio server.
//
//   node standalone/start.mjs
//
// It runs the server that `pnpm build:standalone` wrote to dist/standalone/,
// then asks it once whether it is healthy. That first request opens the
// database, applies any new migrations and, on a new install, prints the
// setup code for the first account. If that fails, for example because the
// data directory cannot be written to, the server stops here with the reason
// instead of staying up and answering every request with an error.
//
// Settings are environment variables; docs/self-hosting.md lists them.
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 16)) {
  console.error(
    `[sales-studio] Node.js 22.16 or later is needed. This is ${process.version}.`,
  );
  process.exit(1);
}

// Node marks its built-in SQLite module as experimental and says so on every
// start. Sales Studio depends on it deliberately, so that one notice is
// dropped; every other warning still prints.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const text = typeof warning === "string" ? warning : warning?.message;
  if (text?.startsWith("SQLite is an experimental feature")) return;
  return emitWarning.call(process, warning, ...rest);
};

const server = path.resolve(
  import.meta.dirname,
  "../dist/standalone/server.js",
);
if (!existsSync(server)) {
  console.error(
    "[sales-studio] The server has not been built yet. Run `pnpm build:standalone` first.",
  );
  process.exit(1);
}

// Stop promptly when asked to (Ctrl+C, `docker stop`, `systemctl stop`).
// Closing the database first folds its write-ahead log back into the one
// .sqlite file, so a copy of the data directory taken afterwards is complete.
// Every database write is finished before this can run: they are synchronous.
let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    console.log("[sales-studio] Stopping.");
    try {
      globalThis.__salesStudioStandalone?.db?.close();
    } catch {
      // Already closed, or never opened.
    }
    process.exit(0);
  });

process.env.PORT ||= "3000";
const host = process.env.HOST || "0.0.0.0";
// Where this process can reach the server it is about to start.
const local = `http://${host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host.includes(":") ? `[${host}]` : host}:${process.env.PORT}`;

await import(pathToFileURL(server).href);

const deadline = Date.now() + 30_000;
for (;;) {
  let response;
  try {
    response = await fetch(`${local}/api/health`, {
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Not listening yet.
  }
  if (response?.ok) break;
  if (response || Date.now() > deadline) {
    console.error(
      response
        ? "[sales-studio] The server started but its health check failed. The reason is in the lines above."
        : "[sales-studio] The server did not start within 30 seconds.",
    );
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
}
console.log(
  `[sales-studio] Ready. Data directory: ${path.resolve(process.env.SALES_STUDIO_DATA_DIR || "data")}`,
);
