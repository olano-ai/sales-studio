// Builds Sales Studio as a plain Node.js server, for running on your own
// machine or server. The default config (vite.config.ts) builds the
// Cloudflare Worker that ChatGPT Sites hosts.
//
//   pnpm build:standalone     writes dist/standalone/
//   pnpm start:standalone     runs it
//
// Three things differ from the default build:
//
//   1. There is no Cloudflare or Sites plugin.
//   2. The application's `cloudflare:workers` import, which is where it gets
//      its database and file storage, resolves to standalone/bindings.ts.
//      That module also provides the built-in accounts.
//   3. The module that reads a hosting platform's identity headers is left
//      out, so this server cannot be told who someone is by a header.
import path from "node:path";
import vinext from "vinext";
import { defineConfig } from "vite";

// next.config.ts reads this to ask for the self-hosting output.
process.env.SALES_STUDIO_TARGET = "standalone";

export default defineConfig({
  plugins: [vinext()],
  resolve: {
    alias: [
      {
        find: /^cloudflare:workers$/,
        replacement: path.resolve(
          import.meta.dirname,
          "standalone/bindings.ts",
        ),
      },
      {
        find: /^@\/app\/chatgpt-auth$/,
        replacement: path.resolve(
          import.meta.dirname,
          "standalone/no-host-identity.ts",
        ),
      },
    ],
  },
});
