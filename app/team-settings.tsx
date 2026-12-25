"use client";
import { useState } from "react";
import {
  Video,
  Plus,
  Check,
  Copy,
  BookOpen,
  Settings,
  Trash2,
  ArrowUpRight,
  ShieldCheck,
  LogOut,
  KeyRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { toast } from "sonner";
import { Field, Picker, Busy, Badge, Empty, Confirm, type Mutate } from "./ui";
import { accountRequest } from "./account-gate";
import { PASSWORD_MIN } from "@/lib/accounts";
import {
  initials,
  type State,
  type Session,
  type Lead,
  type Task,
  type Product,
} from "@/lib/types";
export function Team({
  state,
  openSession,
}: {
  state: State;
  openSession: (id: string) => void;
}) {
  const [member, setMember] = useState("all");
  const records = state.records.filter(
    (r) => member === "all" || r.memberId === member,
  );
  const leads = records.filter((r) => r.kind === "lead") as Lead[],
    tasks = records.filter((r) => r.kind === "task") as Task[],
    sessions = records.filter((r) => r.kind === "session") as Session[];
  const practices = sessions.filter(
      (s) => s.mode === "practice" && s.report?.score != null,
    ),
    real = practices.filter((s) => !s.example);
  const plotted = real.length ? real : practices.filter((s) => s.example);
  const chart = plotted
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((s) => ({
      name: new Date(s.createdAt).toLocaleDateString("en-SG", {
        day: "numeric",
        month: "short",
      }),
      checklist: s.report?.method === "checklist" ? s.report.score : null,
      ai: s.report?.method === "ai" ? s.report.score : null,
      example: s.example ? s.report?.score : null,
    }));
  const members =
    state.user.role === "manager"
      ? state.members
      : state.members.filter((m) => m.id === state.user.id);
  return (
    <div>
      <div className="page-heading">
        <div className="eyebrow">PROGRESS YOU CAN TALK ABOUT</div>
        <div className="heading-line">
          <div>
            <h1>
              {state.user.role === "manager"
                ? "Coach the next conversation."
                : "Build your own rhythm."}
            </h1>
            <p>Keep practice progress and sales activity in perspective.</p>
          </div>
          {state.user.role === "manager" && (
            <Picker
              label="Team member"
              value={member}
              onChange={setMember}
              options={[
                { value: "all", label: "Whole team" },
                ...members.map((m) => ({
                  value: m.id,
                  label: m.name + (m.example ? " (example)" : ""),
                })),
              ]}
            />
          )}
        </div>
      </div>
      <div className="stats-strip">
        <div className="stat">
          <span>Open opportunities</span>
          <strong>
            {leads.filter((l) => !["Won", "Lost"].includes(l.stage)).length}
          </strong>
          <small>Across the selected team</small>
        </div>
        <div className="stat">
          <span>Follow-ups due</span>
          <strong>
            {
              tasks.filter(
                (t) =>
                  t.status === "open" &&
                  t.due <= new Date().toISOString().slice(0, 10),
              ).length
            }
          </strong>
          <small>Promised next steps</small>
        </div>
        <div className="stat">
          <span>Practice sessions</span>
          <strong>
            {sessions.filter((s) => s.mode === "practice").length}
          </strong>
          <small>Each attempt counts once</small>
        </div>
        <div className="stat">
          <span>Customer meetings</span>
          <strong>{sessions.filter((s) => s.mode === "meeting").length}</strong>
          <small>Kept separate from practice</small>
        </div>
      </div>
      <div className="team-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>Practice over time</h2>
            <Badge>
              {!real.length ? "Example trend" : "Your saved reviews"}
            </Badge>
          </div>
          {chart.length ? (
            <>
              <div className="score-chart">
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart
                    data={chart}
                    margin={{ top: 10, right: 15, bottom: 5, left: -25 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 5"
                      vertical={false}
                      stroke="#e9e9e5"
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#92968b", fontSize: 12 }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#92968b", fontSize: 12 }}
                    />
                    <Tooltip />
                    <Line
                      type="linear"
                      name="Checklist"
                      dataKey="checklist"
                      stroke="#d65325"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                    <Line
                      type="linear"
                      name="AI estimate"
                      dataKey="ai"
                      stroke="#637c71"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                    <Line
                      type="linear"
                      name="Example"
                      dataKey="example"
                      stroke="#d65325"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="helper-text">
                Checklist and AI ratings are separate series.{" "}
                {real.length
                  ? "Use the underlying feedback, not just the number."
                  : "Fictional scores show how this view works. Add your own session to begin a real trend."}
              </p>
              <details className="chart-data">
                <summary>View scores as a table</summary>
                {plotted.map((s) => (
                  <p key={s.id}>
                    {s.title}: {s.report?.score}/100 ({s.report?.method})
                  </p>
                ))}
              </details>
            </>
          ) : (
            <Empty
              icon={<Video size={28} />}
              heading="Your first practice sets the baseline."
              text="Review a practice transcript to begin tracking your progress."
            />
          )}
        </section>
        <section className="panel coaching-focus">
          <span className="eyebrow">A USEFUL COACHING HABIT</span>
          <h2>
            One improvement
            <br />
            at a time.
          </h2>
          <p>
            Choose a moment from the recording. Describe what happened, suggest
            a clearer approach, and practise it again.
          </p>
          <div>
            <Check size={16} />
            <span>Use specific examples</span>
          </div>
          <div>
            <Check size={16} />
            <span>Make space for different speaking styles</span>
          </div>
          <div>
            <Check size={16} />
            <span>Keep customer outcomes separate</span>
          </div>
        </section>
      </div>
      {state.user.role === "manager" && (
        <section className="panel mt-6">
          <div className="section-heading">
            <h2>Your team, at a glance</h2>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Adviser</TableHead>
                <TableHead>Open leads</TableHead>
                <TableHead>Follow-ups due</TableHead>
                <TableHead>Practices</TableHead>
                <TableHead>Customer meetings</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => {
                const own = state.records.filter((r) => r.memberId === m.id);
                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="person">
                        <span className="avatar">{initials(m.name)}</span>
                        <div>
                          <strong>{m.name}</strong>
                          <small>
                            {m.example ? "Example adviser" : m.role}
                          </small>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {
                        own.filter(
                          (r) =>
                            r.kind === "lead" &&
                            !["Won", "Lost"].includes(r.stage),
                        ).length
                      }
                    </TableCell>
                    <TableCell>
                      {
                        own.filter(
                          (r) =>
                            r.kind === "task" &&
                            r.status === "open" &&
                            r.due <= new Date().toISOString().slice(0, 10),
                        ).length
                      }
                    </TableCell>
                    <TableCell>
                      {
                        own.filter(
                          (r) => r.kind === "session" && r.mode === "practice",
                        ).length
                      }
                    </TableCell>
                    <TableCell>
                      {
                        own.filter(
                          (r) => r.kind === "session" && r.mode === "meeting",
                        ).length
                      }
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>
      )}
      <div className="section-heading lower">
        <h2>Conversations to review</h2>
      </div>
      <div className="session-grid">
        {sessions.map((s) => (
          <button
            className="session-card"
            onClick={() => openSession(s.id)}
            key={s.id}
          >
            <div className="flex justify-between">
              <Video size={20} />
              <Badge>{s.example ? "Example" : s.mode}</Badge>
            </div>
            <h3>{s.title}</h3>
            <p>{state.members.find((m) => m.id === s.memberId)?.name}</p>
            <footer>
              <span>{s.reviews.length} coaching notes</span>
              <span>
                Open review <ArrowUpRight size={13} />
              </span>
            </footer>
          </button>
        ))}
      </div>
    </div>
  );
}
export function WorkspaceSettings({
  state,
  mutate,
}: {
  state: State;
  mutate: Mutate;
}) {
  const [name, setName] = useState(state.workspace.name),
    [busy, setBusy] = useState(false),
    [invite, setInvite] = useState(false),
    [email, setEmail] = useState(""),
    [role, setRole] = useState("adviser"),
    [inviteUrl, setInviteUrl] = useState(""),
    [passwordOpen, setPasswordOpen] = useState(false),
    [passwords, setPasswords] = useState({ current: "", next: "" }),
    [passwordError, setPasswordError] = useState(""),
    [resetLink, setResetLink] = useState({ name: "", url: "" }),
    [product, setProduct] = useState(false),
    [form, setForm] = useState({
      title: "",
      provider: "",
      facts: "",
      source: "",
      reviewed: false,
    });
  const manager = state.user.role === "manager",
    products = state.records.filter((r) => r.kind === "product") as Product[];
  async function run<T = unknown>(body: Record<string, unknown>) {
    setBusy(true);
    try {
      return await mutate<T>(body);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="page-heading">
        <div className="eyebrow">YOUR WORKSPACE</div>
        <h1>Simple tools, clear boundaries.</h1>
        <p>Manage your team, product references, and prototype settings.</p>
      </div>
      <div className="settings-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>Workspace details</h2>
            <Settings size={18} />
          </div>
          <Field label="Workspace name">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!manager}
            />
          </Field>
          <Busy
            busy={busy}
            disabled={!manager || !name.trim()}
            onClick={() => void run({ action: "settings", name })}
          >
            Save workspace
          </Busy>
          <div className="setting-note">
            <ShieldCheck size={17} />
            <p>
              {state.account ? "Signed in as " : "Signed in with ChatGPT as "}
              <strong>{state.user.email}</strong>.{" "}
              {manager
                ? "You manage this workspace."
                : "You see your own leads and sessions."}
            </p>
          </div>
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>Preparation & coaching</h2>
            <Badge tone={state.aiEnabled ? "green" : "orange"}>
              {state.aiEnabled ? "AI connected" : "Guided tools ready"}
            </Badge>
          </div>
          <p className="muted">
            Personal meeting outlines and transcript checklist ratings work
            without an AI connection.
          </p>
          <p className="muted mt-3">
            Automatic transcription, richer preparation, and AI coaching use a
            server-side OpenAI connection.
          </p>
          {!state.aiEnabled && (
            <details className="connection-help">
              <summary>How to enable the AI connection</summary>
              <p>
                {state.account
                  ? "Set OPENAI_API_KEY on the server. With Docker, put it in the .env file next to the Compose file and run docker compose up -d again."
                  : "Ask ChatGPT to enable OpenAI Developers and connect an API key to this site."}{" "}
                API usage is billed separately. No key is stored in your
                browser.
              </p>
            </details>
          )}
          <p className="helper-text">
            Ratings are coaching aids. They do not assess facial expressions,
            emotions, product suitability, or employment performance.
          </p>
        </section>
        {state.account && (
          <section className="panel">
            <div className="section-heading">
              <h2>Your account</h2>
              <KeyRound size={18} />
            </div>
            <div className="member-row">
              <span className="avatar">{initials(state.account.name)}</span>
              <div>
                <strong>{state.account.name}</strong>
                <small>{state.account.email}</small>
              </div>
              {state.account.owner && <Badge>owner</Badge>}
            </div>
            <div className="account-actions">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPasswords({ current: "", next: "" });
                  setPasswordError("");
                  setPasswordOpen(true);
                }}
              >
                Change password
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void accountRequest({ action: "sign_out" })
                    // A full reload, so nothing of the signed-out account's data
                    // stays in the page.
                    .then(() => location.reload())
                    .catch((e) => toast.error(e.message))
                }
              >
                <LogOut size={14} />
                Sign out
              </Button>
            </div>
            <p className="helper-text">
              {state.account.owner
                ? "You created this workspace. If you forget your password, whoever runs this server can make you a new sign-in link from its command line."
                : "If you forget your password, ask your workspace owner for a reset link."}
            </p>
          </section>
        )}
        <section className="panel">
          <div className="section-heading">
            <h2>Team members</h2>
            {manager && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setInvite(true);
                  setInviteUrl("");
                }}
              >
                <Plus size={14} />
                Invite
              </Button>
            )}
          </div>
          {state.members.map((m) => (
            <div className="member-row" key={m.id}>
              <span className="avatar">{initials(m.name)}</span>
              <div>
                <strong>{m.name}</strong>
                <small>{m.example ? "Fictional example" : m.email}</small>
              </div>
              <Badge>{m.role}</Badge>
              {state.account?.noAccess.includes(m.id) && (
                <Badge tone="orange">No access</Badge>
              )}
              {state.account?.owner && !m.example && m.id !== state.user.id && (
                <span className="member-actions">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void run<{ resetUrl: string }>({
                        action: "reset_link",
                        memberId: m.id,
                      })
                        .then((r) =>
                          setResetLink({ name: m.name, url: r.resetUrl }),
                        )
                        .catch(() => {})
                    }
                  >
                    {state.account.noAccess.includes(m.id)
                      ? "Give access again"
                      : "Reset password"}
                  </Button>
                  {!state.account.noAccess.includes(m.id) && (
                    <Confirm
                      title={`Remove ${m.name}'s access?`}
                      description={`${m.name} is signed out everywhere and can no longer sign in. Their leads, sessions and follow-ups stay in the workspace. You can give access back later with a new password link.`}
                      trigger={
                        <Button size="sm" variant="ghost" disabled={busy}>
                          Remove access
                        </Button>
                      }
                      onConfirm={() =>
                        void run({ action: "remove_access", memberId: m.id })
                          .then(() =>
                            toast.success(`${m.name} can no longer sign in.`),
                          )
                          .catch(() => {})
                      }
                    />
                  )}
                </span>
              )}
            </div>
          ))}
          <p className="helper-text">
            {state.account
              ? "Invites are tied to an email address and expire after seven days. Send the link to your teammate; they choose their own password when they open it."
              : "Invites are tied to an email address and expire after seven days. A teammate also needs access to this private ChatGPT Site."}
          </p>
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>Product reference notes</h2>
            {manager && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setProduct(true)}
              >
                <Plus size={14} />
                Add
              </Button>
            )}
          </div>
          <p className="muted">
            Add verified facts from your agency&apos;s current product
            materials. Select them when preparing a meeting.
          </p>
          {products.length ? (
            products.map((p) => (
              <div className="product-row" key={p.id}>
                <BookOpen size={18} />
                <div>
                  <strong>{p.title}</strong>
                  <small>
                    {p.provider} ·{" "}
                    {p.reviewed ? "Marked reviewed" : "Needs review"}
                  </small>
                  {p.source && (
                    <a href={p.source} target="_blank" rel="noreferrer">
                      Open source
                    </a>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="small-empty">
              No product references yet. Meeting outlines will focus on
              discovery questions.
            </div>
          )}
        </section>
        {manager && (
          <section className="panel sample-settings">
            <h2>Example workspace</h2>
            <p className="muted">
              Fictional leads and reports help you try the flow. Remove them
              when you are ready to use your own information.
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button
                variant="outline"
                onClick={() => void run({ action: "load_examples" })}
              >
                Load examples
              </Button>
              <Confirm
                title="Remove example data?"
                description="This removes fictional contacts and their linked preparation, recordings, and follow-ups. Your other records stay intact."
                trigger={
                  <Button variant="outline">
                    <Trash2 size={15} />
                    Remove examples
                  </Button>
                }
                onConfirm={() => void run({ action: "remove_examples" })}
              />
            </div>
          </section>
        )}
      </div>
      <Dialog open={invite} onOpenChange={setInvite}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite a teammate</DialogTitle>
            <DialogDescription>
              Copy the invitation link and share it directly with your teammate.
            </DialogDescription>
          </DialogHeader>
          {inviteUrl ? (
            <>
              <div className="invite-link">{inviteUrl}</div>
              <Button
                onClick={() =>
                  void navigator.clipboard
                    .writeText(inviteUrl)
                    .then(() => toast.success("Invitation link copied."))
                    .catch(() =>
                      toast.error("Please select and copy the link."),
                    )
                }
              >
                <Copy size={15} />
                Copy invitation
              </Button>
              <p className="helper-text">
                {state.account
                  ? "Whoever opens this link can create the account for the invited email, so send it to that person only. It works once."
                  : "This grants workspace membership after they sign in with the invited email. It does not change the Site's private access."}
              </p>
            </>
          ) : (
            <>
              <Field label="Work email">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                />
              </Field>
              <Field label="Role">
                <Picker
                  label="Invitation role"
                  value={role}
                  onChange={setRole}
                  options={[
                    {
                      value: "adviser",
                      label: "Adviser - own leads and sessions",
                    },
                    { value: "manager", label: "Manager - whole workspace" },
                  ]}
                />
              </Field>
              <Busy
                busy={busy}
                disabled={!email}
                onClick={() =>
                  void run<{ inviteUrl: string }>({
                    action: "invite",
                    email,
                    role,
                  }).then((r) => setInviteUrl(r.inviteUrl))
                }
              >
                Create invitation link
              </Busy>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change your password</DialogTitle>
            <DialogDescription>
              You stay signed in here and are signed out on your other devices.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setBusy(true);
              setPasswordError("");
              void accountRequest({ action: "change_password", ...passwords })
                .then(() => {
                  setPasswordOpen(false);
                  toast.success("Your password was changed.");
                })
                .catch((error) => setPasswordError(error.message))
                .finally(() => setBusy(false));
            }}
          >
            <Field label="Current password">
              <Input
                type="password"
                autoComplete="current-password"
                value={passwords.current}
                onChange={(e) =>
                  setPasswords((p) => ({ ...p, current: e.target.value }))
                }
                required
              />
            </Field>
            <Field
              label="New password"
              hint={`At least ${PASSWORD_MIN} characters.`}
            >
              <Input
                type="password"
                autoComplete="new-password"
                minLength={PASSWORD_MIN}
                value={passwords.next}
                onChange={(e) =>
                  setPasswords((p) => ({ ...p, next: e.target.value }))
                }
                required
              />
            </Field>
            {passwordError && (
              <p className="account-error" role="alert">
                {passwordError}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              Change password
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!resetLink.url}
        onOpenChange={(open) => !open && setResetLink({ name: "", url: "" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password link for {resetLink.name}</DialogTitle>
            <DialogDescription>
              Send this link to {resetLink.name}. It lets them choose a new
              password.
            </DialogDescription>
          </DialogHeader>
          <div className="invite-link">{resetLink.url}</div>
          <Button
            onClick={() =>
              void navigator.clipboard
                .writeText(resetLink.url)
                .then(() => toast.success("Password link copied."))
                .catch(() => toast.error("Please select and copy the link."))
            }
          >
            <Copy size={15} />
            Copy link
          </Button>
          <p className="helper-text">
            The link works once and expires in 24 hours. Whoever opens it can
            sign in as {resetLink.name}, so send it to them only. A password
            they already have keeps working until they use it.
          </p>
        </DialogContent>
      </Dialog>
      <Dialog open={product} onOpenChange={setProduct}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add product reference notes</DialogTitle>
            <DialogDescription>
              Use current authorised materials. No premium or policy
              recommendation is generated from these notes alone.
            </DialogDescription>
          </DialogHeader>
          <Field label="Product name">
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label="Insurer / provider">
            <Input
              value={form.provider}
              onChange={(e) => setForm({ ...form, provider: e.target.value })}
            />
          </Field>
          <Field label="Official source URL">
            <Input
              type="url"
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="https://..."
            />
          </Field>
          <Field label="Verified facts and limitations">
            <Textarea
              rows={5}
              value={form.facts}
              onChange={(e) => setForm({ ...form, facts: e.target.value })}
            />
          </Field>
          <label className="check-line">
            <Checkbox
              checked={form.reviewed}
              onCheckedChange={(v) => setForm({ ...form, reviewed: !!v })}
            />
            <span>
              I checked these notes against current approved materials.
            </span>
          </label>
          <Busy
            busy={busy}
            disabled={!form.title || !form.provider || form.facts.length < 20}
            onClick={() =>
              void run({ action: "save_product", data: form }).then(() => {
                setProduct(false);
                setForm({
                  title: "",
                  provider: "",
                  facts: "",
                  source: "",
                  reviewed: false,
                });
              })
            }
          >
            Save reference
          </Busy>
        </DialogContent>
      </Dialog>
    </div>
  );
}
