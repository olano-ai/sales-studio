#!/usr/bin/env node
// Account housekeeping for whoever runs a standalone Sales Studio server.
//
//   node standalone/admin.mjs accounts
//       Lists the accounts.
//
//   node standalone/admin.mjs reset-link <email>
//       Prints a link that lets that person choose a new password. It works
//       once and expires in 24 hours. This is the way back in for the
//       workspace owner, who has nobody to ask for a reset link.
//
//   node standalone/admin.mjs remove-access <email>
//       Signs that person out everywhere and stops them signing in again.
//       Their work stays. A reset link gives the access back.
//
// It works on the data directory directly (SALES_STUDIO_DATA_DIR, or ./data),
// so being able to run it is the same as being able to read the database.
// The server can stay running.
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const text = typeof warning === "string" ? warning : warning?.message;
  if (text?.startsWith("SQLite is an experimental feature")) return;
  return emitWarning.call(process, warning, ...rest);
};
const { DatabaseSync } = await import("node:sqlite");

function fail(message) {
  console.error(message);
  process.exit(1);
}

const [command, argument] = process.argv.slice(2);
const dataDir = path.resolve(process.env.SALES_STUDIO_DATA_DIR || "data");
const file = path.join(dataDir, "sales-studio.sqlite");
if (!["accounts", "reset-link", "remove-access"].includes(command))
  fail(
    "Usage:\n  node standalone/admin.mjs accounts\n  node standalone/admin.mjs reset-link <email>\n  node standalone/admin.mjs remove-access <email>",
  );
if (!existsSync(file))
  fail(
    `There is no database at ${file}.\nStart the server once to create it, or set SALES_STUDIO_DATA_DIR to its data directory.`,
  );

const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout = 5000");

if (command === "accounts") {
  const rows = db
    .prepare(
      "SELECT a.email, a.name, a.created_at, a.password_hash = 'removed' AS removed, COALESCE(m.role, '') AS role, CASE WHEN w.owner_id = a.id THEN 'owner' ELSE '' END AS owner FROM accounts a LEFT JOIN members m ON m.user_id = a.id LEFT JOIN workspaces w ON w.id = m.workspace_id ORDER BY a.created_at",
    )
    .all();
  if (!rows.length)
    console.log(
      "No accounts yet. Open the site to create the first one with the setup code from the server log.",
    );
  for (const row of rows)
    console.log(
      [
        row.email,
        row.name,
        [row.role, row.owner, row.removed ? "no access" : ""]
          .filter(Boolean)
          .join(", ") || "no workspace",
        `since ${row.created_at.slice(0, 10)}`,
      ].join("  |  "),
    );
} else {
  const email = (argument || "").trim().toLowerCase();
  if (!email) fail(`Usage: node standalone/admin.mjs ${command} <email>`);
  const account = db
    .prepare("SELECT id, email FROM accounts WHERE email = ?")
    .get(email);
  if (!account)
    fail(
      `There is no account for ${email}. Run "node standalone/admin.mjs accounts" to list them.`,
    );
}

if (command === "remove-access") {
  const account = db
    .prepare("SELECT id, email FROM accounts WHERE email = ?")
    .get(argument.trim().toLowerCase());
  // What standalone/accounts.ts does for the owner's "Remove access" button.
  db.exec("BEGIN IMMEDIATE");
  db.prepare(
    "UPDATE accounts SET password_hash = 'removed', password_changed_at = ? WHERE id = ?",
  ).run(new Date().toISOString(), account.id);
  db.prepare("DELETE FROM sessions WHERE account_id = ?").run(account.id);
  db.prepare("DELETE FROM password_resets WHERE account_id = ?").run(
    account.id,
  );
  db.exec("COMMIT");
  console.log(
    `${account.email} is signed out everywhere and can no longer sign in. Their work is kept.\nTo give the access back: node standalone/admin.mjs reset-link ${account.email}`,
  );
}

if (command === "reset-link") {
  const account = db
    .prepare("SELECT id, email FROM accounts WHERE email = ?")
    .get(argument.trim().toLowerCase());
  // The same link the workspace owner can make for a teammate in Settings;
  // standalone/accounts.ts checks it when it is opened.
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
  db.exec("BEGIN IMMEDIATE");
  db.prepare("DELETE FROM password_resets WHERE account_id = ?").run(
    account.id,
  );
  db.prepare(
    "INSERT INTO password_resets (token_hash, account_id, expires_at) VALUES (?, ?, ?)",
  ).run(
    createHash("sha256").update(token).digest("hex"),
    account.id,
    expiresAt,
  );
  db.exec("COMMIT");
  let site = "";
  try {
    site = new URL(process.env.SALES_STUDIO_URL || "").origin;
  } catch {
    // Not set: say where the link goes instead.
  }
  console.log(
    `Password link for ${account.email}. It works once and expires in 24 hours.\nWhoever opens it can sign in as this person, so pass it on privately.\n`,
  );
  console.log(
    site
      ? `  ${site}/?reset=${token}`
      : `  /?reset=${token}\n\nPut the address of your Sales Studio in front of it, for example https://sales.example.com/?reset=...`,
  );
}
db.close();
