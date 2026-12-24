// Applies the checked-in Drizzle migrations to the local D1 database that
// `pnpm dev` and `pnpm start` read. It only ever touches local state under
// `.wrangler/`; a hosted database is migrated by the hosting platform.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { projectRoot } from "./sites-env.mjs";

// These two values must match the local D1 binding in vite.config.ts. Miniflare
// derives the local database file from the ID, so a mismatch would migrate a
// database the app never opens.
const LOCAL_DATABASE_NAME = "site-creator-d1";
const LOCAL_DATABASE_ID = "00000000-0000-4000-8000-000000000000";

const { d1 } = JSON.parse(
  readFileSync(path.join(projectRoot, ".openai/hosting.json"), "utf8"),
);
if (!d1) {
  console.error(
    "No D1 binding is set in .openai/hosting.json; nothing to migrate.",
  );
  process.exit(1);
}

// Wrangler needs a configuration file to find the binding and the migrations.
// The app keeps its local bindings inline in vite.config.ts, so write a small
// one into the ignored `.wrangler/` directory instead of adding one to the tree.
const stateDirectory = path.join(projectRoot, ".wrangler");
const configPath = path.join(stateDirectory, "local-migrations.json");
mkdirSync(stateDirectory, { recursive: true });
writeFileSync(
  configPath,
  `${JSON.stringify(
    {
      name: "olano-sales-studio-local",
      compatibility_date: "2026-05-15",
      d1_databases: [
        {
          binding: d1,
          database_name: LOCAL_DATABASE_NAME,
          database_id: LOCAL_DATABASE_ID,
          migrations_dir: path.join(projectRoot, "drizzle"),
        },
      ],
    },
    null,
    2,
  )}\n`,
);

const result = spawnSync(
  process.execPath,
  [
    path.join(projectRoot, "node_modules/wrangler/bin/wrangler.js"),
    "d1",
    "migrations",
    "apply",
    d1,
    "--local",
    "--persist-to",
    path.join(stateDirectory, "state"),
    "--config",
    configPath,
  ],
  // CI=true makes Wrangler apply without an interactive confirmation.
  { stdio: "inherit", env: { ...process.env, CI: "true" } },
);
if (result.error) throw result.error;
process.exit(result.status ?? 1);
