// Built-in accounts for the standalone server: email and password sign-in.
//
// The rules, in one place:
//
//   Accounts   The first one is created on the setup screen, which asks for a
//              code the server prints in its log. After that an account can
//              only be created from an invitation link, and belongs to the
//              address the invitation was made for.
//   Passwords  Stored as scrypt hashes with a salt of their own. Never
//              logged, never returned.
//   Sessions   A random token in an HttpOnly cookie. The database holds only
//              its SHA-256, so a copy of the database signs nobody in.
//   Guessing   Ten wrong passwords for an address pause sign-in for that
//              address for fifteen minutes.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  type Accounts,
  type Identity,
  type SignedIn,
} from "../lib/accounts";
import { HttpError } from "../lib/errors";

const DAY = 86_400_000;
/** A session ends after this long without a visit... */
const SESSION_IDLE = 30 * DAY;
/** ...and this long after sign-in, whatever happens. */
const SESSION_LIFETIME = 90 * DAY;
/** How stale `last_seen_at` may get before a request refreshes it. */
const SESSION_TOUCH = 3_600_000;
const RESET_LIFETIME = DAY;
// Stored in place of a password hash when an account's access is removed.
// It is not a hash of anything, so no password matches it.
const NO_PASSWORD = "removed";
const ATTEMPTS = 10;
const ATTEMPT_WINDOW = 15 * 60_000;

// scrypt cost. N = 2^15, r = 8, p = 3 is one of the settings the OWASP
// Password Storage Cheat Sheet lists for scrypt; it needs 32 MB per hash and
// about a fifth of a second on a small server. Each hash records the cost it
// was made with, so this can be raised later: an older hash still verifies
// and is replaced the next time its owner signs in.
const COST = { N: 32_768, r: 8, p: 3 };
const KEY_BYTES = 32;

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const cleanEmail = (email: string) => email.trim().toLowerCase();

// Hashing is the one expensive thing an anonymous visitor can ask for. Two
// at a time, with a short queue, keeps a burst of sign-in attempts from
// taking the memory and the worker threads everything else needs.
const HASH_CONCURRENCY = 2;
const HASH_QUEUE = 40;
let hashing = 0;
const waiting: (() => void)[] = [];
async function hashSlot<T>(work: () => Promise<T>): Promise<T> {
  if (hashing >= HASH_CONCURRENCY) {
    if (waiting.length >= HASH_QUEUE)
      throw new HttpError(
        429,
        "Sign-in is busy right now. Please try again in a moment.",
      );
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else hashing++;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else hashing--;
  }
}

function derive(
  password: string,
  salt: Buffer,
  cost: { N: number; r: number; p: number },
) {
  return hashSlot(
    () =>
      new Promise<Buffer>((resolve, reject) =>
        scrypt(
          password.normalize("NFKC"),
          salt,
          KEY_BYTES,
          { ...cost, maxmem: 256 * cost.N * cost.r },
          (error, key) => (error ? reject(error) : resolve(key)),
        ),
      ),
  );
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return `scrypt$${COST.N}$${COST.r}$${COST.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** Checks a password. `stale` says the hash was made with an older cost. */
export async function verifyPassword(password: string, stored: string) {
  const [scheme, n, r, p, salt, key] = stored.split("$");
  const cost = { N: Number(n), r: Number(r), p: Number(p) };
  if (
    scheme !== "scrypt" ||
    !salt ||
    !key ||
    !Number.isInteger(cost.N) ||
    !Number.isInteger(cost.r) ||
    !Number.isInteger(cost.p) ||
    cost.N < 2 ||
    cost.N > 2 ** 20 ||
    cost.r < 1 ||
    cost.r > 32 ||
    cost.p < 1 ||
    cost.p > 16
  )
    return { ok: false, stale: false };
  const expected = Buffer.from(key, "base64url");
  const actual = await derive(password, Buffer.from(salt, "base64url"), cost);
  return {
    ok: expected.length === actual.length && timingSafeEqual(expected, actual),
    stale: cost.N !== COST.N || cost.r !== COST.r || cost.p !== COST.p,
  };
}

function checkPassword(password: string) {
  if (password.length < PASSWORD_MIN)
    throw new HttpError(
      422,
      `Choose a password of at least ${PASSWORD_MIN} characters.`,
    );
  if (password.length > PASSWORD_MAX)
    throw new HttpError(
      422,
      `Choose a password of at most ${PASSWORD_MAX} characters.`,
    );
}

/** Counts wrong guesses for a key and says how long the key is paused. */
class Attempts {
  private readonly failures = new Map<
    string,
    { count: number; until: number }
  >();
  /** Seconds until another try is allowed; 0 when one is allowed now. */
  wait(key: string, now: number) {
    const entry = this.failures.get(key);
    if (!entry) return 0;
    if (entry.until <= now) {
      this.failures.delete(key);
      return 0;
    }
    return entry.count >= ATTEMPTS ? Math.ceil((entry.until - now) / 1000) : 0;
  }
  fail(key: string, now: number) {
    if (this.failures.size > 10_000)
      for (const [k, entry] of this.failures)
        if (entry.until <= now) this.failures.delete(k);
    // Still over the cap after pruning: someone is trying a great many
    // addresses. Forget the oldest rather than grow without bound.
    if (this.failures.size > 10_000)
      this.failures.delete(this.failures.keys().next().value!);
    const entry = this.failures.get(key);
    if (entry && entry.until > now) entry.count++;
    else this.failures.set(key, { count: 1, until: now + ATTEMPT_WINDOW });
  }
  clear(key: string) {
    this.failures.delete(key);
  }
}

function pause(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  return new HttpError(
    429,
    `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
  );
}

type AccountRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
};

export type AccountsOptions = {
  /** The code the setup screen must be given. Asked for on each attempt. */
  setupCode: () => string;
  /** The clock, so tests can move it. */
  now?: () => number;
};

/** Makes setup codes comparable however they were typed or pasted. */
export const normaliseSetupCode = (code: string) =>
  code.replace(/[^a-z0-9]/gi, "").toUpperCase();

/** A new setup code: 80 bits, in letters and digits that read unambiguously. */
export function newSetupCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const text = Array.from(randomBytes(16), (b) => alphabet[b % 32]).join("");
  return text.match(/.{4}/g)!.join("-");
}

export function createAccounts(
  db: D1Database,
  options: AccountsOptions,
): Accounts {
  const clock = options.now ?? Date.now;
  const iso = (time = clock()) => new Date(time).toISOString();
  const attempts = new Attempts();
  // Verified against when the address has no account, so that an unknown
  // address takes as long to refuse as a wrong password.
  let decoy: Promise<string> | undefined;

  async function startSession(account: {
    id: string;
    email: string;
    name: string;
  }): Promise<SignedIn> {
    const token = newToken(),
      now = clock();
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(iso(now)),
      db
        .prepare(
          "INSERT INTO sessions (token_hash,account_id,created_at,last_seen_at,expires_at) VALUES (?,?,?,?,?)",
        )
        .bind(
          sha256(token),
          account.id,
          iso(now),
          iso(now),
          iso(now + SESSION_IDLE),
        ),
    ]);
    return {
      token,
      maxAge: SESSION_LIFETIME / 1000,
      account: { id: account.id, email: account.email, name: account.name },
    };
  }

  const byEmail = (email: string) =>
    db
      .prepare(
        "SELECT id,email,name,password_hash FROM accounts WHERE email = ?",
      )
      .bind(email)
      .first<AccountRow>();

  async function setupRequired() {
    return !(await db
      .prepare("SELECT 1 AS present FROM accounts LIMIT 1")
      .first());
  }

  async function sessionAccount(sessionToken: string | undefined) {
    if (!sessionToken || sessionToken.length > 200) return null;
    const tokenHash = sha256(sessionToken);
    const row = await db
      .prepare(
        "SELECT s.created_at,s.last_seen_at,s.expires_at,a.id,a.email,a.name,a.password_hash FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?",
      )
      .bind(tokenHash)
      .first<
        AccountRow & {
          created_at: string;
          last_seen_at: string;
          expires_at: string;
        }
      >();
    if (!row) return null;
    const now = clock();
    if (row.expires_at <= iso(now)) {
      await db
        .prepare("DELETE FROM sessions WHERE token_hash = ?")
        .bind(tokenHash)
        .run();
      return null;
    }
    if (now - Date.parse(row.last_seen_at) > SESSION_TOUCH)
      await db
        .prepare(
          "UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?",
        )
        .bind(
          iso(now),
          iso(
            Math.min(
              now + SESSION_IDLE,
              Date.parse(row.created_at) + SESSION_LIFETIME,
            ),
          ),
          tokenHash,
        )
        .run();
    return { ...row, tokenHash };
  }

  return {
    setupRequired,

    async identify(sessionToken): Promise<Identity | null> {
      const account = await sessionAccount(sessionToken);
      return (
        account && {
          userId: account.id,
          email: account.email,
          displayName: account.name,
          fullName: account.name,
        }
      );
    },

    async setup({ code, name, email, password }) {
      if (!(await setupRequired()))
        throw new HttpError(
          409,
          "This server already has its first account. Sign in instead.",
        );
      const waitFor = attempts.wait("setup", clock());
      if (waitFor) throw pause(waitFor);
      const expected = createHash("sha256")
          .update(normaliseSetupCode(options.setupCode()))
          .digest(),
        given = createHash("sha256").update(normaliseSetupCode(code)).digest();
      if (!timingSafeEqual(expected, given)) {
        attempts.fail("setup", clock());
        throw new HttpError(
          403,
          "That setup code is not right. Sales Studio prints it in the server log when it starts.",
        );
      }
      checkPassword(password);
      const account = {
        id: `acct_${randomBytes(16).toString("hex")}`,
        email: cleanEmail(email),
        name: name.trim(),
      };
      const passwordHash = await hashPassword(password);
      // The condition is part of the insert, so two setups sent at once
      // cannot both create a first account.
      const created = await db
        .prepare(
          "INSERT INTO accounts (id,email,name,password_hash,created_at,password_changed_at) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM accounts)",
        )
        .bind(
          account.id,
          account.email,
          account.name,
          passwordHash,
          iso(),
          iso(),
        )
        .run();
      if (!created.meta.changes)
        throw new HttpError(
          409,
          "This server already has its first account. Sign in instead.",
        );
      attempts.clear("setup");
      return startSession(account);
    },

    async signIn({ email, password }) {
      const address = cleanEmail(email);
      const waitFor = attempts.wait(address, clock());
      if (waitFor) throw pause(waitFor);
      const account = await byEmail(address);
      // An account whose access was removed is answered exactly like an
      // address with no account, in the same time.
      const usable = !!account && account.password_hash !== NO_PASSWORD;
      const stored = usable
        ? account.password_hash
        : await (decoy ??= hashPassword(newToken()));
      // A password longer than any we would have accepted cannot be right;
      // it is still compared, against the decoy, to keep the timing even.
      const check = await verifyPassword(
        password.slice(0, PASSWORD_MAX + 1),
        stored,
      );
      if (!usable || !check.ok || password.length > PASSWORD_MAX) {
        attempts.fail(address, clock());
        throw new HttpError(401, "That email and password do not match.");
      }
      attempts.clear(address);
      if (check.stale)
        await db
          .prepare("UPDATE accounts SET password_hash = ? WHERE id = ?")
          .bind(await hashPassword(password), account.id)
          .run();
      return startSession(account);
    },

    async signOut(sessionToken) {
      if (!sessionToken || sessionToken.length > 200) return;
      await db
        .prepare("DELETE FROM sessions WHERE token_hash = ?")
        .bind(sha256(sessionToken))
        .run();
    },

    async invitation(token) {
      if (token.length < 30 || token.length > 100) return null;
      const row = await db
        .prepare(
          "SELECT i.email, w.name AS workspace FROM invitations i JOIN workspaces w ON w.id = i.workspace_id WHERE i.token_hash = ? AND i.used_by IS NULL AND i.expires_at > ?",
        )
        .bind(sha256(token), iso())
        .first<{ email: string; workspace: string }>();
      return row && { email: cleanEmail(row.email), workspace: row.workspace };
    },

    async register({ invite, name, password }) {
      const tokenHash = sha256(invite);
      const invitation = await db
        .prepare(
          "SELECT email,workspace_id FROM invitations WHERE token_hash = ? AND used_by IS NULL AND expires_at > ?",
        )
        .bind(tokenHash, iso())
        .first<{ email: string; workspace_id: string }>();
      if (!invitation)
        throw new HttpError(
          403,
          "This invitation has expired or was already used. Ask your manager for a new one.",
        );
      const address = cleanEmail(invitation.email);
      if (await byEmail(address))
        throw new HttpError(
          409,
          `There is already an account for ${address}. Sign in, then open the invitation link again.`,
        );
      checkPassword(password);
      const account = {
        id: `acct_${randomBytes(16).toString("hex")}`,
        email: address,
        name: name.trim(),
      };
      const passwordHash = await hashPassword(password);
      const now = iso();
      // One transaction. Each statement repeats the test that the invitation
      // is still unused, so if it was taken while the password was being
      // hashed, nothing is created.
      const live =
        "FROM invitations WHERE token_hash = ? AND used_by IS NULL AND expires_at > ?";
      const results = await db.batch([
        db
          .prepare(
            `INSERT INTO accounts (id,email,name,password_hash,created_at,password_changed_at) SELECT ?,?,?,?,?,? ${live}`,
          )
          .bind(
            account.id,
            account.email,
            account.name,
            passwordHash,
            now,
            now,
            tokenHash,
            now,
          ),
        db
          .prepare(
            `INSERT OR IGNORE INTO members (id,workspace_id,user_id,name,email,role,example) SELECT ?,workspace_id,?,?,?,role,0 ${live}`,
          )
          .bind(
            `member_${sha256(account.id + invitation.workspace_id).slice(0, 28)}`,
            account.id,
            account.name,
            account.email,
            tokenHash,
            now,
          ),
        db
          .prepare(
            "UPDATE invitations SET used_by = ? WHERE token_hash = ? AND used_by IS NULL AND expires_at > ?",
          )
          .bind(account.id, tokenHash, now),
      ]);
      if (!results[2].meta.changes)
        throw new HttpError(409, "This invitation was already used.");
      return startSession(account);
    },

    async changePassword({ sessionToken, current, next }) {
      const account = await sessionAccount(sessionToken);
      if (!account)
        throw new HttpError(401, "Sign in to change your password.");
      const key = `change:${account.id}`;
      const waitFor = attempts.wait(key, clock());
      if (waitFor) throw pause(waitFor);
      const check = await verifyPassword(
        current.slice(0, PASSWORD_MAX + 1),
        account.password_hash,
      );
      if (!check.ok || current.length > PASSWORD_MAX) {
        attempts.fail(key, clock());
        throw new HttpError(403, "Your current password is not right.");
      }
      attempts.clear(key);
      checkPassword(next);
      const passwordHash = await hashPassword(next);
      await db.batch([
        db
          .prepare(
            "UPDATE accounts SET password_hash = ?, password_changed_at = ? WHERE id = ?",
          )
          .bind(passwordHash, iso(), account.id),
        db
          .prepare(
            "DELETE FROM sessions WHERE account_id = ? AND token_hash <> ?",
          )
          .bind(account.id, account.tokenHash),
        db
          .prepare("DELETE FROM password_resets WHERE account_id = ?")
          .bind(account.id),
      ]);
    },

    async createReset(accountId) {
      const account = await db
        .prepare("SELECT id FROM accounts WHERE id = ?")
        .bind(accountId)
        .first();
      if (!account) throw new HttpError(404, "That account does not exist.");
      const token = newToken(),
        expiresAt = iso(clock() + RESET_LIFETIME);
      // Only the newest link for an account works.
      await db.batch([
        db
          .prepare("DELETE FROM password_resets WHERE account_id = ?")
          .bind(accountId),
        db
          .prepare(
            "INSERT INTO password_resets (token_hash,account_id,expires_at) VALUES (?,?,?)",
          )
          .bind(sha256(token), accountId, expiresAt),
      ]);
      return { token, expiresAt };
    },

    async removeAccess(accountId) {
      const [account] = await db.batch([
        db
          .prepare(
            "UPDATE accounts SET password_hash = ?, password_changed_at = ? WHERE id = ?",
          )
          .bind(NO_PASSWORD, iso(clock()), accountId),
        db.prepare("DELETE FROM sessions WHERE account_id = ?").bind(accountId),
        db
          .prepare("DELETE FROM password_resets WHERE account_id = ?")
          .bind(accountId),
      ]);
      if (!account.meta.changes)
        throw new HttpError(404, "That account does not exist.");
    },

    async withoutAccess() {
      const rows = await db
        .prepare("SELECT id FROM accounts WHERE password_hash = ?")
        .bind(NO_PASSWORD)
        .all<{ id: string }>();
      return rows.results.map((row) => row.id);
    },

    async reset(token) {
      if (token.length < 30 || token.length > 100) return null;
      return db
        .prepare(
          "SELECT a.email FROM password_resets r JOIN accounts a ON a.id = r.account_id WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > ?",
        )
        .bind(sha256(token), iso())
        .first<{ email: string }>();
    },

    async resetPassword({ token, password }) {
      const tokenHash = sha256(token);
      const live = "token_hash = ? AND used_at IS NULL AND expires_at > ?";
      const account = await db
        .prepare(
          "SELECT a.id,a.email,a.name FROM password_resets r JOIN accounts a ON a.id = r.account_id WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > ?",
        )
        .bind(tokenHash, iso())
        .first<{ id: string; email: string; name: string }>();
      if (!account)
        throw new HttpError(
          403,
          "This link has expired or was already used. Ask for a new one.",
        );
      checkPassword(password);
      const passwordHash = await hashPassword(password);
      const now = iso();
      // As in register(): every statement re-checks that the link is still
      // unused, and marking it used comes last.
      const results = await db.batch([
        db
          .prepare(
            `UPDATE accounts SET password_hash = ?, password_changed_at = ? WHERE id = (SELECT account_id FROM password_resets WHERE ${live})`,
          )
          .bind(passwordHash, now, tokenHash, now),
        db
          .prepare(
            `DELETE FROM sessions WHERE account_id = (SELECT account_id FROM password_resets WHERE ${live})`,
          )
          .bind(tokenHash, now),
        db
          .prepare(`UPDATE password_resets SET used_at = ? WHERE ${live}`)
          .bind(now, tokenHash, now),
      ]);
      if (!results[2].meta.changes)
        throw new HttpError(409, "This link was already used.");
      attempts.clear(account.email);
      return startSession(account);
    },
  };
}
