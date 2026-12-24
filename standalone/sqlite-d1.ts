// The application's database, on a local SQLite file.
//
// Sales Studio talks to its database through Cloudflare's D1 API. This class
// provides the part of that API the application uses, on top of the SQLite
// engine built into Node.js (`node:sqlite`), so the same route handlers run
// unchanged on a plain server. It is one connection in one process: every
// call below is synchronous underneath, so a batch cannot interleave with
// another request.
import {
  DatabaseSync,
  type SQLInputValue,
  type StatementSync,
} from "node:sqlite";

type Meta = {
  changes: number;
  last_row_id: number;
  duration: number;
  rows_read: number;
  rows_written: number;
};
export type Result<T = Record<string, unknown>> = {
  results: T[];
  success: true;
  meta: Meta;
};

// D1 accepts booleans and ArrayBuffers and refuses undefined; SQLite itself
// takes neither booleans nor bare ArrayBuffers.
function toSqlite(value: unknown, position: number): SQLInputValue {
  if (value === null) return null;
  switch (typeof value) {
    case "string":
    case "number":
    case "bigint":
      return value;
    case "boolean":
      return value ? 1 : 0;
  }
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value))
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new TypeError(
    `D1_TYPE_ERROR: Type '${typeof value}' not supported for value at position ${position}`,
  );
}

const WRITES_ROWS = /\b(insert|update|delete|replace)\b/i;

export class SqliteStatement {
  constructor(
    private readonly owner: SqliteD1,
    readonly sql: string,
    readonly values: SQLInputValue[] = [],
  ) {}
  bind(...values: unknown[]) {
    return new SqliteStatement(
      this.owner,
      this.sql,
      values.map((value, index) => toSqlite(value, index + 1)),
    );
  }
  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.owner.first(this);
    if (!row) return null;
    if (column === undefined) return row as T;
    if (!(column in row))
      throw new Error(`D1_ERROR: Column not found (${column})`);
    return row[column] as T;
  }
  async all<T = Record<string, unknown>>() {
    return this.owner.execute<T>(this);
  }
  async run<T = Record<string, unknown>>() {
    return this.owner.execute<T>(this);
  }
  async raw<T = unknown[]>() {
    return this.owner
      .execute(this)
      .results.map((row) => Object.values(row)) as T[];
  }
}

export class SqliteD1 {
  private readonly db: DatabaseSync;
  private readonly prepared = new Map<string, StatementSync>();

  constructor(file: string) {
    this.db = new DatabaseSync(file);
    // WAL keeps readers and the writer from blocking each other and survives
    // a crash; synchronous stays at its default (FULL), so a committed write
    // is on disk before the request is answered.
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA busy_timeout = 5000");
  }

  prepare(sql: string) {
    return new SqliteStatement(this, sql);
  }

  /** Runs the statements in one transaction: all of them apply, or none. */
  async batch<T = Record<string, unknown>>(statements: SqliteStatement[]) {
    return this.transaction(() => statements.map((s) => this.execute<T>(s)));
  }

  async exec(sql: string) {
    const started = performance.now();
    this.db.exec(sql);
    return { count: 1, duration: performance.now() - started };
  }

  /** Runs `work` in a transaction and rolls back if it throws. */
  transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = work();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  /** Runs SQL that may hold several statements. For the migration runner. */
  script(sql: string) {
    this.db.exec(sql);
  }

  close() {
    this.prepared.clear();
    this.db.close();
  }

  first(statement: SqliteStatement) {
    const prepared = this.statement(statement.sql);
    if (prepared.columns().length === 0) {
      prepared.run(...statement.values);
      return undefined;
    }
    const row = prepared.get(...statement.values);
    return row && plain(row);
  }

  execute<T = Record<string, unknown>>(statement: SqliteStatement): Result<T> {
    const prepared = this.statement(statement.sql);
    const started = performance.now();
    if (prepared.columns().length === 0) {
      const info = prepared.run(...statement.values);
      return result<T>([], started, Number(info.changes), info.lastInsertRowid);
    }
    const rows = prepared.all(...statement.values).map(plain) as T[];
    // A statement that returns rows is a read, unless it is a write with a
    // RETURNING clause; only then does the change counter belong to it.
    const changes = WRITES_ROWS.test(statement.sql)
      ? Number(
          (this.statement("SELECT changes() AS n").get() as { n: number }).n,
        )
      : 0;
    return result<T>(rows, started, changes, 0);
  }

  private statement(sql: string) {
    let prepared = this.prepared.get(sql);
    if (!prepared) {
      // The application's SQL is a fixed set of strings, apart from IN lists
      // of varying length; the cap only stops those from growing for ever.
      if (this.prepared.size >= 500) this.prepared.clear();
      prepared = this.db.prepare(sql);
      this.prepared.set(sql, prepared);
    }
    return prepared;
  }
}

// SQLite hands rows back as objects without a prototype. The hosted database
// returns ordinary objects, and code written against it may rely on that.
function plain(row: Record<string, unknown>): Record<string, unknown> {
  return { ...row };
}

function result<T>(
  results: T[],
  started: number,
  changes: number,
  lastRowId: number | bigint,
): Result<T> {
  return {
    results,
    success: true,
    meta: {
      changes,
      last_row_id: Number(lastRowId),
      duration: performance.now() - started,
      rows_read: results.length,
      rows_written: changes,
    },
  };
}
