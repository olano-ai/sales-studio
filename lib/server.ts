import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import type { Kind, Member, RecordItem, RecordOf } from "./types";
import { assessTranscript } from "./coaching";
import { HttpError } from "./errors";
import { accounts, currentIdentity } from "./identity";
export { HttpError };
export function database() {
  if (!env.DB)
    throw new HttpError(
      503,
      "Your workspace database is temporarily unavailable. Please try again.",
    );
  return env.DB;
}
export function bucket() {
  if (!env.BUCKET)
    throw new HttpError(503, "Recording storage is temporarily unavailable.");
  return env.BUCKET;
}
export async function hash(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export const now = () => new Date().toISOString();
export const id = () => crypto.randomUUID();
/**
 * The address people open the site at. The standalone server can be told it
 * (SALES_STUDIO_URL), which it needs behind a reverse proxy; otherwise it is
 * the address this request was made to.
 */
export function publicOrigin(request: Request) {
  return env.PUBLIC_URL || new URL(request.url).origin;
}
/** `; Secure` for a cookie, when the site is served over HTTPS. */
export function secureCookie(request: Request) {
  return publicOrigin(request).startsWith("https:") ? "; Secure" : "";
}
export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== publicOrigin(request))
    throw new HttpError(
      403,
      env.PUBLIC_URL
        ? `This server is set up for ${env.PUBLIC_URL}. Open Sales Studio at that address.`
        : accounts()
          ? "This request came from a different address than the server sees. If Sales Studio is behind a reverse proxy, set SALES_STUDIO_URL to the address people open."
          : "Please make this change from Sales Studio.",
    );
  if (request.headers.get("sec-fetch-site") === "cross-site")
    throw new HttpError(403, "Cross-site requests are not allowed.");
}
export type Context = {
  db: D1Database;
  user: Member;
  workspace: {
    id: string;
    name: string;
  };
  identity: {
    userId: string;
    email: string;
    displayName: string;
  };
};
export async function context(): Promise<Context> {
  const identity = await currentIdentity();
  if (!identity) {
    if (accounts())
      throw new HttpError(401, "Sign in to open your workspace.", {
        signIn: "password",
      });
    throw new HttpError(
      401,
      "Sign in with ChatGPT to open your private workspace.",
    );
  }
  const db = database();
  const preferred = (await cookies()).get("studio_workspace")?.value;
  let user = preferred
    ? await db
        .prepare("SELECT * FROM members WHERE user_id = ? AND workspace_id = ?")
        .bind(identity.userId, preferred)
        .first<Member>()
    : null;
  user ??= await db
    .prepare("SELECT * FROM members WHERE user_id = ? ORDER BY id LIMIT 1")
    .bind(identity.userId)
    .first<Member>();
  if (!user) {
    const key = (await hash(identity.userId)).slice(0, 28),
      ws = `ws_${key}`,
      mid = `member_${key}`;
    const display = identity.fullName || identity.email.split("@")[0];
    await db.batch([
      db
        .prepare(
          "INSERT OR IGNORE INTO workspaces (id,name,owner_id,created_at) VALUES (?,?,?,?)",
        )
        .bind(ws, "My sales workspace", identity.userId, now()),
      db
        .prepare(
          "INSERT OR IGNORE INTO members (id,workspace_id,user_id,name,email,role,example) VALUES (?,?,?,?,?,'manager',0)",
        )
        .bind(mid, ws, identity.userId, display, identity.email),
    ]);
    user = (await db
      .prepare("SELECT * FROM members WHERE id = ?")
      .bind(mid)
      .first<Member>())!;
    await seedExamples(db, ws, mid);
  }
  const workspace = await db
    .prepare("SELECT id,name FROM workspaces WHERE id = ?")
    .bind(user.workspace_id)
    .first<{
      id: string;
      name: string;
    }>();
  if (!workspace)
    throw new HttpError(403, "This workspace is no longer available.");
  return { db, user, workspace, identity };
}
export function isManager(c: Context) {
  return c.user.role === "manager";
}
export function manager(c: Context) {
  if (!isManager(c))
    throw new HttpError(403, "This action is available to your team manager.");
}
type RecordRow = {
  id: string;
  member_id: string;
  kind: Kind;
  data: string;
  revision: number;
  created_at: string;
  updated_at: string;
};
export function hydrate(row: RecordRow): RecordItem {
  return {
    ...JSON.parse(row.data),
    id: row.id,
    memberId: row.member_id,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    kind: row.kind,
  };
}
export function record<K extends Kind>(
  c: Context,
  recordId: string,
  kind: K,
): Promise<RecordOf<K>>;
export function record(c: Context, recordId: string): Promise<RecordItem>;
export async function record(
  c: Context,
  recordId: string,
  kind?: Kind,
): Promise<RecordItem> {
  const row = await c.db
    .prepare("SELECT * FROM records WHERE id = ? AND workspace_id = ?")
    .bind(recordId, c.workspace.id)
    .first<RecordRow>();
  if (
    !row ||
    (kind && row.kind !== kind) ||
    (!isManager(c) && row.member_id !== c.user.id && row.kind !== "product")
  )
    throw new HttpError(404, "This record is not available.");
  return hydrate(row);
}
export function event(c: Context, action: string, recordId: string) {
  return c.db
    .prepare(
      "INSERT INTO audit (id,workspace_id,member_id,action,record_id,created_at) VALUES (?,?,?,?,?,?)",
    )
    .bind(id(), c.workspace.id, c.user.id, action, recordId, now());
}
export async function createRecord(
  c: Context,
  kind: Kind,
  data: Record<string, unknown>,
  owner = c.user.id,
  recordId = id(),
) {
  if (owner !== c.user.id && !isManager(c))
    throw new HttpError(403, "You can only assign your own records.");
  const member = await c.db
    .prepare("SELECT id FROM members WHERE id = ? AND workspace_id = ?")
    .bind(owner, c.workspace.id)
    .first();
  if (!member) throw new HttpError(422, "Choose a member of this team.");
  const stamp = now();
  await c.db.batch([
    c.db
      .prepare(
        "INSERT INTO records (id,workspace_id,member_id,kind,data,revision,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)",
      )
      .bind(
        recordId,
        c.workspace.id,
        owner,
        kind,
        JSON.stringify({ ...data, kind }),
        stamp,
        stamp,
      ),
    event(c, `${kind}.created`, recordId),
  ]);
  return record(c, recordId);
}
export async function updateRecord(
  c: Context,
  old: RecordItem,
  updates: Record<string, unknown>,
  expected?: number,
) {
  const revision = expected ?? old.revision;
  const rid = old.id;
  // These live in the row's own columns, not in its JSON document.
  const data: Record<string, unknown> = { ...old };
  for (const column of ["id", "memberId", "createdAt", "updatedAt", "revision"])
    delete data[column];
  const result = await c.db.batch([
    c.db
      .prepare(
        "UPDATE records SET data = ?, revision = revision+1, updated_at = ? WHERE id = ? AND workspace_id = ? AND revision = ?",
      )
      .bind(
        JSON.stringify({ ...data, ...updates }),
        now(),
        rid,
        c.workspace.id,
        revision,
      ),
    c.db
      .prepare(
        "INSERT INTO audit (id,workspace_id,member_id,action,record_id,created_at) SELECT ?,?,?,?,?,? WHERE changes() > 0",
      )
      .bind(id(), c.workspace.id, c.user.id, `${old.kind}.updated`, rid, now()),
  ]);
  if (!result[0].meta.changes)
    throw new HttpError(409, "This record changed. Refresh it and try again.");
  return record(c, rid);
}
export async function allRecords(c: Context) {
  const rows = isManager(c)
    ? await c.db
        .prepare(
          "SELECT * FROM records WHERE workspace_id = ? ORDER BY created_at DESC",
        )
        .bind(c.workspace.id)
        .all<RecordRow>()
    : await c.db
        .prepare(
          "SELECT * FROM records WHERE workspace_id = ? AND (member_id = ? OR kind = 'product') ORDER BY created_at DESC",
        )
        .bind(c.workspace.id, c.user.id)
        .all<RecordRow>();
  return rows.results.map(hydrate);
}
export function aiKey() {
  return env.OPENAI_API_KEY;
}
export function responseError(error: unknown) {
  if (error instanceof HttpError)
    return Response.json(
      { ...error.extra, error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  console.error(
    "Sales Studio request failed",
    error instanceof Error ? error.name : "Error",
  );
  return Response.json(
    {
      error:
        "We could not save that change. Your input is still here; please try again.",
    },
    { status: 500 },
  );
}
export async function seedExamples(db: D1Database, ws: string, mid: string) {
  const time = now();
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const sampleMember = `${ws}_jamie`;
  const statements = [
    db
      .prepare(
        "INSERT OR IGNORE INTO members (id,workspace_id,user_id,name,email,role,example) VALUES (?,?,NULL,'Jamie Chen','jamie@example.com','adviser',1)",
      )
      .bind(sampleMember, ws),
  ];
  const add = (
    key: string,
    kind: Kind,
    data: Record<string, unknown>,
    owner = mid,
    date = time,
  ) =>
    statements.push(
      db
        .prepare(
          "INSERT OR IGNORE INTO records (id,workspace_id,member_id,kind,data,revision,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)",
        )
        .bind(
          `${ws}_${key}`,
          ws,
          owner,
          kind,
          JSON.stringify({ ...data, kind, example: true }),
          date,
          date,
        ),
    );
  const names = [
    [
      "Sarah Tan",
      34,
      6500,
      "Protect my family and review existing hospital cover.",
      "Employer hospital plan. Personal cover needs review.",
      "Partner and one child",
      "Meeting booked",
    ],
    [
      "James Lim",
      42,
      9000,
      "Income protection and a manageable monthly budget.",
      "Life policy started five years ago.",
      "Partner and two children",
      "Following up",
    ],
    [
      "Emily Wong",
      29,
      4800,
      "Understand a simple starting point for protection.",
      "",
      "None",
      "New",
    ],
    [
      "Daniel Koh",
      38,
      7200,
      "Review coverage after becoming a parent.",
      "Employer coverage only.",
      "Partner and a newborn",
      "Contacted",
    ],
    [
      "Rachel Ng",
      45,
      8000,
      "Review existing cover and next policy anniversary.",
      "Existing protection policies.",
      "Partner",
      "Won",
    ],
  ];
  names.forEach((n, i) =>
    add(
      `lead${i}`,
      "lead",
      {
        name: n[0],
        age: n[1],
        income: n[2],
        goals: n[3],
        existingCover: n[4],
        dependants: n[5],
        stage: n[6],
        email: `${String(n[0]).split(" ")[0].toLowerCase()}@example.com`,
        phone: "",
        budget: i === 0 ? 250 : null,
        notes: "Fictional example. Replace with your own lead.",
        lastContact: i ? today : "",
        nextMeeting: i === 0 ? `${tomorrow}T10:00` : "",
        contactAllowed: true,
      },
      i === 3 ? sampleMember : mid,
    ),
  );
  [
    ["Clarify the monthly budget", 1, today],
    ["Prepare questions for the first meeting", 0, today],
    ["Agree on a review call", 4, tomorrow],
  ].forEach((t, i) =>
    add(`task${i}`, "task", {
      leadId: `${ws}_lead${t[1]}`,
      title: t[0],
      due: t[2],
      status: "open",
      channel: i === 1 ? "Meeting" : "WhatsApp",
      context: "",
      draft: "",
      sentAt: "",
    }),
  );
  const transcript =
    "Thank you for meeting with me today. I would like to understand what matters most to you before we discuss any products. What would you most like your insurance to protect? Tell me about the cover you already have through work. For example, a hospital plan and an income protection policy address different needs. Every product has exclusions and limitations, and we should review those together. Does that make sense so far? What questions would you like to explore? As a next step, I can help organise the information we still need. Shall we schedule a short follow-up next Tuesday?";
  for (let i = 0; i < 3; i++) {
    const report = assessTranscript(transcript, 90, []);
    report.method = "example";
    report.score = [62, 70, 78][i];
    report.summary =
      "Fictional sample report showing how a practice review is organised.";
    add(
      `session${i}`,
      "session",
      {
        leadId: `${ws}_lead0`,
        prepId: "",
        title: [
          "Getting the opening right",
          "Explaining cover clearly",
          "A clearer next step",
        ][i],
        mode: "practice",
        duration: 90,
        transcript,
        transcriptSource: "example",
        segments: [],
        report,
        status: "saved",
        hasMedia: false,
        hasAudio: false,
        mediaType: "",
        consent: true,
        consentName: "Example",
        consentAt: time,
        aiConsent: false,
        slideMarks: [],
        notes: "Fictional training example. No customer recording.",
        reviews: [],
      },
      mid,
      new Date(Date.now() - (6 - i * 2) * 86400000).toISOString(),
    );
  }
  await db.batch(statements);
}
