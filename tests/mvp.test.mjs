import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";

// Execute the real TypeScript route handlers against SQLite. Only the hosting
// boundary (authenticated headers, D1 adapter and R2) is replaced in this test.
const root = path.resolve(import.meta.dirname, ".."),
  require = createRequire(import.meta.url);
const sqlite = new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys = ON");
for (const file of fs
  .readdirSync(path.join(root, "drizzle"))
  .filter((f) => f.endsWith(".sql"))
  .sort())
  sqlite.exec(fs.readFileSync(path.join(root, "drizzle", file), "utf8"));
class Statement {
  constructor(sql, args = []) {
    this.sql = sql;
    this.args = args;
  }
  bind(...args) {
    return new Statement(this.sql, args);
  }
  async first() {
    return sqlite.prepare(this.sql).get(...this.args) ?? null;
  }
  async all() {
    return { results: sqlite.prepare(this.sql).all(...this.args) };
  }
  execute() {
    const r = sqlite.prepare(this.sql).run(...this.args);
    return { success: true, meta: { changes: Number(r.changes) } };
  }
  async run() {
    return this.execute();
  }
}
const db = {
  prepare: (sql) => new Statement(sql),
  batch: async (statements) => {
    sqlite.exec("BEGIN");
    try {
      const result = statements.map((s) => s.execute());
      sqlite.exec("COMMIT");
      return result;
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  },
};
const objects = new Map();
const storage = {
  async put(key, bytes, options) {
    objects.set(key, {
      bytes: new Uint8Array(bytes),
      mime: options?.httpMetadata?.contentType,
    });
  },
  async get(key, options) {
    const item = objects.get(key);
    if (!item) return null;
    const offset = options?.range?.offset || 0,
      length = options?.range?.length ?? item.bytes.length;
    const bytes = item.bytes.slice(offset, offset + length);
    return {
      size: bytes.length,
      arrayBuffer: async () => bytes.buffer,
      body: new ReadableStream({
        start(c) {
          c.enqueue(bytes);
          c.close();
        },
      }),
    };
  },
  async delete(keys) {
    for (const key of Array.isArray(keys) ? keys : [keys]) objects.delete(key);
  },
};
const env = { DB: db, BUCKET: storage };
let identity = null,
  preferred = "";
function login(id, email, workspace = "") {
  identity = id ? { id, email } : null;
  preferred = workspace;
}
const cache = new Map();
function loadModule(file) {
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
        headers: async () =>
          new Headers(
            identity
              ? {
                  "oai-authenticated-user-id": identity.id,
                  "oai-authenticated-user-email": identity.email,
                }
              : {},
          ),
        cookies: async () => ({
          get: (key) =>
            key === "studio_workspace" && preferred
              ? { value: preferred }
              : undefined,
        }),
      };
    if (name === "next/navigation")
      return {
        redirect: () => {
          throw new Error("Unexpected redirect");
        },
      };
    if (name.startsWith("@/"))
      return loadModule(path.join(root, name.slice(2)));
    if (name.startsWith("."))
      return loadModule(path.resolve(path.dirname(file), name));
    return require(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, {
    filename: file,
  })(localRequire, loaded, loaded.exports);
  return loaded.exports;
}
const api = loadModule(path.join(root, "app/api/studio/route.ts")),
  media = loadModule(path.join(root, "app/api/media/[id]/route.ts")),
  evidence = loadModule(path.join(root, "app/api/evidence/[id]/route.ts")),
  ai = loadModule(path.join(root, "app/api/ai/route.ts"));
const origin = "https://studio.test";
async function send(body, status = 200, requestOrigin = origin) {
  const r = await api.POST(
    new Request(origin + "/api/studio", {
      method: "POST",
      headers: { "content-type": "application/json", origin: requestOrigin },
      body: JSON.stringify(body),
    }),
  );
  const data = await r.json();
  assert.equal(r.status, status, JSON.stringify(data));
  return data.record ?? data;
}
async function state() {
  const r = await api.GET();
  assert.equal(r.status, 200);
  return r.json();
}
const sampleText =
  "Thank you for meeting with me today. I would like to understand what matters most to you before we look at any options. What would a good outcome look like for you? Tell me about what you use today. For example, the starter package and the full package suit different needs. Every option has limitations, and we should review those together. Does that make sense so far? What questions would you like to explore? As a next step, I can help organise the information we still need. Shall we schedule a short follow-up next Tuesday?";

