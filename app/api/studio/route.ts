import { z } from "zod";
import {
  context,
  record,
  createRecord,
  updateRecord,
  allRecords,
  manager,
  event,
  id,
  hash,
  now,
  aiKey,
  responseError,
  HttpError,
  checkOrigin,
  seedExamples,
  bucket,
  publicOrigin,
  secureCookie,
  type Context,
} from "@/lib/server";
import { accounts } from "@/lib/identity";
import {
  prepareMeeting,
  assessTranscript,
  draftFollowup,
} from "@/lib/coaching";
import { STAGES, type Product } from "@/lib/types";
export const dynamic = "force-dynamic";
const text = z.string().max(10000);
const short = z.string().trim().max(200);
const optText = text.optional().default("");
const leadSchema = z.object({
  name: short.min(1),
  email: z.union([z.string().email(), z.literal("")]).default(""),
  phone: short.default(""),
  age: z.number().int().min(18).max(110).nullable().default(null),
  income: z.number().min(0).max(10000000).nullable().default(null),
  budget: z.number().min(0).max(1000000).nullable().default(null),
  goals: optText,
  existingCover: optText,
  dependants: short.default(""),
  notes: optText,
  stage: z.enum(STAGES as [string, ...string[]]).default("New"),
  lastContact: short.default(""),
  nextMeeting: short.default(""),
  contactAllowed: z.boolean().default(true),
});
const taskSchema = z.object({
  leadId: short.min(1),
  title: short.min(1),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["open", "done"]).default("open"),
  channel: z.enum(["WhatsApp", "Email", "Call", "Meeting"]).default("WhatsApp"),
  context: optText,
  draft: optText,
});
const productSchema = z.object({
  title: short.min(1),
  provider: short.min(1),
  facts: text.min(20),
  source: z
    .union([
      z
        .string()
        .url()
        .refine(
          (s) => /^https?:\/\//i.test(s),
          "Use an HTTP or HTTPS source URL",
        ),
      z.literal(""),
    ])
    .default(""),
  reviewed: z.boolean(),
});
const segments = z
  .array(
    z
      .object({
        text: z.string().max(5000),
        start: z.number().min(0).max(7200),
        end: z.number().min(0).max(7200),
      })
      .refine((s) => s.end >= s.start),
  )
  .max(2000);
const safe = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "no-store" } });
// What the client sends for each action. The body is not validated as a whole.
// Each `unknown` input is parsed with zod, coerced or only tested for
// truthiness where it is used, and the ids and the revision only ever reach
// bound SQL parameters scoped to the caller's workspace.
type Revision = { revision?: number };
type StudioRequest =
  | ({
      action: "save_lead";
      id?: string;
      memberId?: string;
      reason?: unknown;
      data?: unknown;
    } & Revision)
  | ({
      action: "save_task" | "save_product";
      id?: string;
      data?: unknown;
    } & Revision)
  | ({ action: "complete_task"; id: string; done?: unknown } & Revision)
  | {
      action:
        | "draft_followup"
        | "mark_sent"
        | "analyse"
        | "withdraw_session"
        | "delete_session";
      id: string;
    }
  | { action: "prepare"; leadId: string; productIds?: unknown; goal?: unknown }
  | ({ action: "save_prep"; id: string; data?: unknown } & Revision)
  | ({ action: "review_prep"; id: string; reviewed?: unknown } & Revision)
  | { action: "create_session"; data?: unknown }
  | {
      action: "finish_session";
      id: string;
      duration?: unknown;
      videoParts?: unknown;
      audioParts?: unknown;
      partial?: unknown;
      slideMarks?: unknown;
    }
  | ({
      action: "save_transcript";
      id: string;
      transcript?: unknown;
      source?: unknown;
      segments?: unknown;
    } & Revision)
  | ({ action: "session_note"; id: string; notes?: unknown } & Revision)
  | { action: "coach_comment"; id: string; text?: unknown }
  | { action: "settings"; name?: unknown }
  | { action: "remove_examples" | "load_examples" }
  | { action: "invite"; email?: unknown; role?: unknown }
  | { action: "join"; token?: unknown }
  | { action: "reset_link"; memberId?: unknown }
  | { action: "remove_access"; memberId?: unknown };
