/// <reference types="vite/client" />
// What the standalone server provides in place of the hosting platform.
//
// The application imports its database, its file storage and its optional AI
// settings from `cloudflare:workers`. The standalone build points that import
// at this module (see vite.standalone.config.ts), which supplies the same
// three things from the machine it runs on:
//
//   DB        a SQLite file          <data dir>/sales-studio.sqlite
//   BUCKET    a folder               <data dir>/files/
//   ACCOUNTS  email and password sign-in, kept in the same database
//   PUBLIC_URL, OPENAI_API_KEY, OPENAI_MODEL    environment variables
//
// The data directory is SALES_STUDIO_DATA_DIR, or `./data` when unset.
// docs/self-hosting.md lists every setting.
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Accounts } from "../lib/accounts";
import { createAccounts, newSetupCode, normaliseSetupCode } from "./accounts";
import { DiskBucket } from "./disk-bucket";
import { migrate, type Migration } from "./migrate";
import { SqliteD1 } from "./sqlite-d1";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 16))
  throw new Error(
    `Sales Studio needs Node.js 22.16 or later to run as a standalone server. This is ${process.version}.`,
  );

// The migrations are compiled into the server bundle, so the server needs no
// `drizzle/` folder beside it at run time.
const migrations: Migration[] = Object.entries(
  import.meta.glob<string>("../drizzle/*.sql", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).map(([file, sql]) => ({ name: path.basename(file), sql }));

export const dataDir = path.resolve(
  process.env.SALES_STUDIO_DATA_DIR || "data",
);

// One database connection and one bucket per process, also when the bundler
// has placed this module in more than one chunk.
type Shared = {
  db?: SqliteD1;
  bucket?: DiskBucket;
  accounts?: Accounts;
  setupCode?: string;
  publicUrl?: string | null;
};
const globals = globalThis as typeof globalThis & {
  __salesStudioStandalone?: Shared;
};
const shared = (globals.__salesStudioStandalone ??= {});

function openDatabase() {
  mkdirSync(dataDir, { recursive: true });
  const db = new SqliteD1(path.join(dataDir, "sales-studio.sqlite"));
  const applied = migrate(db, migrations);
  if (applied.length)
    console.log(`[sales-studio] applied migrations: ${applied.join(", ")}`);
  return db;
}

function database() {
  return (shared.db ??= openDatabase());
}

// The address people open the site at, for example https://sales.example.com.
// Needed when a reverse proxy sits in front of the server, because the server
// then cannot see that address for itself. A value that is not a web address
// stops the server, so a typing mistake cannot quietly weaken the checks that
// depend on it.
function publicUrl() {
  if (shared.publicUrl !== undefined) return shared.publicUrl ?? undefined;
  const value = process.env.SALES_STUDIO_URL?.trim();
  if (!value) {
    shared.publicUrl = null;
    return undefined;
  }
  let url: URL | undefined;
  try {
    url = new URL(value);
  } catch {
    // Reported below.
  }
  if (!url || !/^https?:$/.test(url.protocol))
    throw new Error(
      `SALES_STUDIO_URL must be a web address such as https://sales.example.com. It is set to "${value}".`,
    );
  return (shared.publicUrl = url.origin);
}

// The first account is created on the setup screen, which asks for this code.
// It is printed here, in the server log, so that only someone who runs the
// server can claim a new install. SALES_STUDIO_SETUP_CODE sets it in advance.
function setupCode() {
  if (shared.setupCode) return shared.setupCode;
  const chosen = process.env.SALES_STUDIO_SETUP_CODE?.trim();
  if (chosen && normaliseSetupCode(chosen).length >= 8)
    return (shared.setupCode = chosen);
  if (chosen)
    console.warn(
      "[sales-studio] SALES_STUDIO_SETUP_CODE is too short (it needs 8 letters or digits) and was ignored.",
    );
  return (shared.setupCode = newSetupCode());
}

function accounts() {
  if (shared.accounts) return shared.accounts;
  const service = createAccounts(database() as unknown as D1Database, {
    setupCode,
  });
  void service.setupRequired().then((required) => {
    if (!required) return;
    const code = setupCode();
    console.log(
      process.env.SALES_STUDIO_SETUP_CODE?.trim() === code
        ? "[sales-studio] No account exists yet. Open the site and create the first one with the setup code from SALES_STUDIO_SETUP_CODE."
        : `[sales-studio] No account exists yet. Open the site and create the first one with this setup code: ${code}`,
    );
  });
  return (shared.accounts = service);
}

export const env = {
  get DB() {
    return database() as unknown as D1Database;
  },
  get ACCOUNTS() {
    return accounts();
  },
  get PUBLIC_URL() {
    return publicUrl();
  },
  get BUCKET() {
    return (shared.bucket ??= new DiskBucket(
      path.join(dataDir, "files"),
    )) as unknown as R2Bucket;
  },
  get OPENAI_API_KEY() {
    return process.env.OPENAI_API_KEY || undefined;
  },
  get OPENAI_MODEL() {
    return process.env.OPENAI_MODEL || undefined;
  },
};