test("MVP: persistence, tenant boundaries, preparation, recording, coaching and follow-up", async (t) => {
  let workspace, managerId, lead, adviserLead, session, task;
  await t.test("anonymous access is rejected", async () => {
    login(null);
    assert.equal((await api.GET()).status, 401);
    await send({ action: "save_lead", data: { name: "No access" } }, 401);
  });
  await t.test(
    "first login creates a persistent workspace with clearly marked examples",
    async () => {
      login("manager-one", "manager@example.com");
      const s = await state();
      workspace = s.workspace.id;
      managerId = s.user.id;
      assert.equal(s.user.role, "manager");
      assert.equal(s.aiEnabled, false);
      assert.equal(s.records.filter((r) => r.kind === "lead").length, 5);
      assert(s.records.every((r) => r.example));
      assert.equal((await state()).workspace.id, workspace);
    },
  );
  await t.test(
    "lead creation and optimistic concurrency protect saved data",
    async () => {
      lead = await send({
        action: "save_lead",
        data: {
          name: "Alex Test",
          company: "Test Trading",
          goals: "A simpler way to work",
          email: "alex@example.com",
        },
      });
      const old = lead;
      lead = await send({
        action: "save_lead",
        id: lead.id,
        revision: lead.revision,
        data: { ...lead, budget: 200 },
      });
      await send(
        {
          action: "save_lead",
          id: lead.id,
          revision: old.revision,
          data: { ...lead, name: "Stale overwrite" },
        },
        409,
      );
      assert.equal(
        (await state()).records.find((r) => r.id === lead.id).name,
        "Alex Test",
      );
      assert.equal(
        sqlite
          .prepare(
            "SELECT count(*) AS n FROM audit WHERE action=? AND record_id=?",
          )
          .get("lead.updated", lead.id).n,
        1,
      );
      await send(
        { action: "save_lead", data: { name: "Cross origin" } },
        403,
        "https://elsewhere.test",
      );
    },
  );
  await t.test(
    "a lead saved by an earlier version is read into today's fields",
    async () => {
      const created = await send({
        action: "save_lead",
        data: { name: "Earlier Lead", notes: "Met at the trade fair." },
      });
      const stored = () =>
        JSON.parse(
          sqlite.prepare("SELECT data FROM records WHERE id=?").get(created.id)
            .data,
        );
      const earlier = {
        ...stored(),
        age: 36,
        income: 5000,
        existingCover: "An older arrangement",
        dependants: "Partner",
      };
      for (const key of ["company", "currentSituation", "stakeholders"])
        delete earlier[key];
      sqlite
        .prepare("UPDATE records SET data=? WHERE id=?")
        .run(JSON.stringify(earlier), created.id);
      const find = async () =>
        (await state()).records.find((r) => r.id === created.id);
      const read = await find();
      assert.equal(read.currentSituation, "An older arrangement");
      assert.equal(read.stakeholders, "Partner");
      assert.equal(read.company, "");
      assert.equal(
        read.notes,
        "Met at the trade fair.\nRecorded earlier: age 36, monthly income SGD 5,000.",
      );
      for (const key of ["age", "income", "existingCover", "dependants"])
        assert(!(key in read), `${key} is no longer part of a lead`);
      // Reading again must not repeat the note, and a save keeps it once.
      assert.equal((await find()).notes, read.notes);
      await send({
        action: "save_lead",
        id: created.id,
        revision: read.revision,
        data: { ...read, company: "Test Trading" },
      });
      const after = stored();
      assert.equal(after.company, "Test Trading");
      assert.equal(after.currentSituation, "An older arrangement");
      assert.equal(after.notes, read.notes);
      assert.equal((await find()).notes, read.notes);
      for (const key of ["age", "income", "existingCover", "dependants"])
        assert(!(key in after), `${key} is not stored any more`);
    },
  );
  await t.test(
    "another workspace cannot fetch or change these records",
    async () => {
      login("outsider", "outside@example.com");
      assert(!(await state()).records.some((r) => r.id === lead.id));
      await send({ action: "prepare", leadId: lead.id }, 404);
      await send(
        { action: "save_lead", id: lead.id, data: { name: "Wrong workspace" } },
        404,
      );
    },
  );
  await t.test(
    "invitations require the invited email and grant the specified role once",
    async () => {
      login("manager-one", "manager@example.com");
      const invite = await send({
        action: "invite",
        email: "adviser@example.com",
        role: "adviser",
      });
      const token = new URL(invite.inviteUrl).searchParams.get("invite");
      login("outsider", "outside@example.com");
      await send({ action: "join", token }, 403);
      login("adviser-one", "adviser@example.com");
      await send({ action: "join", token });
      preferred = workspace;
      const s = await state();
      assert.equal(s.user.role, "adviser");
      assert(!s.records.some((r) => r.id === lead.id));
      await send({ action: "join", token }, 403);
      await send({ action: "prepare", leadId: lead.id }, 404);
      await send({ action: "settings", name: "No rights" }, 403);
      adviserLead = await send({
        action: "save_lead",
        data: { name: "Adviser contact" },
      });
      await send(
        {
          action: "save_lead",
          memberId: managerId,
          data: { name: "Wrong owner" },
        },
        403,
      );
    },
  );
  await t.test(
    "manager sees adviser records and preparation preserves known and missing facts",
    async () => {
      login("manager-one", "manager@example.com");
      assert((await state()).records.some((r) => r.id === adviserLead.id));
      const prep = await send({ action: "prepare", leadId: lead.id });
      assert.equal(prep.method, "guided");
      assert.equal(prep.reviewed, false);
      assert(prep.slides.length >= 5);
      assert(prep.missing.length > 0);
      assert(JSON.stringify(prep).includes("Alex"));
      const reviewed = await send({
        action: "review_prep",
        id: prep.id,
        revision: prep.revision,
        reviewed: true,
      });
      assert(reviewed.reviewed);
      const edited = await send({
        action: "save_prep",
        id: prep.id,
        revision: reviewed.revision,
        data: { title: prep.title, slides: prep.slides },
      });
      assert.equal(edited.reviewed, false);
      await send(
        {
          action: "save_product",
          data: {
            title: "Source test",
            provider: "Test",
            facts: "Some verified product facts to use in a discussion.",
            source: "javascript:alert(1)",
            reviewed: true,
          },
        },
        422,
      );
    },
  );
  await t.test(
    "recordings require consent and a linked customer for live meetings",
    async () => {
      await send(
        {
          action: "create_session",
          data: {
            title: "No consent",
            mode: "practice",
            consent: false,
            consentName: "Me",
          },
        },
        422,
      );
      await send(
        {
          action: "create_session",
          data: {
            title: "No lead",
            mode: "meeting",
            consent: true,
            consentName: "Customer",
          },
        },
        422,
      );
      session = await send({
        action: "create_session",
        data: {
          title: "Test practice",
          leadId: lead.id,
          mode: "practice",
          consent: true,
          consentName: "Adviser",
          aiConsent: false,
        },
      });
    },
  );
  await t.test(
    "recording parts resume idempotently and playback supports byte ranges",
    async () => {
      const bytes = new Uint8Array([
        0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8,
      ]);
      const req = () =>
        new Request(`${origin}/api/media/${session.id}?channel=video&part=0`, {
          method: "PUT",
          headers: { origin, "content-type": "video/webm" },
          body: bytes,
        });
      const params = { params: Promise.resolve({ id: session.id }) };
      assert.equal((await media.PUT(req(), params)).status, 200);
      const duplicate = await media.PUT(req(), params);
      assert((await duplicate.json()).duplicate);
      await send(
        {
          action: "finish_session",
          id: session.id,
          duration: 90,
          videoParts: 2,
          audioParts: 0,
        },
        409,
      );
      session = await send({
        action: "finish_session",
        id: session.id,
        duration: 90,
        videoParts: 1,
        audioParts: 0,
      });
      assert.equal(session.hasMedia, true);
      const response = await media.GET(
        new Request(`${origin}/api/media/${session.id}`, {
          headers: { range: "bytes=4-7" },
        }),
        params,
      );
      assert.equal(response.status, 206);
      assert.equal(response.headers.get("content-range"), "bytes 4-7/12");
      assert.deepEqual(
        [...new Uint8Array(await response.arrayBuffer())],
        [1, 2, 3, 4],
      );
      assert.equal(
        (
          await media.GET(
            new Request(`${origin}/api/media/${session.id}`, {
              headers: { range: "bytes=50-70" },
            }),
            params,
          )
        ).status,
        416,
      );
      login("adviser-one", "adviser@example.com", workspace);
      assert.equal(
        (
          await media.GET(
            new Request(`${origin}/api/media/${session.id}`),
            params,
          )
        ).status,
        404,
      );
      login("manager-one", "manager@example.com");
    },
  );
  await t.test(
    "checklist reviews are transparent, editable, and consent-aware",
    async () => {
      session = await send({
        action: "save_transcript",
        id: session.id,
        revision: session.revision,
        transcript: sampleText,
        source: "manual",
      });
      session = await send({ action: "analyse", id: session.id });
      assert.equal(session.report.method, "checklist");
      assert(session.report.score >= 0 && session.report.score <= 100);
      assert.equal(session.report.annotations.length, 0);
      session = await send({
        action: "save_transcript",
        id: session.id,
        revision: session.revision,
        transcript: "Hello there.",
        source: "manual",
      });
      assert.equal(session.report, null);
      session = await send({ action: "analyse", id: session.id });
      assert.equal(session.report.score, null);
      session = await send({ action: "withdraw_session", id: session.id });
      await send({ action: "analyse", id: session.id }, 403);
      assert.equal(
        (
          await media.GET(new Request(`${origin}/api/media/${session.id}`), {
            params: Promise.resolve({ id: session.id }),
          })
        ).status,
        403,
      );
      await send({ action: "delete_session", id: session.id });
      assert.equal(objects.size, 0);
    },
  );
  await t.test(
    "follow-ups persist context, support evidence, and honour do-not-contact",
    async () => {
      task = await send({
        action: "save_task",
        data: {
          leadId: lead.id,
          title: "Agree on a review",
          due: "2026-09-15",
          channel: "Email",
          context: "They asked for a short follow-up.",
        },
      });
      task = await send({ action: "draft_followup", id: task.id });
      assert(task.draft.includes("Alex"));
      const image = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
      const params = { params: Promise.resolve({ id: task.id }) };
      assert.equal(
        (
          await evidence.PUT(
            new Request(`${origin}/api/evidence/${task.id}`, {
              method: "PUT",
              headers: { origin, "content-type": "image/png" },
              body: image,
            }),
            params,
          )
        ).status,
        200,
      );
      const saved = (await state()).records.find((r) => r.id === task.id);
      assert.equal(saved.evidence.length, 1);
      assert.equal(
        (
          await evidence.GET(
            new Request(
              `${origin}/api/evidence/${task.id}?file=${saved.evidence[0].id}`,
            ),
            params,
          )
        ).status,
        200,
      );
      lead = await send({
        action: "save_lead",
        id: lead.id,
        revision: lead.revision,
        data: { ...lead, contactAllowed: false },
      });
      await send({ action: "draft_followup", id: task.id }, 422);
      await send({ action: "mark_sent", id: task.id }, 422);
      await send({ action: "complete_task", id: task.id, done: true });
      assert.equal(
        (await state()).records.find((r) => r.id === task.id).status,
        "done",
      );
    },
  );
  await t.test(
    "customer conversion requires a confirmation and retains history",
    async () => {
      await send(
        {
          action: "save_lead",
          id: lead.id,
          revision: lead.revision,
          data: { ...lead, stage: "Won" },
        },
        422,
      );
      lead = await send({
        action: "save_lead",
        id: lead.id,
        revision: lead.revision,
        reason: "Contract signed",
        data: { ...lead, stage: "Won" },
      });
      assert.equal(lead.stage, "Won");
      assert(
        (await state()).records.some(
          (r) => r.kind === "task" && r.leadId === lead.id,
        ),
      );
    },
  );
  await t.test(
    "removing examples removes their linked work but preserves real leads",
    async () => {
      const sample = (await state()).records.find(
        (r) => r.kind === "lead" && r.example,
      );
      const prep = await send({ action: "prepare", leadId: sample.id });
      await send({ action: "remove_examples" });
      const s = await state();
      assert(!s.records.some((r) => r.example || r.id === prep.id));
      assert(s.records.some((r) => r.id === lead.id));
      assert(s.records.some((r) => r.id === adviserLead.id));
    },
  );
  await t.test(
    "a missing or malformed record id is refused as a client error",
    async (t) => {
      login("manager-one", "manager@example.com");
      // Every failure that becomes a 500 is logged, so nothing may be logged.
      const failures = t.mock.method(console, "error", () => {});
      const unavailable = { error: "This record is not available." };
      const before = (await state()).records;
      for (const action of [
        "complete_task",
        "draft_followup",
        "mark_sent",
        "save_prep",
        "review_prep",
        "finish_session",
        "save_transcript",
        "analyse",
        "session_note",
        "coach_comment",
        "withdraw_session",
        "delete_session",
      ])
        assert.deepEqual(await send({ action }, 404), unavailable, action);
      assert.deepEqual(await send({ action: "prepare" }, 404), unavailable);
      for (const id of [null, 42, true, [lead.id], { id: lead.id }])
        assert.deepEqual(
          await send({ action: "review_prep", id, reviewed: true }, 404),
          unavailable,
          JSON.stringify(id),
        );
      // The AI route reads the same ids once a key is configured. Each lookup
      // comes before any call to the provider, which this test never allows.
      t.mock.method(globalThis, "fetch", async () => {
        throw new Error("The test must not call the AI provider.");
      });
      env.OPENAI_API_KEY = "not-a-real-key";
      try {
        for (const action of ["prepare", "coach", "transcribe", "followup"]) {
          const response = await ai.POST(
            new Request(origin + "/api/ai", {
              method: "POST",
              headers: { origin, "content-type": "application/json" },
              body: JSON.stringify({ action }),
            }),
          );
          assert.equal(response.status, 404, action);
          assert.deepEqual(await response.json(), unavailable, action);
        }
      } finally {
        delete env.OPENAI_API_KEY;
      }
      assert.equal(failures.mock.callCount(), 0);
      assert.deepEqual((await state()).records, before);
    },
  );
  await t.test(
    "a malformed body, owner or revision is refused as a client error",
    async (t) => {
      login("manager-one", "manager@example.com");
      const failures = t.mock.method(console, "error", () => {});
      const before = (await state()).records;
      const invalid = { error: "Please send a valid request." };
      const post = (route, url, body) =>
        route.POST(
          new Request(origin + url, {
            method: "POST",
            headers: { origin, "content-type": "application/json" },
            body,
          }),
        );
      // Valid JSON, but not an object to read an action from.
      for (const body of ["null", "[]", '"save_lead"', "5"]) {
        const response = await post(api, "/api/studio", body);
        assert.equal(response.status, 400, body);
        assert.deepEqual(await response.json(), invalid, body);
      }
      // An owner that is not a member id is answered like an unknown member.
      for (const memberId of [{ id: managerId }, [managerId]])
        assert.deepEqual(
          await send(
            { action: "save_lead", memberId, data: { name: "Bad owner" } },
            422,
          ),
          { error: "Choose a member of this team." },
          JSON.stringify(memberId),
        );
      // A revision that is not a number is answered like one that is stale,
      // even when it spells the current one.
      for (const revision of [
        { revision: lead.revision },
        [lead.revision],
        true,
        String(lead.revision),
      ])
        assert.deepEqual(
          await send(
            {
              action: "save_lead",
              id: lead.id,
              revision,
              data: { ...lead, name: "Bad revision" },
            },
            409,
          ),
          { error: "This record changed. Refresh it and try again." },
          JSON.stringify(revision),
        );
      // The AI route, once a key is configured. A body it cannot read is
      // refused before it counts against the workspace's daily AI requests.
      const requests = () =>
        sqlite
          .prepare("SELECT count(*) AS n FROM audit WHERE action = ?")
          .get("ai.requested").n;
      const counted = requests();
      t.mock.method(globalThis, "fetch", async () => {
        throw new Error("The test must not call the AI provider.");
      });
      env.OPENAI_API_KEY = "not-a-real-key";
      try {
        for (const body of ["{not json", "", "null", "[]"]) {
          const response = await post(ai, "/api/ai", body);
          assert.equal(response.status, 400, body);
          assert.deepEqual(await response.json(), invalid, body);
        }
      } finally {
        delete env.OPENAI_API_KEY;
      }
      assert.equal(requests(), counted);
      assert.equal(failures.mock.callCount(), 0);
      assert.deepEqual((await state()).records, before);
    },
  );
  await t.test(
    "AI is explicitly unavailable without a server key",
    async () => {
      const response = await ai.POST(
        new Request(origin + "/api/ai", {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: JSON.stringify({ action: "coach", id: "not-used" }),
        }),
      );
      assert.equal(response.status, 503);
      assert.match((await response.json()).error, /not connected/i);
    },
  );
  await t.test(
    "AI requests use current models and settings, and keep saved work when they fail",
    async () => {
      const calls = [];
      let reply;
      const realFetch = globalThis.fetch,
        realError = console.error,
        logged = [];
      console.error = (...line) => logged.push(line.join(" "));
      globalThis.fetch = async (url, options) => {
        calls.push({ url: String(url), body: options.body });
        return reply();
      };
      env.OPENAI_API_KEY = "test-key";
      const ask = async (body, status = 200) => {
        const response = await ai.POST(
          new Request(origin + "/api/ai", {
            method: "POST",
            headers: { origin, "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
        );
        const data = await response.json();
        assert.equal(response.status, status, JSON.stringify(data));
        return data.record ?? data;
      };
      const answer = (content) => () =>
        Response.json({
          choices: [{ message: { content: JSON.stringify(content) } }],
        });
      const saved = async (recordId) =>
        (await state()).records.find((r) => r.id === recordId);
      try {
        let practice = await send({
          action: "create_session",
          data: {
            title: "AI practice",
            leadId: adviserLead.id,
            mode: "practice",
            consent: true,
            consentName: "Adviser",
            aiConsent: true,
          },
        });
        await media.PUT(
          new Request(
            `${origin}/api/media/${practice.id}?channel=video&part=0`,
            {
              method: "PUT",
              headers: { origin, "content-type": "video/webm" },
              body: new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]),
            },
          ),
          { params: Promise.resolve({ id: practice.id }) },
        );
        practice = await send({
          action: "finish_session",
          id: practice.id,
          duration: 60,
          videoParts: 1,
          audioParts: 0,
        });
        practice = await send({
          action: "save_transcript",
          id: practice.id,
          revision: practice.revision,
          transcript: "Typed by hand.",
          source: "live",
          segments: [{ text: "Typed by hand.", start: 0, end: 2 }],
        });

        // Silence comes back as empty text and must not replace the transcript.
        reply = () => Response.json({ text: " " });
        const refused = await ask(
          { action: "transcribe", id: practice.id },
          422,
        );
        assert.match(refused.error, /no speech/i);
        assert.equal((await saved(practice.id)).transcript, "Typed by hand.");

        reply = () => Response.json({ text: sampleText });
        practice = await ask({ action: "transcribe", id: practice.id });
        const upload = calls.at(-1);
        assert.match(upload.url, /\/audio\/transcriptions$/);
        assert.equal(upload.body.get("model"), "gpt-transcribe");
        assert.equal(upload.body.get("response_format"), "json");
        assert.equal(upload.body.get("file").name, "recording.webm");
        assert.equal(practice.transcript, sampleText);
        assert.equal(practice.transcriptSource, "provider");
        assert.deepEqual(practice.segments, []);

        const labels = ["Opening", "Discovery", "Clarity", "Checking", "Next"];
        reply = answer({
          summary: "Clear.",
          strengths: ["A clear purpose."],
          improvements: ["Ask one more question."],
          dimensions: labels.map((label, i) => ({
            label,
            score: 60 + i * 5,
            reason: "Quoted words.",
          })),
        });
        practice = await ask({ action: "coach", id: practice.id });
        assert.equal(practice.report.method, "ai");
        assert.equal(practice.report.score, 70);
        assert.deepEqual(practice.report.annotations, []);
        const request = JSON.parse(calls.at(-1).body);
        assert.equal(request.model, "gpt-6-luna");
        assert(request.max_completion_tokens > 0);
        // gpt-6-luna refuses a request that carries either of these.
        assert(!("max_tokens" in request));
        assert(!("temperature" in request));

        env.OPENAI_MODEL = "another-model";
        await ask({ action: "coach", id: practice.id });
        assert.equal(JSON.parse(calls.at(-1).body).model, "another-model");

        // A refusal from the provider leaves the saved review alone.
        reply = () => Response.json({ error: {} }, { status: 400 });
        await ask({ action: "coach", id: practice.id }, 502);
        assert.equal((await saved(practice.id)).report.score, 70);
        // So does a reply that never comes, and it is not reported as a save.
        reply = () => {
          throw new DOMException("Timed out", "TimeoutError");
        };
        const late = await ask({ action: "coach", id: practice.id }, 502);
        assert.match(late.error, /AI service could not finish/);
        await ask({ action: "transcribe", id: practice.id }, 502);
        assert.equal((await saved(practice.id)).transcript, sampleText);
        // The log says why, without the key.
        assert(logged.some((line) => /failed: 400/.test(line)));
        assert(logged.some((line) => /failed: TimeoutError/.test(line)));
        assert(!logged.join().includes("test-key"));
      } finally {
        console.error = realError;
        globalThis.fetch = realFetch;
        delete env.OPENAI_API_KEY;
        delete env.OPENAI_MODEL;
      }
    },
  );
});