type InvitationRow = {
  token_hash: string;
  workspace_id: string;
  email: string;
  role: string;
  expires_at: string;
  used_by: string | null;
};
async function ownsWorkspace(c: Context) {
  const workspace = await c.db
    .prepare("SELECT owner_id FROM workspaces WHERE id = ?")
    .bind(c.workspace.id)
    .first<{ owner_id: string }>();
  return workspace?.owner_id === c.identity.userId;
}
/**
 * The teammate an account action is about. These actions exist only where
 * Sales Studio manages the passwords, and only for the workspace owner
 * acting on somebody else.
 */
async function teammate(c: Context, memberId: unknown) {
  const builtIn = accounts();
  if (!builtIn)
    throw new HttpError(404, "This server does not manage passwords.");
  if (!(await ownsWorkspace(c)))
    throw new HttpError(
      403,
      "Only the workspace owner can manage a teammate's sign-in.",
    );
  const member = await c.db
    .prepare(
      "SELECT id,user_id,email FROM members WHERE id = ? AND workspace_id = ? AND example = 0",
    )
    .bind(z.string().min(1).max(100).parse(memberId), c.workspace.id)
    .first<{ id: string; user_id: string; email: string }>();
  if (!member)
    throw new HttpError(404, "That teammate is not in this workspace.");
  if (member.user_id === c.identity.userId)
    throw new HttpError(
      422,
      "This is for teammates. Your own password is under Your account in Settings.",
    );
  return { builtIn, member };
}
/** For the owner: the members of this workspace who cannot sign in. */
async function membersWithoutAccess(c: Context) {
  const ids = await accounts()!.withoutAccess();
  if (!ids.length) return [];
  const rows = await c.db
    .prepare(
      `SELECT id FROM members WHERE workspace_id = ? AND user_id IN (${ids.map(() => "?").join(",")})`,
    )
    .bind(c.workspace.id, ...ids)
    .all<{ id: string }>();
  return rows.results.map((row) => row.id);
}
export async function GET() {
  try {
    const c = await context();
    const members = await c.db
      .prepare(
        "SELECT id,workspace_id,name,email,role,example FROM members WHERE workspace_id = ?",
      )
      .bind(c.workspace.id)
      .all();
    const owner = accounts() ? await ownsWorkspace(c) : false;
    return safe({
      user: c.user,
      workspace: c.workspace,
      members: members.results,
      records: await allRecords(c),
      aiEnabled: !!aiKey(),
      // Present only where Sales Studio signs people in itself.
      account: accounts()
        ? {
            email: c.identity.email,
            name: c.identity.displayName,
            owner,
            noAccess: owner ? await membersWithoutAccess(c) : [],
          }
        : null,
    });
  } catch (e) {
    return responseError(e);
  }
}
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const raw = await request.text();
    if (raw.length > 250000)
      throw new HttpError(413, "This note is too large. Please shorten it.");
    let b: StudioRequest;
    try {
      b = JSON.parse(raw);
    } catch {
      throw new HttpError(400, "Please send a valid request.");
    }
    const c = await context();
    let result: unknown;
    switch (b.action) {
      case "save_lead": {
        const data = leadSchema.parse(b.data);
        if (!b.id && data.stage === "Won" && !String(b.reason || "").trim())
          throw new HttpError(422, "Confirm how this sale was completed.");
        if (b.id) {
          const old = await record(c, b.id, "lead");
          if (
            data.stage === "Won" &&
            old.stage !== "Won" &&
            !String(b.reason || "").trim()
          )
            throw new HttpError(
              422,
              "Confirm how this sale was completed before marking it won.",
            );
          result = await updateRecord(
            c,
            old,
            {
              ...data,
              ...(b.reason
                ? { closeReason: String(b.reason).slice(0, 1000) }
                : {}),
            },
            b.revision,
          );
        } else
          result = await createRecord(
            c,
            "lead",
            {
              ...data,
              ...(b.reason
                ? { closeReason: String(b.reason).slice(0, 1000) }
                : {}),
            },
            b.memberId || c.user.id,
          );
        break;
      }
      case "save_task": {
        const data = taskSchema.parse(b.data);
        const lead = await record(c, data.leadId, "lead");
        if (b.id) {
          const old = await record(c, b.id, "task");
          if (old.leadId !== data.leadId)
            throw new HttpError(
              422,
              "Create a new follow-up to change its contact.",
            );
          result = await updateRecord(c, old, data, b.revision);
        } else
          result = await createRecord(
            c,
            "task",
            { ...data, sentAt: "" },
            lead.memberId,
          );
        break;
      }
      case "complete_task": {
        const old = await record(c, b.id, "task");
        result = await updateRecord(
          c,
          old,
          {
            status: b.done ? "done" : "open",
            completedAt: b.done ? now() : "",
          },
          b.revision,
        );
        break;
      }
      case "draft_followup": {
        const task = await record(c, b.id, "task");
        const lead = await record(c, task.leadId, "lead");
        if (!lead.contactAllowed)
          throw new HttpError(422, "This lead is marked do not contact.");
        const draft = draftFollowup(lead, task);
        result = await updateRecord(c, task, { draft });
        break;
      }
      case "mark_sent": {
        const task = await record(c, b.id, "task");
        const lead = await record(c, task.leadId, "lead");
        if (!lead.contactAllowed)
          throw new HttpError(422, "This lead is marked do not contact.");
        result = await updateRecord(c, task, { sentAt: now() });
        await updateRecord(c, lead, { lastContact: now().slice(0, 10) });
        break;
      }
      case "prepare": {
        const lead = await record(c, b.leadId, "lead");
        const products = (await allRecords(c)).filter(
          (r) =>
            r.kind === "product" &&
            Array.isArray(b.productIds) &&
            b.productIds.includes(r.id),
        ) as Product[];
        result = await createRecord(
          c,
          "prep",
          prepareMeeting(
            lead,
            short.parse(
              b.goal || "Understand their needs and agree on the next step.",
            ),
            products,
          ),
          lead.memberId,
        );
        break;
      }
      case "save_prep": {
        const old = await record(c, b.id, "prep");
        const slide = z.object({
          title: short.min(1),
          subtitle: short.optional(),
          bullets: z.array(z.string().max(1500)).min(1).max(10),
          notes: z.string().max(4000),
        });
        const data = z
          .object({
            title: short.min(1),
            slides: z.array(slide).min(1).max(15),
          })
          .parse(b.data);
        result = await updateRecord(
          c,
          old,
          { ...data, reviewed: false },
          b.revision,
        );
        break;
      }
      case "review_prep": {
        const old = await record(c, b.id, "prep");
        result = await updateRecord(
          c,
          old,
          {
            reviewed: !!b.reviewed,
            reviewedAt: now(),
            reviewedBy: c.user.name,
          },
          b.revision,
        );
        break;
      }
      case "save_product": {
        manager(c);
        const data = productSchema.parse(b.data);
        result = b.id
          ? await updateRecord(
              c,
              await record(c, b.id, "product"),
              data,
              b.revision,
            )
          : await createRecord(c, "product", data);
        break;
      }
      case "create_session": {
        const data = z
          .object({
            leadId: short.default(""),
            prepId: short.default(""),
            title: short.min(1),
            mode: z.enum(["practice", "meeting"]),
            consent: z.literal(true),
            consentName: short.min(1),
            aiConsent: z.boolean().default(false),
          })
          .parse(b.data);
        let owner = c.user.id;
        if (data.leadId)
          owner = (await record(c, data.leadId, "lead")).memberId;
        if (data.mode === "meeting" && !data.leadId)
          throw new HttpError(422, "Choose the customer for this meeting.");
        if (data.prepId) {
          const p = await record(c, data.prepId, "prep");
          if (p.leadId !== data.leadId)
            throw new HttpError(
              422,
              "This presentation belongs to a different lead.",
            );
        }
        result = await createRecord(
          c,
          "session",
          {
            ...data,
            duration: 0,
            transcript: "",
            transcriptSource: "manual",
            segments: [],
            report: null,
            status: "draft",
            mediaType: "",
            hasMedia: false,
            hasAudio: false,
            consentAt: now(),
            slideMarks: [],
            notes: "",
            reviews: [],
          },
          owner,
        );
        break;
      }
      case "finish_session": {
        const old = await record(c, b.id, "session");
        if (old.status === "saved") return safe({ record: old });
        const duration = z.number().min(0).max(7200).parse(b.duration);
        const parts = (
          await c.db
            .prepare(
              "SELECT channel,part,bytes,mime FROM media_parts WHERE session_id = ? AND workspace_id = ? ORDER BY channel,part",
            )
            .bind(old.id, c.workspace.id)
            .all<{
              channel: string;
              part: number;
              bytes: number;
              mime: string;
            }>()
        ).results;
        for (const channel of ["video", "audio"] as const) {
          const p = parts.filter((r) => r.channel === channel);
          if (p.some((r, i) => r.part !== i))
            throw new HttpError(
              409,
              "Some recording parts have not uploaded yet. Retry the upload.",
            );
          const expected = Number(
            (channel === "video" ? b.videoParts : b.audioParts) || 0,
          );
          if (expected !== p.length)
            throw new HttpError(
              409,
              "Your recording is not fully uploaded yet. Please retry.",
            );
        }
        const data = {
          duration,
          hasMedia: parts.some((p) => p.channel === "video"),
          hasAudio: parts.some((p) => p.channel === "audio"),
          mediaType: parts[0]?.mime || "",
          status: b.partial ? "partial" : "saved",
          slideMarks: z
            .array(
              z.object({
                slide: z.number().int().min(0).max(20),
                time: z.number().min(0).max(7200),
              }),
            )
            .max(500)
            .parse(b.slideMarks || []),
        };
        result = await updateRecord(c, old, data);
        break;
      }
      case "save_transcript": {
        const old = await record(c, b.id, "session");
        const transcript = z.string().max(100000).parse(b.transcript);
        const source = z.enum(["manual", "live"]).parse(b.source || "manual");
        const seg = source === "live" ? segments.parse(b.segments || []) : [];
        if (seg.some((s) => s.end > old.duration + 10))
          throw new HttpError(
            422,
            "Transcript timestamps exceed the recording.",
          );
        result = await updateRecord(
          c,
          old,
          { transcript, transcriptSource: source, segments: seg, report: null },
          b.revision,
        );
        break;
      }
      case "analyse": {
        const old = await record(c, b.id, "session");
        if (!old.consent)
          throw new HttpError(403, "Processing permission was withdrawn.");
        if (!old.transcript.trim())
          throw new HttpError(
            422,
            "Add a transcript first, or connect automatic transcription in Settings.",
          );
        result = await updateRecord(c, old, {
          report: assessTranscript(old.transcript, old.duration, old.segments),
        });
        break;
      }
      case "session_note": {
        const old = await record(c, b.id, "session");
        result = await updateRecord(
          c,
          old,
          { notes: text.parse(b.notes) },
          b.revision,
        );
        break;
      }
      case "coach_comment": {
        manager(c);
        const old = await record(c, b.id, "session");
        const comment = z.string().trim().min(1).max(2000).parse(b.text);
        result = await updateRecord(c, old, {
          reviews: [
            ...old.reviews,
            { text: comment, author: c.user.name, date: now() },
          ],
        });
        break;
      }
      case "withdraw_session": {
        const old = await record(c, b.id, "session");
        result = await updateRecord(c, old, {
          consent: false,
          aiConsent: false,
          report: null,
          notes: `${old.notes}\nRecording permission withdrawn ${now()}.`,
        });
        break;
      }
      case "delete_session": {
        const old = await record(c, b.id, "session");
        const parts = await c.db
          .prepare(
            "SELECT object_key FROM media_parts WHERE session_id=? AND workspace_id=?",
          )
          .bind(old.id, c.workspace.id)
          .all<{
            object_key: string;
          }>();
        if (parts.results.length)
          await bucket().delete(parts.results.map((p) => p.object_key));
        await c.db.batch([
          c.db
            .prepare(
              "DELETE FROM media_parts WHERE session_id = ? AND workspace_id = ?",
            )
            .bind(old.id, c.workspace.id),
          c.db
            .prepare("DELETE FROM records WHERE id = ? AND workspace_id = ?")
            .bind(old.id, c.workspace.id),
          event(c, "session.deleted", old.id),
        ]);
        result = { deleted: old.id };
        break;
      }
      case "settings": {
        manager(c);
        const name = short.min(1).parse(b.name);
        await c.db
          .prepare("UPDATE workspaces SET name = ? WHERE id = ?")
          .bind(name, c.workspace.id)
          .run();
        result = { name };
        break;
      }
      case "remove_examples": {
        manager(c);
        const all = await allRecords(c);
        const leadIds = new Set(
          all.filter((r) => r.kind === "lead" && r.example).map((r) => r.id),
        );
        const remove = all.filter(
          (r) => r.example || ("leadId" in r && leadIds.has(r.leadId)),
        );
        for (const item of remove) {
          const parts = await c.db
            .prepare(
              "SELECT object_key FROM media_parts WHERE workspace_id=? AND session_id=?",
            )
            .bind(c.workspace.id, item.id)
            .all<{
              object_key: string;
            }>();
          const evidence = item.kind === "task" ? item.evidence || [] : [];
          const keys = [
            ...parts.results.map((p) => p.object_key),
            ...evidence.map((e) => e.key),
          ];
          if (keys.length) await bucket().delete(keys);
          await c.db.batch([
            c.db
              .prepare(
                "DELETE FROM media_parts WHERE workspace_id=? AND session_id=?",
              )
              .bind(c.workspace.id, item.id),
            c.db
              .prepare("DELETE FROM records WHERE workspace_id=? AND id=?")
              .bind(c.workspace.id, item.id),
          ]);
        }
        await event(c, "examples.removed", c.workspace.id).run();
        result = { deleted: remove.length };
        break;
      }
      case "load_examples": {
        manager(c);
        await seedExamples(c.db, c.workspace.id, c.user.id);
        result = { loaded: true };
        break;
      }
      case "invite": {
        manager(c);
        const email = z.string().email().toLowerCase().parse(b.email);
        const role = z.enum(["manager", "adviser"]).parse(b.role || "adviser");
        const token = id() + id();
        await c.db
          .prepare(
            "INSERT INTO invitations (token_hash,workspace_id,email,role,expires_at) VALUES (?,?,?,?,?)",
          )
          .bind(
            await hash(token),
            c.workspace.id,
            email,
            role,
            new Date(Date.now() + 7 * 86400000).toISOString(),
          )
          .run();
        result = {
          inviteUrl: `${publicOrigin(request)}/?invite=${token}`,
          email,
        };
        break;
      }
      case "join": {
        const tokenHash = await hash(
          z.string().min(30).max(100).parse(b.token),
        );
        const invitation = await c.db
          .prepare(
            "SELECT * FROM invitations WHERE token_hash = ? AND used_by IS NULL AND expires_at > ?",
          )
          .bind(tokenHash, now())
          .first<InvitationRow>();
        if (
          !invitation ||
          invitation.email.toLowerCase() !== c.identity.email.toLowerCase()
        )
          throw new HttpError(
            403,
            "This invitation is expired, used, or belongs to another email address.",
          );
        const mid = `member_${(await hash(c.identity.userId + invitation.workspace_id)).slice(0, 28)}`;
        const resultRows = await c.db.batch([
          c.db
            .prepare(
              "INSERT OR IGNORE INTO members (id,workspace_id,user_id,name,email,role,example) SELECT ?,workspace_id,?,?,?,role,0 FROM invitations WHERE token_hash = ? AND used_by IS NULL AND expires_at > ?",
            )
            .bind(
              mid,
              c.identity.userId,
              c.user.name,
              c.identity.email,
              tokenHash,
              now(),
            ),
          c.db
            .prepare(
              "UPDATE invitations SET used_by = ? WHERE token_hash = ? AND used_by IS NULL",
            )
            .bind(c.identity.userId, tokenHash),
        ]);
        if (!resultRows[1].meta.changes)
          throw new HttpError(409, "This invitation was already used.");
        return Response.json(
          { joined: true },
          {
            headers: {
              "Set-Cookie": `studio_workspace=${invitation.workspace_id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secureCookie(request)}`,
              "Cache-Control": "no-store",
            },
          },
        );
      }
      case "reset_link": {
        // A link that lets a teammate choose a new password. There is no
        // email on a standalone server, so the owner passes the link on.
        // Owner only: whoever holds the link can sign in as that teammate.
        const { builtIn, member } = await teammate(c, b.memberId);
        const { token } = await builtIn.createReset(member.user_id);
        await event(c, "reset_link", member.id).run();
        result = {
          resetUrl: `${publicOrigin(request)}/?reset=${token}`,
          email: member.email,
        };
        break;
      }
      case "remove_access": {
        // Signs a teammate out everywhere and stops them signing in again,
        // for example when they leave. Their leads and history stay in the
        // workspace. A new password link gives the access back.
        const { builtIn, member } = await teammate(c, b.memberId);
        await builtIn.removeAccess(member.user_id);
        await event(c, "remove_access", member.id).run();
        result = { email: member.email };
        break;
      }
      default:
        throw new HttpError(400, "Unknown action.");
    }
    return safe({ record: result });
  } catch (e) {
    if (e instanceof z.ZodError)
      return Response.json(
        {
          error: e.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        },
        { status: 422 },
      );
    return responseError(e);
  }
}
