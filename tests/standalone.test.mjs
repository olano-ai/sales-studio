import test, { after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";

// The standalone server: its database and file storage, its built-in
// accounts, and the real route handlers running on top of them. Nothing is
// replaced here except the web framework's request plumbing (next/headers),
// so these tests exercise the same SQLite file and the same folder on disk
// that a real install uses.
const root = path.resolve(import.meta.dirname, ".."),
  require = createRequire(import.meta.url);
const temporary = [];
const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sales-studio-test-"));
  temporary.push(dir);
  return dir;
};
after(() => {
  for (const dir of temporary) fs.rmSync(dir, { recursive: true, force: true });
});

// What the current request carries. Route handlers read it through the
// next/headers stand-in below, as they read the real request in production.
let current = { headers: {}, cookies: {} };

/** Loads the project's TypeScript with its own module cache and `env`. */
function loader(env) {
  const cache = new Map();
  const load = (file) => {
    file = path.resolve(file);
    if (!path.extname(file)) file += ".ts";
    if (cache.has(file)) return cache.get(file).exports;
    const loaded = { exports: {} };
    cache.set(file, loaded);
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText;
    const localRequire = (name) => {
      if (name === "cloudflare:workers") return { env };
      if (name === "next/headers")
        return {
          headers: async () => new Headers(current.headers),
          cookies: async () => ({
            get: (key) =>
              current.cookies[key]
                ? { value: current.cookies[key] }
                : undefined,
          }),
        };
      if (name === "next/navigation")
        return {
          redirect: () => {
            throw new Error("Unexpected redirect");
          },
        };
      if (name.startsWith("@/")) return load(path.join(root, name.slice(2)));
      if (name.startsWith("."))
        return load(path.resolve(path.dirname(file), name));
      return require(name);
    };
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`, {
      filename: file,
    })(localRequire, loaded, loaded.exports);
    return loaded.exports;
  };
  return load;
}

const plain = loader({});
const { SqliteD1 } = plain(path.join(root, "standalone/sqlite-d1.ts")),
  { DiskBucket } = plain(path.join(root, "standalone/disk-bucket.ts")),
  { migrate } = plain(path.join(root, "standalone/migrate.ts")),
  accountsModule = plain(path.join(root, "standalone/accounts.ts")),
  { HttpError } = plain(path.join(root, "lib/errors.ts"));
const migrations = fs
  .readdirSync(path.join(root, "drizzle"))
  .filter((f) => f.endsWith(".sql"))
  .map((name) => ({
    name,
    sql: fs.readFileSync(path.join(root, "drizzle", name), "utf8"),
  }));

function freshDatabase(dir = tempDir()) {
  const db = new SqliteD1(path.join(dir, "sales-studio.sqlite"));
  migrate(db, migrations);
  return db;
}

async function refused(promise, status, pattern) {
  await assert.rejects(promise, (error) => {
    assert(error instanceof HttpError, `expected a refusal, got ${error}`);
    assert.equal(error.status, status, error.message);
    if (pattern) assert.match(error.message, pattern);
    return true;
  });
}

const CODE = "ABCD-EFGH-JKLM-NPQR";
const OWNER = {
  name: "Ada Owner",
  email: "ada@example.com",
  password: "correct horse battery",
};

/** A database, its accounts, and a clock the test can move. */
function accountsFixture() {
  const db = freshDatabase();
  const clock = { now: Date.parse("2026-01-01T00:00:00Z") };
  const accounts = accountsModule.createAccounts(db, {
    setupCode: () => CODE,
    now: () => clock.now,
  });
  return { db, accounts, clock };
}
const DAY = 86_400_000;

test("database: reads, writes and counts behave as the application expects", async () => {
  const db = new SqliteD1(":memory:");
  await db.exec(
    "CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT, done INTEGER)",
  );
  const insert = db.prepare("INSERT INTO notes (id,body,done) VALUES (?,?,?)");
  const first = await insert.bind("a", "first", false).run();
  assert.equal(first.success, true);
  assert.equal(first.meta.changes, 1);
  await insert.bind("b", "second", true).run();

  assert.deepEqual(
    {
      ...(await db
        .prepare("SELECT * FROM notes WHERE id = ?")
        .bind("b")
        .first()),
    },
    { id: "b", body: "second", done: 1 },
    "a boolean is stored as 1 or 0, as on the hosted database",
  );
  assert.equal(
    await db.prepare("SELECT * FROM notes WHERE id = ?").bind("zz").first(),
    null,
  );
  assert.equal(
    await db
      .prepare("SELECT body FROM notes WHERE id = ?")
      .bind("a")
      .first("body"),
    "first",
  );
  const all = await db.prepare("SELECT id FROM notes ORDER BY id").all();
  assert.deepEqual(
    all.results.map((r) => r.id),
    ["a", "b"],
  );
  assert.equal(all.meta.changes, 0, "a read reports no changes");

  const none = await db
    .prepare("UPDATE notes SET body = ? WHERE id = ?")
    .bind("x", "zz")
    .run();
  assert.equal(none.meta.changes, 0);
  const both = await db.prepare("UPDATE notes SET done = ?").bind(true).run();
  assert.equal(both.meta.changes, 2);
  const returned = await db
    .prepare("DELETE FROM notes WHERE id = ? RETURNING id")
    .bind("a")
    .all();
  assert.deepEqual(
    returned.results.map((r) => r.id),
    ["a"],
  );
  assert.equal(returned.meta.changes, 1);

  assert.throws(
    () => insert.bind("c", undefined, 0),
    /not supported/,
    "undefined is refused, not stored",
  );
  db.close();
});

test("database: a batch applies completely or not at all", async () => {
  const db = new SqliteD1(":memory:");
  await db.exec("CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT)");
  const insert = db.prepare("INSERT INTO notes (id,body) VALUES (?,?)");
  const results = await db.batch([
    insert.bind("a", "1"),
    insert.bind("b", "2"),
  ]);
  assert.deepEqual(
    results.map((r) => r.meta.changes),
    [1, 1],
  );
  await assert.rejects(
    db.batch([insert.bind("c", "3"), insert.bind("a", "duplicate key")]),
    /UNIQUE/,
  );
  const ids = (
    await db.prepare("SELECT id FROM notes ORDER BY id").all()
  ).results.map((r) => r.id);
  assert.deepEqual(
    ids,
    ["a", "b"],
    "the first statement of the failed batch was rolled back",
  );
  // The connection is usable again: no transaction was left open.
  await insert.bind("d", "4").run();
  db.close();
});

test("migrations: each runs once, in order, and a restart applies nothing", () => {
  const dir = tempDir();
  const db = new SqliteD1(path.join(dir, "sales-studio.sqlite"));
  assert.deepEqual(
    migrate(db, [...migrations].reverse()),
    migrations.map((m) => m.name).sort(),
  );
  assert.deepEqual(migrate(db, migrations), []);
  db.close();
  const reopened = new SqliteD1(path.join(dir, "sales-studio.sqlite"));
  assert.deepEqual(
    migrate(reopened, migrations),
    [],
    "the record of applied migrations is on disk",
  );
  for (const table of [
    "workspaces",
    "members",
    "records",
    "accounts",
    "sessions",
    "password_resets",
  ])
    assert(
      reopened.first(
        reopened
          .prepare("SELECT name FROM sqlite_master WHERE name = ?")
          .bind(table),
      ),
      `${table} exists`,
    );
  // A migration that fails leaves no trace and is not recorded.
  assert.throws(() =>
    migrate(reopened, [
      ...migrations,
      {
        name: "9999_broken.sql",
        sql: "CREATE TABLE half (id TEXT); THIS IS NOT SQL;",
      },
    ]),
  );
  assert.equal(
    reopened.first(
      reopened.prepare("SELECT name FROM sqlite_master WHERE name = 'half'"),
    ),
    undefined,
  );
  reopened.close();
});

test("files: stored on disk and read back whole or by byte range", async () => {
  const dir = tempDir(),
    bucket = new DiskBucket(dir);
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  await bucket.put("ws_1/session_2/video/0", bytes, {
    httpMetadata: { contentType: "video/webm" },
  });
  const whole = await bucket.get("ws_1/session_2/video/0");
  assert.equal(whole.size, 256);
  assert.deepEqual(new Uint8Array(await whole.arrayBuffer()), bytes);
  const streamed = await bucket.get("ws_1/session_2/video/0");
  assert.deepEqual(
    new Uint8Array(await new Response(streamed.body).arrayBuffer()),
    bytes,
  );

  const part = await bucket.get("ws_1/session_2/video/0", {
    range: { offset: 10, length: 5 },
  });
  assert.deepEqual(
    [...new Uint8Array(await new Response(part.body).arrayBuffer())],
    [10, 11, 12, 13, 14],
  );
  const tail = await bucket.get("ws_1/session_2/video/0", {
    range: { suffix: 3 },
  });
  assert.deepEqual(
    [...new Uint8Array(await tail.arrayBuffer())],
    [253, 254, 255],
  );
  const past = await bucket.get("ws_1/session_2/video/0", {
    range: { offset: 250, length: 100 },
  });
  assert.equal(
    new Uint8Array(await past.arrayBuffer()).length,
    6,
    "a range is cut at the end of the file",
  );

  assert.equal(await bucket.get("ws_1/session_2/video/1"), null);
  await bucket.put("ws_1/session_2/video/0", new Uint8Array([9]));
  assert.equal(
    (await bucket.get("ws_1/session_2/video/0")).size,
    1,
    "a second put replaces the file",
  );
  await bucket.put("ws_1/session_2/audio/0", new Uint8Array([1, 2]));
  await bucket.delete([
    "ws_1/session_2/video/0",
    "ws_1/session_2/audio/0",
    "ws_1/never/existed",
  ]);
  assert.equal(await bucket.get("ws_1/session_2/video/0"), null);
  assert.equal(await bucket.get("ws_1/session_2/audio/0"), null);
  const left = fs
    .readdirSync(dir, { recursive: true })
    .filter((f) => fs.statSync(path.join(dir, f)).isFile());
  assert.deepEqual(left, [], "no file, whole or partial, is left behind");
});

test("files: a key cannot reach outside the storage folder", async () => {
  const outer = tempDir(),
    dir = path.join(outer, "files");
  fs.writeFileSync(path.join(outer, "secret.txt"), "do not read");
  const bucket = new DiskBucket(dir);
  for (const key of [
    "../secret.txt",
    "a/../../secret.txt",
    "/etc/passwd",
    "a//b",
    "a/./b",
    "",
    "a\\..\\b",
    "a/b\0c",
  ]) {
    await assert.rejects(
      bucket.get(key),
      /Invalid object key/,
      `get ${JSON.stringify(key)}`,
    );
    await assert.rejects(
      bucket.put(key, new Uint8Array([1])),
      /Invalid object key/,
      `put ${JSON.stringify(key)}`,
    );
    await assert.rejects(
      bucket.delete(key),
      /Invalid object key/,
      `delete ${JSON.stringify(key)}`,
    );
  }
  assert.equal(
    fs.readFileSync(path.join(outer, "secret.txt"), "utf8"),
    "do not read",
  );
  // A name with unusual characters stays one file inside the folder.
  await bucket.put("ws/évidence %2e%2e/x", new Uint8Array([7]));
  assert.equal((await bucket.get("ws/évidence %2e%2e/x")).size, 1);
  assert.deepEqual(fs.readdirSync(outer).sort(), ["files", "secret.txt"]);
});

test("passwords are stored as salted scrypt hashes", async () => {
  const one = await accountsModule.hashPassword(OWNER.password),
    two = await accountsModule.hashPassword(OWNER.password);
  assert.match(one, /^scrypt\$32768\$8\$3\$[\w-]{22}\$[\w-]{43}$/);
  assert.notEqual(one, two, "the same password hashes differently each time");
  assert(!one.includes(OWNER.password));
  assert.deepEqual(await accountsModule.verifyPassword(OWNER.password, one), {
    ok: true,
    stale: false,
  });
  assert.equal(
    (await accountsModule.verifyPassword(OWNER.password + "x", one)).ok,
    false,
  );
  assert.equal(
    (await accountsModule.verifyPassword(OWNER.password, "not a hash")).ok,
    false,
  );
  assert.equal(
    (
      await accountsModule.verifyPassword(
        OWNER.password,
        "scrypt$1e99$8$3$abc$def",
      )
    ).ok,
    false,
  );
});

test("the first account needs the setup code and can be created only once", async () => {
  const { db, accounts } = accountsFixture();
  assert.equal(await accounts.setupRequired(), true);
  await refused(
    accounts.setup({ ...OWNER, code: "WRONG-CODE-0000-0000" }),
    403,
    /setup code/,
  );
  await refused(accounts.setup({ ...OWNER, code: "" }), 403);
  await refused(
    accounts.setup({ ...OWNER, code: CODE, password: "too short" }),
    422,
    /at least 12/,
  );
  assert.equal(
    await accounts.setupRequired(),
    true,
    "a refused setup creates nothing",
  );

  // Typed in lower case and without the dashes is the same code.
  const session = await accounts.setup({
    ...OWNER,
    email: " Ada@Example.COM ",
    code: "abcdefghjklmnpqr",
  });
  assert.equal(session.account.email, OWNER.email);
  assert.equal(await accounts.setupRequired(), false);
  const stored = await db.prepare("SELECT * FROM accounts").all();
  assert.equal(stored.results.length, 1);
  assert.match(stored.results[0].password_hash, /^scrypt\$/);
  assert.equal(
    JSON.stringify(stored.results).includes(OWNER.password),
    false,
    "the password is not in the database",
  );
  assert.equal(
    JSON.stringify(
      (await db.prepare("SELECT * FROM sessions").all()).results,
    ).includes(session.token),
    false,
    "the session token is not in the database",
  );

  await refused(
    accounts.setup({
      name: "Mallory",
      email: "m@example.com",
      password: "another long password",
      code: CODE,
    }),
    409,
  );
  assert.equal(
    (await db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    1,
  );
});

test("ten wrong setup codes pause setup", async () => {
  const { accounts, clock } = accountsFixture();
  for (let i = 0; i < 10; i++)
    await refused(accounts.setup({ ...OWNER, code: `WRONG${i}` }), 403);
  await refused(accounts.setup({ ...OWNER, code: CODE }), 429, /15 minutes/);
  clock.now += 15 * 60_000 + 1;
  await accounts.setup({ ...OWNER, code: CODE });
});

test("sign-in: right password, wrong password, unknown address", async () => {
  const { accounts } = accountsFixture();
  await accounts.setup({ ...OWNER, code: CODE });
  const session = await accounts.signIn({
    email: "ADA@example.com ",
    password: OWNER.password,
  });
  assert.equal((await accounts.identify(session.token)).email, OWNER.email);
  const wrong = accounts.signIn({
      email: OWNER.email,
      password: "not the password!",
    }),
    unknown = accounts.signIn({
      email: "nobody@example.com",
      password: OWNER.password,
    });
  await refused(wrong, 401, /do not match/);
  await refused(unknown, 401, /do not match/);
  const messages = await Promise.all(
    [wrong, unknown].map((p) => p.catch((e) => e.message)),
  );
  assert.equal(
    messages[0],
    messages[1],
    "the refusal does not say whether the address has an account",
  );
  await refused(
    accounts.signIn({ email: OWNER.email, password: "x".repeat(5000) }),
    401,
  );

  assert.equal(await accounts.identify(undefined), null);
  assert.equal(await accounts.identify(""), null);
  assert.equal(await accounts.identify("made-up-token"), null);
  // The same token with its first character changed.
  const altered =
    (session.token[0] === "A" ? "B" : "A") + session.token.slice(1);
  assert.equal(await accounts.identify(altered), null);
  await accounts.signOut(session.token);
  assert.equal(
    await accounts.identify(session.token),
    null,
    "a signed-out session is gone",
  );
});

test("sign-in pauses after ten wrong passwords for an address, and resumes", async () => {
  const { accounts, clock } = accountsFixture();
  await accounts.setup({ ...OWNER, code: CODE });
  for (let i = 0; i < 10; i++)
    await refused(
      accounts.signIn({ email: OWNER.email, password: `wrong guess ${i}` }),
      401,
    );
  await refused(
    accounts.signIn({ email: OWNER.email, password: OWNER.password }),
    429,
    /Try again in 15 minutes/,
  );
  // Another address is not affected.
  await refused(
    accounts.signIn({
      email: "someone@example.com",
      password: "a wrong password",
    }),
    401,
  );
  clock.now += 14 * 60_000;
  await refused(
    accounts.signIn({ email: OWNER.email, password: OWNER.password }),
    429,
    /1 minute\./,
  );
  clock.now += 60_000 + 1;
  await accounts.signIn({ email: OWNER.email, password: OWNER.password });
  // A success wipes the count: nine more wrong guesses do not pause it.
  for (let i = 0; i < 9; i++)
    await refused(
      accounts.signIn({ email: OWNER.email, password: `wrong again ${i}` }),
      401,
    );
  await accounts.signIn({ email: OWNER.email, password: OWNER.password });
});

test("sessions end after 30 idle days, and after 90 days whatever happens", async () => {
  const { accounts, clock } = accountsFixture();
  const idle = await accounts.setup({ ...OWNER, code: CODE });
  assert.equal(idle.maxAge, 90 * 86_400);
  clock.now += 29 * DAY;
  const active = await accounts.signIn({
    email: OWNER.email,
    password: OWNER.password,
  });
  // `idle` was not used for 30 days; `active` is used every 20 days.
  clock.now += DAY + 1;
  assert.equal(await accounts.identify(idle.token), null, "unused for 30 days");
  assert(await accounts.identify(active.token));
  for (let day = 20; day <= 80; day += 20) {
    clock.now += 20 * DAY;
    assert(
      await accounts.identify(active.token),
      `still signed in after ${day} days of regular use`,
    );
  }
  clock.now += 10 * DAY + 1;
  assert.equal(
    await accounts.identify(active.token),
    null,
    "ended 90 days after sign-in despite regular use",
  );
});

/** An owner with a workspace, and an unused invitation for `email`. */
async function withInvitation(
  fixture,
  email = "ben@example.com",
  role = "adviser",
) {
  const { db, accounts, clock } = fixture;
  const owner = await accounts.setup({ ...OWNER, code: CODE });
  await db.batch([
    db
      .prepare(
        "INSERT INTO workspaces (id,name,owner_id,created_at) VALUES ('ws_1','Northside team',?,?)",
      )
      .bind(owner.account.id, "2026-01-01"),
    db
      .prepare(
        "INSERT INTO members (id,workspace_id,user_id,name,email,role,example) VALUES ('member_owner','ws_1',?,?,?,'manager',0)",
      )
      .bind(owner.account.id, OWNER.name, OWNER.email),
  ]);
  const invite =
    "invitation-token-".padEnd(40, "x") + Math.random().toString(36).slice(2);
  await db
    .prepare(
      "INSERT INTO invitations (token_hash,workspace_id,email,role,expires_at) VALUES (?,?,?,?,?)",
    )
    .bind(
      require("node:crypto").createHash("sha256").update(invite).digest("hex"),
      "ws_1",
      email,
      role,
      new Date(clock.now + 7 * DAY).toISOString(),
    )
    .run();
  return { owner, invite };
}

test("an invitation creates one account, in the inviting workspace, for the invited address", async () => {
  const fixture = accountsFixture(),
    { db, accounts } = fixture;
  const { invite } = await withInvitation(fixture);
  assert.deepEqual(await accounts.invitation(invite), {
    email: "ben@example.com",
    workspace: "Northside team",
  });
  assert.equal(
    await accounts.invitation("no-such-invitation-token-".padEnd(40, "y")),
    null,
  );
  await refused(
    accounts.register({
      invite: "no-such-invitation-token-".padEnd(40, "y"),
      name: "Eve",
      password: "a long enough password",
    }),
    403,
  );
  await refused(
    accounts.register({ invite, name: "Ben", password: "short" }),
    422,
  );
  assert.equal(
    (await db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    1,
    "refused registrations create nothing",
  );

  const session = await accounts.register({
    invite,
    name: "Ben Adviser",
    password: "three quiet green hills",
  });
  assert.equal(
    session.account.email,
    "ben@example.com",
    "the address comes from the invitation, not from the visitor",
  );
  const member = await db
    .prepare("SELECT * FROM members WHERE user_id = ?")
    .bind(session.account.id)
    .first();
  assert.equal(member.workspace_id, "ws_1");
  assert.equal(member.role, "adviser");
  assert.equal(member.email, "ben@example.com");
  assert.equal(
    (await accounts.identify(session.token)).userId,
    session.account.id,
  );

  assert.equal(
    await accounts.invitation(invite),
    null,
    "the invitation is used up",
  );
  await refused(
    accounts.register({
      invite,
      name: "Eve",
      password: "a long enough password",
    }),
    403,
  );
  assert.equal(
    (await db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    2,
  );
  assert.equal(
    (await db.prepare("SELECT COUNT(*) AS n FROM members").first()).n,
    2,
  );
});

test("an invitation that expired, or whose address already has an account, creates nothing", async () => {
  const expired = accountsFixture();
  const { invite } = await withInvitation(expired);
  expired.clock.now += 7 * DAY + 1;
  assert.equal(await expired.accounts.invitation(invite), null);
  await refused(
    expired.accounts.register({
      invite,
      name: "Ben",
      password: "three quiet green hills",
    }),
    403,
    /expired/,
  );

  const taken = accountsFixture();
  const again = await withInvitation(taken, OWNER.email, "manager");
  await refused(
    taken.accounts.register({
      invite: again.invite,
      name: "Imposter",
      password: "three quiet green hills",
    }),
    409,
    /already an account/,
  );
  assert.equal(
    (await taken.db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    1,
  );
  assert(
    await taken.accounts.invitation(again.invite),
    "the invitation is still there for the real owner of the address to accept after signing in",
  );
});

test("changing a password needs the current one and signs out everywhere else", async () => {
  const { accounts } = accountsFixture();
  const here = await accounts.setup({ ...OWNER, code: CODE });
  const elsewhere = await accounts.signIn({
    email: OWNER.email,
    password: OWNER.password,
  });
  await refused(
    accounts.changePassword({
      sessionToken: undefined,
      current: OWNER.password,
      next: "a new long password",
    }),
    401,
  );
  await refused(
    accounts.changePassword({
      sessionToken: here.token,
      current: "not my password!",
      next: "a new long password",
    }),
    403,
  );
  await refused(
    accounts.changePassword({
      sessionToken: here.token,
      current: OWNER.password,
      next: "short",
    }),
    422,
  );
  assert(
    await accounts.identify(elsewhere.token),
    "a refused change signs nobody out",
  );

  await accounts.changePassword({
    sessionToken: here.token,
    current: OWNER.password,
    next: "a new long password",
  });
  assert(await accounts.identify(here.token), "this session continues");
  assert.equal(
    await accounts.identify(elsewhere.token),
    null,
    "the other session ended",
  );
  await refused(
    accounts.signIn({ email: OWNER.email, password: OWNER.password }),
    401,
  );
  await accounts.signIn({
    email: OWNER.email,
    password: "a new long password",
  });
});

test("a password link works once, expires, and ends the account's sessions", async () => {
  const { accounts, clock } = accountsFixture();
  const old = await accounts.setup({ ...OWNER, code: CODE });
  await refused(accounts.createReset("acct_nobody"), 404);
  const first = await accounts.createReset(old.account.id);
  const second = await accounts.createReset(old.account.id);
  assert.equal(
    await accounts.reset(first.token),
    null,
    "a newer link replaces an older one",
  );
  assert.deepEqual(await accounts.reset(second.token), { email: OWNER.email });
  assert(
    await accounts.identify(old.token),
    "making a link changes nothing by itself",
  );
  await accounts.signIn({ email: OWNER.email, password: OWNER.password });

  await refused(
    accounts.resetPassword({ token: second.token, password: "short" }),
    422,
  );
  const session = await accounts.resetPassword({
    token: second.token,
    password: "chosen from the link",
  });
  assert.equal(session.account.email, OWNER.email);
  assert(await accounts.identify(session.token));
  assert.equal(
    await accounts.identify(old.token),
    null,
    "earlier sessions ended",
  );
  await refused(
    accounts.signIn({ email: OWNER.email, password: OWNER.password }),
    401,
  );
  await accounts.signIn({
    email: OWNER.email,
    password: "chosen from the link",
  });
  await refused(
    accounts.resetPassword({
      token: second.token,
      password: "used a second time",
    }),
    403,
  );

  const late = await accounts.createReset(old.account.id);
  clock.now += DAY + 1;
  assert.equal(await accounts.reset(late.token), null);
  await refused(
    accounts.resetPassword({
      token: late.token,
      password: "after it expired!",
    }),
    403,
    /expired/,
  );
  await accounts.signIn({
    email: OWNER.email,
    password: "chosen from the link",
  });
});

test("removing access signs the account out and blocks sign-in until a new password link is used", async () => {
  const { db, accounts } = accountsFixture();
  const session = await accounts.setup({ ...OWNER, code: CODE });
  const elsewhere = await accounts.signIn({
    email: OWNER.email,
    password: OWNER.password,
  });
  const pending = await accounts.createReset(session.account.id);
  assert.deepEqual(await accounts.withoutAccess(), []);
  await refused(accounts.removeAccess("acct_nobody"), 404);

  await accounts.removeAccess(session.account.id);
  assert.deepEqual(await accounts.withoutAccess(), [session.account.id]);
  assert.equal(await accounts.identify(session.token), null);
  assert.equal(await accounts.identify(elsewhere.token), null);
  assert.equal(
    await accounts.reset(pending.token),
    null,
    "a password link made earlier stops working",
  );
  await refused(
    accounts.resetPassword({
      token: pending.token,
      password: "through the old link!",
    }),
    403,
  );
  const blocked = await accounts
      .signIn({ email: OWNER.email, password: OWNER.password })
      .catch((e) => e),
    unknown = await accounts
      .signIn({ email: "nobody@example.com", password: OWNER.password })
      .catch((e) => e);
  assert.equal(blocked.status, 401);
  assert.equal(
    blocked.message,
    unknown.message,
    "the refusal does not say that the account exists",
  );
  // The stored marker is not a password: signing in with it does not work.
  await refused(
    accounts.signIn({ email: OWNER.email, password: "removed" }),
    401,
  );
  assert.equal(
    (await db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    1,
    "the account itself is kept",
  );

  const link = await accounts.createReset(session.account.id);
  const back = await accounts.resetPassword({
    token: link.token,
    password: "welcome back again",
  });
  assert.equal(back.account.id, session.account.id);
  assert.deepEqual(await accounts.withoutAccess(), []);
  await accounts.signIn({ email: OWNER.email, password: "welcome back again" });
  await refused(
    accounts.signIn({ email: OWNER.email, password: OWNER.password }),
    401,
  );
});

test("two requests at the same moment cannot both win", async () => {
  // Hashing a password takes a fifth of a second, which is plenty of time for
  // a second request to pass the same checks. Each of these is settled by the
  // database statement itself, not by the check before it.
  const outcome = async (promises) =>
    (await Promise.allSettled(promises))
      .map((r) =>
        r.status === "fulfilled"
          ? "ok"
          : r.reason instanceof HttpError
            ? r.reason.status
            : `unexpected: ${r.reason}`,
      )
      .sort();

  const setup = accountsFixture();
  assert.deepEqual(
    await outcome([
      setup.accounts.setup({ ...OWNER, code: CODE }),
      setup.accounts.setup({
        name: "Second",
        email: "second@example.com",
        password: "another long password",
        code: CODE,
      }),
    ]),
    [409, "ok"],
    "one first account",
  );
  assert.equal(
    (await setup.db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    1,
  );

  const invited = accountsFixture();
  const { invite } = await withInvitation(invited);
  assert.deepEqual(
    await outcome([
      invited.accounts.register({
        invite,
        name: "Ben",
        password: "three quiet green hills",
      }),
      invited.accounts.register({
        invite,
        name: "Not Ben",
        password: "somebody else's password",
      }),
    ]),
    [409, "ok"],
    "one account per invitation",
  );
  assert.equal(
    (await invited.db.prepare("SELECT COUNT(*) AS n FROM members").first()).n,
    2,
  );

  const link = accountsFixture();
  const owner = await link.accounts.setup({ ...OWNER, code: CODE });
  const { token } = await link.accounts.createReset(owner.account.id);
  const passwords = ["the first new password", "the second new password"];
  const settled = await Promise.allSettled(
    passwords.map((password) =>
      link.accounts.resetPassword({ token, password }),
    ),
  );
  assert.deepEqual(
    settled.map((r) => r.status).sort(),
    ["fulfilled", "rejected"],
    "one use per password link",
  );
  const won = settled.findIndex((r) => r.status === "fulfilled");
  assert.equal(settled[1 - won].reason.status, 409);
  // The password that counts is the one whose request was told it worked.
  await link.accounts.signIn({ email: OWNER.email, password: passwords[won] });
  await refused(
    link.accounts.signIn({ email: OWNER.email, password: passwords[1 - won] }),
    401,
  );
});

// ---------------------------------------------------------------------------
// The real route handlers on top of the real storage.

/** One server: its own database, files folder and loaded route modules. */
function server({ standalone, publicUrl } = { standalone: true }) {
  const dir = tempDir();
  const db = freshDatabase(dir);
  const env = { DB: db, BUCKET: new DiskBucket(path.join(dir, "files")) };
  if (publicUrl) env.PUBLIC_URL = publicUrl;
  const load = loader(env);
  // Loaded through the same loader as the routes, as the server build has
  // one copy of every module: the routes recognise the accounts' refusals
  // by their class.
  if (standalone)
    env.ACCOUNTS = load(
      path.join(root, "standalone/accounts.ts"),
    ).createAccounts(db, { setupCode: () => CODE });
  return {
    dir,
    db,
    env,
    studio: load(path.join(root, "app/api/studio/route.ts")),
    account: load(path.join(root, "app/api/account/route.ts")),
    media: load(path.join(root, "app/api/media/[id]/route.ts")),
    evidence: load(path.join(root, "app/api/evidence/[id]/route.ts")),
    health: load(path.join(root, "app/api/health/route.ts")),
  };
}

/** A browser: remembers the cookies the server sets, sends its origin. */
function browser(origin, extraHeaders = {}) {
  const cookies = {};
  let lastSetCookie = "";
  async function call(handler, url, init = {}, context) {
    const headers = { ...extraHeaders, ...init.headers };
    if (init.method && init.method !== "GET") headers.origin ??= origin;
    current = { headers, cookies: { ...cookies } };
    const response = await handler(
      new Request(url, { ...init, headers }),
      context,
    );
    lastSetCookie = response.headers.get("set-cookie") || "";
    if (lastSetCookie) {
      const [name, value] = lastSetCookie.split(";")[0].split("=");
      if (value) cookies[name] = value;
      else delete cookies[name];
    }
    return response;
  }
  const post = (handler, url, body) =>
    call(handler, url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return {
    cookies,
    call,
    post,
    get setCookie() {
      return lastSetCookie;
    },
    /** POST and expect a status; returns the parsed body. */
    async send(handler, url, body, status = 200) {
      const response = await post(handler, url, body);
      const data = await response.json();
      assert.equal(response.status, status, JSON.stringify(data));
      return data.record ?? data;
    },
  };
}

test("standalone: identity headers on a request sign nobody in", async () => {
  const s = server();
  const origin = "http://studio.test";
  const forged = {
    "oai-authenticated-user-id": "attacker",
    "oai-authenticated-user-email": "attacker@example.com",
  };
  const visitor = browser(origin, forged);
  const response = await visitor.call(s.studio.GET, `${origin}/api/studio`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    signIn: "password",
    error: "Sign in to open your workspace.",
  });
  await visitor.send(
    s.studio.POST,
    `${origin}/api/studio`,
    { action: "save_lead", data: { name: "Planted" } },
    401,
  );
  assert.equal(
    (await s.db.prepare("SELECT COUNT(*) AS n FROM workspaces").first()).n,
    0,
    "no workspace was created for the forged identity",
  );

  // Signed in properly, the forged headers still change nothing.
  await visitor.send(s.account.POST, `${origin}/api/account`, {
    action: "setup",
    code: CODE,
    ...OWNER,
  });
  const state = await (
    await visitor.call(s.studio.GET, `${origin}/api/studio`)
  ).json();
  assert.equal(state.user.email, OWNER.email);
});

test("hosted: identity comes from the host's headers and there are no account routes", async () => {
  const s = server({ standalone: false });
  const origin = "https://studio.test";
  const visitor = browser(origin);
  assert.equal(
    (await visitor.call(s.studio.GET, `${origin}/api/studio`)).status,
    401,
  );
  assert.equal(
    (await visitor.call(s.account.GET, `${origin}/api/account`)).status,
    404,
  );
  const setup = await visitor.post(s.account.POST, `${origin}/api/account`, {
    action: "setup",
    code: CODE,
    ...OWNER,
  });
  assert.equal(setup.status, 404);
  assert.equal(
    (await s.db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    0,
  );
  // A session cookie means nothing here.
  visitor.cookies.studio_session = "anything";
  assert.equal(
    (await visitor.call(s.studio.GET, `${origin}/api/studio`)).status,
    401,
  );

  const member = browser(origin, {
    "oai-authenticated-user-id": "host-user-1",
    "oai-authenticated-user-email": "host@example.com",
  });
  const state = await (
    await member.call(s.studio.GET, `${origin}/api/studio`)
  ).json();
  assert.equal(state.user.email, "host@example.com");
  assert.equal(state.account, null);
  await member.send(
    s.studio.POST,
    `${origin}/api/studio`,
    { action: "reset_link", memberId: state.user.id },
    404,
  );
});

test("standalone: setup, the session cookie, and requests from other sites", async () => {
  const s = server();
  const origin = "http://192.168.1.20:3000";
  const visitor = browser(origin);
  assert.deepEqual(
    await (await visitor.call(s.account.GET, `${origin}/api/account`)).json(),
    { setupRequired: true, account: null },
  );

  // Another website cannot drive these routes with the visitor's browser.
  const crossSite = await visitor.call(
    s.account.POST,
    `${origin}/api/account`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
      },
      body: JSON.stringify({ action: "setup", code: CODE, ...OWNER }),
    },
  );
  assert.equal(crossSite.status, 403);
  const fetchSite = await visitor.call(
    s.account.POST,
    `${origin}/api/account`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({ action: "setup", code: CODE, ...OWNER }),
    },
  );
  assert.equal(fetchSite.status, 403);
  assert.equal(await s.env.ACCOUNTS.setupRequired(), true);

  await visitor.send(
    s.account.POST,
    `${origin}/api/account`,
    { action: "setup", code: CODE, ...OWNER, email: "not an address" },
    422,
  );
  await visitor.send(
    s.account.POST,
    `${origin}/api/account`,
    { action: "setup", code: CODE, ...OWNER, name: "" },
    422,
  );
  await visitor.send(
    s.account.POST,
    `${origin}/api/account`,
    { action: "nonsense" },
    400,
  );
  const tooBig = await visitor.call(s.account.POST, `${origin}/api/account`, {
    method: "POST",
    body: "x".repeat(10_001),
  });
  assert.equal(tooBig.status, 413);

  const created = await visitor.send(s.account.POST, `${origin}/api/account`, {
    action: "setup",
    code: CODE,
    ...OWNER,
  });
  assert.deepEqual(created, {
    account: { email: OWNER.email, name: OWNER.name },
  });
  assert.match(
    visitor.setCookie,
    /^studio_session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=7776000$/,
    "over plain HTTP the cookie is not marked Secure, or the browser would drop it",
  );
  assert.deepEqual(
    await (await visitor.call(s.account.GET, `${origin}/api/account`)).json(),
    {
      setupRequired: false,
      account: { email: OWNER.email, name: OWNER.name },
    },
  );

  // The first visit creates the workspace, with this account as its owner.
  const state = await (
    await visitor.call(s.studio.GET, `${origin}/api/studio`)
  ).json();
  assert.equal(state.user.role, "manager");
  assert.deepEqual(state.account, {
    email: OWNER.email,
    name: OWNER.name,
    owner: true,
    noAccess: [],
  });

  await visitor.send(s.account.POST, `${origin}/api/account`, {
    action: "sign_out",
  });
  assert.match(visitor.setCookie, /^studio_session=; .*Max-Age=0/);
  assert.equal(
    (await visitor.call(s.studio.GET, `${origin}/api/studio`)).status,
    401,
  );
  await visitor.send(
    s.account.POST,
    `${origin}/api/account`,
    { action: "sign_in", email: OWNER.email, password: "wrong password!!" },
    401,
  );
  await visitor.send(s.account.POST, `${origin}/api/account`, {
    action: "sign_in",
    email: OWNER.email,
    password: OWNER.password,
  });
  assert.equal(
    (await visitor.call(s.studio.GET, `${origin}/api/studio`)).status,
    200,
  );
});

test("standalone: owner, invitation, adviser and password links, end to end", async () => {
  const s = server();
  const origin = "http://studio.test";
  const api = `${origin}/api/studio`,
    acct = `${origin}/api/account`;
  const owner = browser(origin);
  await owner.send(s.account.POST, acct, {
    action: "setup",
    code: CODE,
    ...OWNER,
  });
  const ownerState = await (await owner.call(s.studio.GET, api)).json();
  const lead = await owner.send(s.studio.POST, api, {
    action: "save_lead",
    data: { name: "Owner's lead" },
  });

  const { inviteUrl } = await owner.send(s.studio.POST, api, {
    action: "invite",
    email: "Ben@Example.com",
    role: "adviser",
  });
  assert(inviteUrl.startsWith(`${origin}/?invite=`));
  const invite = new URL(inviteUrl).searchParams.get("invite");

  // The invited person, signed out, sees what the link is for and registers.
  const ben = browser(origin);
  const status = await (
    await ben.call(s.account.GET, `${acct}?invite=${invite}`)
  ).json();
  assert.deepEqual(status.invitation, {
    email: "ben@example.com",
    workspace: ownerState.workspace.name,
  });
  await ben.send(s.account.POST, acct, {
    action: "register",
    invite,
    name: "Ben Adviser",
    password: "three quiet green hills",
  });
  const benState = await (await ben.call(s.studio.GET, api)).json();
  assert.equal(
    benState.workspace.id,
    ownerState.workspace.id,
    "joined the owner's workspace; no second workspace was made",
  );
  assert.equal(benState.user.role, "adviser");
  assert.deepEqual(benState.account, {
    email: "ben@example.com",
    name: "Ben Adviser",
    owner: false,
    noAccess: [],
  });
  assert.equal(
    (await s.db.prepare("SELECT COUNT(*) AS n FROM workspaces").first()).n,
    1,
  );
  assert.equal(
    benState.records.some((r) => r.id === lead.id),
    false,
    "an adviser does not see the owner's lead",
  );
  await ben.send(
    s.studio.POST,
    api,
    {
      action: "save_lead",
      id: lead.id,
      revision: lead.revision,
      data: { name: "Taken over" },
    },
    404,
  );

  // Nobody else can use the same invitation.
  const eve = browser(origin);
  assert.equal(
    (await (await eve.call(s.account.GET, `${acct}?invite=${invite}`)).json())
      .invitation,
    null,
  );
  await eve.send(
    s.account.POST,
    acct,
    {
      action: "register",
      invite,
      name: "Eve",
      password: "a long enough password",
    },
    403,
  );
  assert.equal((await eve.call(s.studio.GET, api)).status, 401);

  // Password links: the owner may make one for a teammate. An adviser may
  // not make one for anybody, and nobody makes one for themselves this way.
  await ben.send(
    s.studio.POST,
    api,
    { action: "reset_link", memberId: ownerState.user.id },
    403,
  );
  await ben.send(
    s.studio.POST,
    api,
    { action: "reset_link", memberId: benState.user.id },
    403,
  );
  await owner.send(
    s.studio.POST,
    api,
    { action: "reset_link", memberId: ownerState.user.id },
    422,
  );
  await owner.send(
    s.studio.POST,
    api,
    { action: "reset_link", memberId: "member_of_another_workspace" },
    404,
  );
  const { resetUrl, email } = await owner.send(s.studio.POST, api, {
    action: "reset_link",
    memberId: benState.user.id,
  });
  assert.equal(email, "ben@example.com");
  const reset = new URL(resetUrl).searchParams.get("reset");
  assert.deepEqual(
    (await (await eve.call(s.account.GET, `${acct}?reset=${reset}`)).json())
      .reset,
    { email: "ben@example.com" },
  );

  const benPhone = browser(origin);
  await benPhone.send(s.account.POST, acct, {
    action: "reset_password",
    token: reset,
    password: "ben chose this one",
  });
  assert.equal(
    (await (await benPhone.call(s.studio.GET, api)).json()).user.email,
    "ben@example.com",
  );
  assert.equal(
    (await ben.call(s.studio.GET, api)).status,
    401,
    "Ben's earlier session ended with the reset",
  );
  await eve.send(
    s.account.POST,
    acct,
    { action: "reset_password", token: reset, password: "eve tries the link" },
    403,
  );
  assert.equal(
    (await owner.call(s.studio.GET, api)).status,
    200,
    "the owner's session is untouched",
  );

  // A second adviser, to see what teammates are told about each other.
  const cyInvite = await owner.send(s.studio.POST, api, {
    action: "invite",
    email: "cy@example.com",
    role: "adviser",
  });
  const cy = browser(origin);
  await cy.send(s.account.POST, acct, {
    action: "register",
    invite: new URL(cyInvite.inviteUrl).searchParams.get("invite"),
    name: "Cy Adviser",
    password: "cy's own long password",
  });

  // A member of some other workspace is out of reach, even by exact id.
  // (One server normally holds one workspace; this guards the rule anyway.)
  await s.db.batch([
    s.db
      .prepare(
        "INSERT INTO accounts (id,email,name,password_hash,created_at,password_changed_at) VALUES ('acct_other','other@example.com','Other','scrypt$x','2026-01-01','2026-01-01')",
      )
      .bind(),
    s.db
      .prepare(
        "INSERT INTO workspaces (id,name,owner_id,created_at) VALUES ('ws_other','Other','acct_other','2026-01-01')",
      )
      .bind(),
    s.db
      .prepare(
        "INSERT INTO members (id,workspace_id,user_id,name,email,role,example) VALUES ('member_other','ws_other','acct_other','Other','other@example.com','manager',0)",
      )
      .bind(),
  ]);
  for (const action of ["reset_link", "remove_access"])
    await owner.send(
      s.studio.POST,
      api,
      { action, memberId: "member_other" },
      404,
    );
  assert.equal(
    (
      await s.db
        .prepare("SELECT password_hash FROM accounts WHERE id = 'acct_other'")
        .first()
    ).password_hash,
    "scrypt$x",
  );
  assert.equal(
    (
      await s.db
        .prepare(
          "SELECT COUNT(*) AS n FROM password_resets WHERE account_id = 'acct_other'",
        )
        .first()
    ).n,
    0,
  );

  // Removing access: the owner only, and never their own.
  await benPhone.send(
    s.studio.POST,
    api,
    { action: "remove_access", memberId: ownerState.user.id },
    403,
  );
  await owner.send(
    s.studio.POST,
    api,
    { action: "remove_access", memberId: ownerState.user.id },
    422,
  );
  await owner.send(
    s.studio.POST,
    api,
    { action: "remove_access", memberId: "member_of_another_workspace" },
    404,
  );
  assert.deepEqual(
    (await (await owner.call(s.studio.GET, api)).json()).account.noAccess,
    [],
  );
  const benLead = await benPhone.send(s.studio.POST, api, {
    action: "save_lead",
    data: { name: "Ben's lead" },
  });
  await owner.send(s.studio.POST, api, {
    action: "remove_access",
    memberId: benState.user.id,
  });
  assert.equal(
    (await benPhone.call(s.studio.GET, api)).status,
    401,
    "signed out at once",
  );
  await benPhone.send(
    s.account.POST,
    acct,
    {
      action: "sign_in",
      email: "ben@example.com",
      password: "ben chose this one",
    },
    401,
  );
  const afterRemoval = await (await owner.call(s.studio.GET, api)).json();
  assert.deepEqual(afterRemoval.account.noAccess, [benState.user.id]);
  assert.deepEqual(
    (await (await cy.call(s.studio.GET, api)).json()).account.noAccess,
    [],
    "only the owner is told who has no access",
  );
  assert(
    afterRemoval.members.some((m) => m.id === benState.user.id),
    "still listed as a member",
  );
  assert(
    afterRemoval.records.some((r) => r.id === benLead.id),
    "their work stays in the workspace",
  );
  // A new password link from the owner lets them back in.
  const again = await owner.send(s.studio.POST, api, {
    action: "reset_link",
    memberId: benState.user.id,
  });
  await benPhone.send(s.account.POST, acct, {
    action: "reset_password",
    token: new URL(again.resetUrl).searchParams.get("reset"),
    password: "ben is back again",
  });
  const benBack = await (await benPhone.call(s.studio.GET, api)).json();
  assert.equal(benBack.user.id, benState.user.id);
  assert.deepEqual(
    benBack.account.noAccess,
    [],
    "an adviser is never told who has no access",
  );
  assert.deepEqual(
    (await (await owner.call(s.studio.GET, api)).json()).account.noAccess,
    [],
  );

  // Changing a password from a signed-in session.
  await owner.send(
    s.account.POST,
    acct,
    {
      action: "change_password",
      current: "not the password",
      next: "owner's new password",
    },
    403,
  );
  await owner.send(s.account.POST, acct, {
    action: "change_password",
    current: OWNER.password,
    next: "owner's new password",
  });
  await eve.send(
    s.account.POST,
    acct,
    {
      action: "change_password",
      current: OWNER.password,
      next: "eve has no session!",
    },
    401,
  );
  await eve.send(
    s.account.POST,
    acct,
    { action: "sign_in", email: OWNER.email, password: OWNER.password },
    401,
  );
  await eve.send(s.account.POST, acct, {
    action: "sign_in",
    email: OWNER.email,
    password: "owner's new password",
  });
});

test("standalone: recordings and screenshots are kept in the files folder", async () => {
  const s = server();
  const origin = "http://studio.test";
  const api = `${origin}/api/studio`;
  const owner = browser(origin);
  await owner.send(s.account.POST, `${origin}/api/account`, {
    action: "setup",
    code: CODE,
    ...OWNER,
  });
  const state = await (await owner.call(s.studio.GET, api)).json();
  const lead = await owner.send(s.studio.POST, api, {
    action: "save_lead",
    data: { name: "Alex Test" },
  });
  let session = await owner.send(s.studio.POST, api, {
    action: "create_session",
    data: {
      title: "Practice",
      leadId: lead.id,
      mode: "practice",
      consent: true,
      consentName: "Adviser",
      aiConsent: false,
    },
  });
  const params = { params: Promise.resolve({ id: session.id }) };
  const parts = [
    new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]),
    new Uint8Array([5, 6, 7, 8, 9, 10]),
  ];
  for (const [index, body] of parts.entries()) {
    const put = await owner.call(
      s.media.PUT,
      `${origin}/api/media/${session.id}?channel=video&part=${index}`,
      { method: "PUT", headers: { "content-type": "video/webm" }, body },
      params,
    );
    assert.equal(put.status, 200, await put.clone().text());
  }
  session = await owner.send(s.studio.POST, api, {
    action: "finish_session",
    id: session.id,
    duration: 30,
    videoParts: 2,
    audioParts: 0,
  });
  assert.equal(session.hasMedia, true);
  const onDisk = path.join(
    s.dir,
    "files",
    state.workspace.id,
    session.id,
    "video",
  );
  assert.deepEqual(fs.readdirSync(onDisk).sort(), ["0", "1"]);
  assert.deepEqual(
    new Uint8Array(fs.readFileSync(path.join(onDisk, "1"))),
    parts[1],
  );

  // A range that starts in the first part and ends in the second.
  const range = await owner.call(
    s.media.GET,
    `${origin}/api/media/${session.id}`,
    { headers: { range: "bytes=6-10" } },
    params,
  );
  assert.equal(range.status, 206);
  assert.equal(range.headers.get("content-range"), "bytes 6-10/14");
  assert.deepEqual(
    [...new Uint8Array(await range.arrayBuffer())],
    [3, 4, 5, 6, 7],
  );
  const whole = await owner.call(
    s.media.GET,
    `${origin}/api/media/${session.id}`,
    {},
    params,
  );
  assert.deepEqual(
    [...new Uint8Array(await whole.arrayBuffer())],
    [...parts[0], ...parts[1]],
  );
  assert.equal(
    (
      await browser(origin).call(
        s.media.GET,
        `${origin}/api/media/${session.id}`,
        {},
        params,
      )
    ).status,
    401,
  );

  await owner.send(s.studio.POST, api, {
    action: "delete_session",
    id: session.id,
  });
  assert.equal(
    fs.existsSync(path.join(onDisk, "0")),
    false,
    "deleting a session removes its recording from disk",
  );
  assert.equal(fs.existsSync(path.join(onDisk, "1")), false);
});

test("standalone behind HTTPS: cookie, links and the origin check follow SALES_STUDIO_URL", async () => {
  const site = "https://sales.example.com";
  const s = server({ standalone: true, publicUrl: site });
  // What the server itself sees behind a reverse proxy: plain HTTP on a
  // private address. What the browser sends as its origin: the public site.
  const seen = "http://10.0.0.5:3000";
  const visitor = browser(site);
  await visitor.send(s.account.POST, `${seen}/api/account`, {
    action: "setup",
    code: CODE,
    ...OWNER,
  });
  assert.match(
    visitor.setCookie,
    /; HttpOnly; SameSite=Lax; Max-Age=7776000; Secure$/,
  );
  await (await visitor.call(s.studio.GET, `${seen}/api/studio`)).json();
  const { inviteUrl } = await visitor.send(
    s.studio.POST,
    `${seen}/api/studio`,
    { action: "invite", email: "ben@example.com" },
  );
  assert(inviteUrl.startsWith(`${site}/?invite=`), inviteUrl);

  // The address the server sees is not an acceptable origin once the public
  // one is configured, and neither is any other site.
  for (const origin of [
    seen,
    "https://evil.example",
    "http://sales.example.com",
  ]) {
    const response = await visitor.call(s.studio.POST, `${seen}/api/studio`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ action: "settings", name: "Renamed" }),
    });
    assert.equal(response.status, 403, origin);
    assert.match(
      (await response.json()).error,
      /set up for https:\/\/sales\.example\.com/,
    );
  }
  assert.equal(
    (await s.db.prepare("SELECT name FROM workspaces").first()).name,
    "My sales workspace",
  );
});

test("health: says whether the database answers, and nothing else", async () => {
  const s = server();
  const ok = await s.health.GET();
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true });
  const broken = loader({})(path.join(root, "app/api/health/route.ts"));
  const log = console.error;
  console.error = () => {};
  try {
    const down = await broken.GET();
    assert.equal(down.status, 503);
    assert.deepEqual(await down.json(), { ok: false });
  } finally {
    console.error = log;
  }
});

test("admin command: lists accounts and makes a working password link", async () => {
  const s = server();
  const owner = await s.env.ACCOUNTS.setup({ ...OWNER, code: CODE });
  const run = (args, env = {}) =>
    execFileSync(
      process.execPath,
      [path.join(root, "standalone/admin.mjs"), ...args],
      {
        env: {
          ...process.env,
          SALES_STUDIO_DATA_DIR: s.dir,
          SALES_STUDIO_URL: "",
          ...env,
        },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  assert.match(run(["accounts"]), /ada@example\.com {2}\| {2}Ada Owner/);

  const printed = run(["reset-link", "ADA@example.com"], {
    SALES_STUDIO_URL: "https://sales.example.com",
  });
  const link = printed.match(/https:\/\/sales\.example\.com\/\?reset=([\w-]+)/);
  assert(link, printed);
  assert.deepEqual(await s.env.ACCOUNTS.reset(link[1]), { email: OWNER.email });
  const session = await s.env.ACCOUNTS.resetPassword({
    token: link[1],
    password: "back in with a new one",
  });
  assert.equal(session.account.id, owner.account.id);
  assert.equal(await s.env.ACCOUNTS.identify(owner.token), null);

  assert.match(
    run(["reset-link", OWNER.email]),
    /^ {2}\/\?reset=[\w-]+$/m,
    "without a site address it prints the path to add to it",
  );

  const removed = run(["remove-access", OWNER.email]);
  assert.match(removed, /can no longer sign in/);
  assert.deepEqual(await s.env.ACCOUNTS.withoutAccess(), [owner.account.id]);
  assert.equal(await s.env.ACCOUNTS.identify(session.token), null);
  assert.match(run(["accounts"]), /ada@example\.com.*no access/);
  const restore = run(["reset-link", OWNER.email]).match(/reset=([\w-]+)/)[1];
  await s.env.ACCOUNTS.resetPassword({
    token: restore,
    password: "restored by the operator",
  });
  assert.deepEqual(await s.env.ACCOUNTS.withoutAccess(), []);
  const fails = (args, env) => {
    try {
      run(args, env);
    } catch (error) {
      return `${error.status}: ${error.stderr}`;
    }
    return "did not fail";
  };
  assert.match(
    fails(["reset-link", "nobody@example.com"]),
    /^1: There is no account for nobody@example\.com/,
  );
  assert.match(fails(["delete-everything"]), /^1: Usage:/);
  assert.match(
    fails(["accounts"], { SALES_STUDIO_DATA_DIR: path.join(s.dir, "missing") }),
    /^1: There is no database at /,
  );
});
