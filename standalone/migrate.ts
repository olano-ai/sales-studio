// Applies the checked-in SQL migrations to the standalone server's database.
//
// Each file in `drizzle/` runs once, in name order, inside a transaction, and
// is then recorded in `_migrations`. Starting the server is therefore also
// the upgrade step: a new release brings its migrations with it.
import type { SqliteD1 } from "./sqlite-d1";

export type Migration = { name: string; sql: string };

export function migrate(db: SqliteD1, migrations: Migration[]) {
  db.script(
    "CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const applied = new Set(
    db
      .execute<{ name: string }>(db.prepare("SELECT name FROM _migrations"))
      .results.map((row) => row.name),
  );
  const pending = [...migrations]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((migration) => !applied.has(migration.name));
  for (const migration of pending)
    db.transaction(() => {
      db.script(migration.sql);
      db.execute(
        db
          .prepare("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)")
          .bind(migration.name, new Date().toISOString()),
      );
    });
  return pending.map((migration) => migration.name);
}
