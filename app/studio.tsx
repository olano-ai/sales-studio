"use client";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  House,
  LayoutList,
  Loader2,
  Mail,
  NotebookPen,
  Phone,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Toaster, toast } from "sonner";
import Preparation from "./preparation";
import Recording from "./recording";
import Followups from "./followups";
const Team = lazy(() =>
  import("./team-settings").then((m) => ({ default: m.Team })),
);
const WorkspaceSettings = lazy(() =>
  import("./team-settings").then((m) => ({ default: m.WorkspaceSettings })),
);
import { Badge, Busy, Empty, Field, Picker, money, type Mutate } from "./ui";
import { AccountGate } from "./account-gate";
import {
  initials,
  STAGES,
  type View,
  type State,
  type Lead,
  type Prep,
  type Task,
  type Session,
} from "@/lib/types";
const navigation = [
  { id: "today", label: "Overview", icon: House },
  { id: "leads", label: "Leads & customers", icon: Users },
  { id: "prepare", label: "Meeting preparation", icon: NotebookPen },
  { id: "practice", label: "Practice & meetings", icon: Video },
  { id: "followups", label: "Follow-ups", icon: Clock3 },
  { id: "team", label: "Team & progress", icon: LayoutList },
] as const;
const views = [...navigation.map((n) => n.id), "settings"];
type Destination = {
  lead?: string;
  prep?: string;
  session?: string;
};
// The page tools API (WebMCP) is not in TypeScript's DOM library; this is the
// part of it the workspace uses.
type PageTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<{
    content: { type: "text"; text: string }[];
  }>;
};
type ModelContext = {
  registerTool?: (tool: PageTool, options: { signal: AbortSignal }) => void;
  unregisterTool?: (name: string) => void;
};
export default function Studio() {
  const [state, setState] = useState<State | null>(null),
    [error, setError] = useState(""),
    [unauthorized, setUnauthorized] = useState(false),
    // True where Sales Studio signs people in itself (a standalone server),
    // as opposed to a host that does it.
    [passwordSignIn, setPasswordSignIn] = useState(false),
    [view, setView] = useState<View>("today"),
    [destination, setDestination] = useState<Destination>({}),
    [leadForm, setLeadForm] = useState<Lead | "new" | null>(null),
    [detail, setDetail] = useState(""),
    [invite, setInvite] = useState(""),
    [reset, setReset] = useState("");
  const recording = useRef(false);
  const refresh = useCallback(async () => {
    const response = await fetch("/api/studio", { cache: "no-store" });
    const data: State & { error?: string; signIn?: string } =
      await response.json();
    if (!response.ok) {
      setUnauthorized(response.status === 401);
      setPasswordSignIn(data.signIn === "password");
      throw new Error(data.error || "Your workspace could not load.");
    }
    setState(data);
    setUnauthorized(false);
    setError("");
    return data;
  }, []);
  useEffect(() => {
    // refresh() sets state only after its request resolves, never while this
    // effect runs; the rule cannot see that through the async callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh().catch((e) => setError(e.message));
    const read = () => {
      const p = new URLSearchParams(location.search);
      const v = p.get("view") || "today";
      if (views.includes(v as View) && !recording.current) setView(v as View);
      if (recording.current) {
        toast(
          "Save or discard the current recording before leaving this page.",
        );
        history.forward();
        return;
      }
      setDestination({
        lead: p.get("lead") || "",
        prep: p.get("prep") || "",
        session: p.get("session") || "",
      });
      setInvite(p.get("invite") || "");
      setReset(p.get("reset") || "");
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [refresh]);
  const mutate: Mutate = useCallback(
    async <T,>(body: Record<string, unknown>, ai = false) => {
      try {
        const response = await fetch(ai ? "/api/ai" : "/api/studio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result: { error?: string; record?: T } = await response.json();
        if (!response.ok)
          throw new Error(result.error || "That change could not be saved.");
        await refresh();
        return result.record ?? (result as T);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Please try again.");
        throw e;
      }
    },
    [refresh],
  );
  const go = useCallback((next: View, d: Destination = {}) => {
    if (recording.current) {
      toast("Save or discard the current recording before leaving this page.");
      return;
    }
    setView(next);
    setDestination(d);
    setDetail("");
    const url = new URL(location.href);
    url.searchParams.set("view", next);
    for (const key of ["lead", "prep", "session"] as const) {
      if (d[key]) url.searchParams.set(key, d[key]!);
      else url.searchParams.delete(key);
    }
    history.pushState({}, "", url);
  }, []);
  const onActive = useCallback((active: boolean) => {
    recording.current = active;
  }, []);
  const userId = state?.user.id;
  useEffect(() => {
    if (!userId) return;
    const context = (document as Document & { modelContext?: ModelContext })
      .modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    const registrations: PageTool[] = [
      {
        name: "navigate_sales_studio",
        description: "Open a visible Sales Studio section.",
        inputSchema: {
          type: "object",
          properties: { view: { type: "string", enum: views } },
          required: ["view"],
        },
        execute: async (args) => {
          const view = args.view;
          if (typeof view !== "string" || !views.includes(view))
            throw new Error("Unknown section");
          if (recording.current)
            throw new Error("Save the active recording first");
          go(view as View);
          return { content: [{ type: "text", text: `Opened ${view}.` }] };
        },
      },
      {
        name: "add_sales_lead",
        description:
          "Create a lead in the signed-in adviser's workspace and show its saved profile. Only provide facts supplied by the user.",
        inputSchema: {
          type: "object",
          properties: {
            name: { type: "string" },
            email: { type: "string" },
            phone: { type: "string" },
            goals: { type: "string" },
          },
          required: ["name"],
        },
        execute: async (args) => {
          if (recording.current)
            throw new Error("Save the active recording first");
          const lead = await mutate<Lead>({
            action: "save_lead",
            data: {
              name: args.name,
              email: args.email || "",
              phone: args.phone || "",
              goals: args.goals || "",
            },
          });
          go("leads");
          setDetail(lead.id);
          return {
            content: [
              { type: "text", text: `Saved lead ${lead.name}, id ${lead.id}.` },
            ],
          };
        },
      },
      {
        name: "open_lead_form",
        description: "Open the visible form to add a lead.",
        inputSchema: { type: "object", properties: {} },
        execute: async () => {
          setLeadForm("new");
          return {
            content: [{ type: "text", text: "The add-lead form is open." }],
          };
        },
      },
    ];
    for (const tool of registrations)
      context.registerTool(tool, { signal: controller.signal });
    return () => {
      controller.abort();
      if (context.unregisterTool)
        for (const tool of registrations) context.unregisterTool(tool.name);
    };
  }, [userId, go, mutate]);
  // Sign-in screens, where Sales Studio signs people in itself. A password
  // link is honoured whoever is signed in, since its holder may be on a
  // device that still has an old session.
  if (
    (!state && unauthorized && passwordSignIn) ||
    (reset && (passwordSignIn || state?.account))
  )
    return (
      <AccountGate
        invite={invite}
        reset={reset}
        onSignedIn={(used) => {
          if (used) {
            const u = new URL(location.href);
            u.searchParams.delete(used);
            history.replaceState(null, "", u);
            if (used === "invite") setInvite("");
            else setReset("");
          }
          void refresh().catch((e) => setError(e.message));
        }}
      />
    );
  if (!state)
    return (
      <div className="loading-screen">
        <span className="brand-word">
          olano<span>.</span>
        </span>
        <div className="eyebrow">SALES STUDIO</div>
        {error ? (
          <>
            <h1>
              {unauthorized
                ? "Your workspace is one sign-in away."
                : "Let's reconnect your workspace."}
            </h1>
            <p>{error}</p>
            {unauthorized ? (
              <Button asChild>
                <a
                  href={`/signin-with-chatgpt?return_to=${typeof location !== "undefined" ? encodeURIComponent(location.pathname + location.search) : "/"}`}
                  target="_top"
                >
                  Sign in with ChatGPT
                  <ArrowRight size={16} />
                </a>
              </Button>
            ) : (
              <Button
                onClick={() => void refresh().catch((e) => setError(e.message))}
              >
                Try again
              </Button>
            )}
          </>
        ) : (
          <>
            <Loader2 className="animate-spin" />
            <p>Opening your sales workspace…</p>
          </>
        )}
      </div>
    );
  const leads = state.records.filter((r) => r.kind === "lead") as Lead[],
    tasks = state.records.filter((r) => r.kind === "task") as Task[];
  const activeLead = leads.find((l) => l.id === detail);
  const contextKey = JSON.stringify(destination);
  return (
    <SidebarProvider
      style={{ "--sidebar-width": "238px" } as React.CSSProperties}
    >
      <Toaster position="bottom-right" richColors />
      <AppSidebar
        state={state}
        view={view}
        go={go}
        due={tasks.filter((t) => t.status === "open").length}
      />
      <SidebarInset>
        <header className="topbar">
          <div className="flex items-center gap-3">
            <SidebarTrigger className="mobile-menu" />
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>
              {view === "settings"
                ? "Settings"
                : navigation.find((n) => n.id === view)?.label}
            </strong>
          </div>
          <div className="topbar-end">
            <span className="private-tag">
              <ShieldCheck size={14} />
              Private workspace
            </span>
            <Badge tone="orange">Prototype</Badge>
          </div>
        </header>
        <main id="main-content" className="main-content">
          {invite && (
            <div className="invite-banner">
              <div>
                <strong>You have a workspace invitation.</strong>
                <p>Accept it using the email address your manager invited.</p>
              </div>
              <Button
                onClick={() =>
                  void mutate({ action: "join", token: invite }).then(() => {
                    setInvite("");
                    const u = new URL(location.href);
                    u.searchParams.delete("invite");
                    history.replaceState({}, "", u);
                    toast.success("You've joined the workspace.");
                  })
                }
              >
                Accept invitation
              </Button>
            </div>
          )}
          {state.records.some((r) => r.example) && (
            <div className="example-banner">
              <span>
                <span className="tiny-dot" />
                You&apos;re exploring with fictional example data.
              </span>
              <button onClick={() => go("settings")}>
                Manage examples
                <ArrowUpRight size={13} />
              </button>
            </div>
          )}
          {view === "today" && (
            <Today
              state={state}
              go={go}
              add={() => setLeadForm("new")}
              openLead={setDetail}
              mutate={mutate}
            />
          )}
          {view === "leads" && (
            <Leads
              state={state}
              add={() => setLeadForm("new")}
              openLead={setDetail}
            />
          )}
          {view === "prepare" && (
            <Preparation
              key={contextKey}
              state={state}
              mutate={mutate}
              initialLead={destination.lead || ""}
              initialPrep={destination.prep || ""}
              practice={(p) => go("practice", { lead: p.leadId, prep: p.id })}
            />
          )}
          {view === "practice" && (
            <Recording
              key={contextKey}
              state={state}
              mutate={mutate}
              initialLead={destination.lead || ""}
              initialPrep={destination.prep || ""}
              initialSession={destination.session || ""}
              onActive={onActive}
            />
          )}
          {view === "followups" && (
            <Followups
              key={contextKey}
              state={state}
              mutate={mutate}
              initialLead={destination.lead || ""}
            />
          )}
          {view === "team" && (
            <Suspense fallback={<p>Opening your progress…</p>}>
              <Team
                state={state}
                openSession={(session) => go("practice", { session })}
              />
            </Suspense>
          )}
          {view === "settings" && (
            <Suspense fallback={<p>Opening your settings…</p>}>
              <WorkspaceSettings state={state} mutate={mutate} />
            </Suspense>
          )}
          <footer className="workspace-footer">
            <span>olano sales studio</span>
            <span>Better conversations. Meaningful progress.</span>
          </footer>
        </main>
      </SidebarInset>
      {leadForm && (
        <LeadForm
          state={state}
          lead={leadForm === "new" ? null : leadForm}
          close={() => setLeadForm(null)}
          mutate={mutate}
          saved={(id) => {
            setLeadForm(null);
            setDetail(id);
          }}
        />
      )}
      <Sheet
        open={!!activeLead}
        onOpenChange={(open) => {
          if (!open) setDetail("");
        }}
      >
        <SheetContent className="lead-sheet">
          {activeLead && (
            <LeadDetail
              state={state}
              lead={activeLead}
              edit={() => setLeadForm(activeLead)}
              go={go}
            />
          )}
        </SheetContent>
      </Sheet>
    </SidebarProvider>
  );
}
function AppSidebar({
  state,
  view,
  go,
  due,
}: {
  state: State;
  view: View;
  go: (v: View) => void;
  due: number;
}) {
  const { setOpenMobile } = useSidebar();
  function visit(v: View) {
    go(v);
    setOpenMobile(false);
  }
  return (
    <Sidebar>
      <SidebarHeader className="brand-header">
        <a
          className="brand-word"
          href="?view=today"
          onClick={(e) => {
            e.preventDefault();
            visit("today");
          }}
        >
          olano<span>.</span>
        </a>
        <span className="brand-subtitle">SALES STUDIO</span>
      </SidebarHeader>
      <SidebarContent className="studio-sidebar-content">
        <div className="nav-label">YOUR WORKSPACE</div>
        <SidebarMenu>
          {navigation.map((n) => (
            <SidebarMenuItem key={n.id}>
              <SidebarMenuButton
                isActive={view === n.id}
                onClick={() => visit(n.id)}
                tooltip={n.label}
              >
                <n.icon size={18} />
                <span>
                  {n.id === "team" && state.user.role !== "manager"
                    ? "My progress"
                    : n.label}
                </span>
                {n.id === "followups" && due > 0 && (
                  <span className="nav-count">{due}</span>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
        <div className="sidebar-coach">
          <span className="coach-spark">
            <Sparkles size={18} />
          </span>
          <h3>
            A little practice.
            <br />A better conversation.
          </h3>
          <p>Build confidence, one session at a time.</p>
          <button onClick={() => visit("practice")}>
            Start a practice
            <ArrowRight size={14} />
          </button>
        </div>
      </SidebarContent>
      <SidebarFooter className="studio-sidebar-footer">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => visit("settings")}
              isActive={view === "settings"}
            >
              <Settings size={18} />
              <span>Workspace settings</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <button className="profile-button" onClick={() => visit("settings")}>
          <span className="avatar profile-avatar">
            {initials(state.user.name)}
          </span>
          <span>
            <strong>{state.user.name}</strong>
            <small>
              {state.user.role === "manager"
                ? "Team manager"
                : "Insurance adviser"}
            </small>
          </span>
          <ChevronRight size={14} />
        </button>
      </SidebarFooter>
    </Sidebar>
  );
}
function Today({
  state,
  go,
  add,
  openLead,
  mutate,
}: {
  state: State;
  go: (v: View, d?: Destination) => void;
  add: () => void;
  openLead: (id: string) => void;
  mutate: Mutate;
}) {
  const leads = state.records.filter((r) => r.kind === "lead") as Lead[],
    tasks = (
      state.records.filter(
        (r) => r.kind === "task" && r.status === "open",
      ) as Task[]
    ).sort((a, b) => a.due.localeCompare(b.due)),
    sessions = state.records.filter((r) => r.kind === "session") as Session[];
  const open = leads.filter((l) => !["Won", "Lost"].includes(l.stage));
  const real = sessions.filter(
      (s) => !s.example && s.mode === "practice" && s.report?.score != null,
    ),
    latest = (
      real.length ? real : sessions.filter((s) => s.example && s.report)
    ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const next = leads
    .filter(
      (l) =>
        l.nextMeeting && l.nextMeeting >= new Date().toISOString().slice(0, 10),
    )
    .sort((a, b) => a.nextMeeting.localeCompare(b.nextMeeting));
  return (
    <div>
      <div className="page-heading">
        <div className="eyebrow">MAKE YOUR NEXT CONVERSATION COUNT</div>
        <div className="heading-line">
          <div>
            <h1>
              Good to see you, {state.user.name.split(" ")[0]}
              <span className="orange-text">.</span>
            </h1>
            <p>A clearer plan. A stronger pitch. A thoughtful follow-up.</p>
          </div>
          <Button onClick={add}>
            <Plus size={17} />
            Add a lead
          </Button>
        </div>
      </div>
      <div className="stats-strip">
        <div className="stat">
          <span>
            Open leads
            <Users size={16} />
          </span>
          <strong>{open.length.toString().padStart(2, "0")}</strong>
          <small>People to build a connection with</small>
        </div>
        <div className="stat">
          <span>
            Follow-ups to make
            <Clock3 size={16} />
          </span>
          <strong>{tasks.length.toString().padStart(2, "0")}</strong>
          <small>
            {
              tasks.filter(
                (t) => t.due <= new Date().toISOString().slice(0, 10),
              ).length
            }{" "}
            due today or earlier
          </small>
        </div>
        <div className="stat">
          <span>
            Practice sessions
            <Video size={16} />
          </span>
          <strong>
            {sessions
              .filter((s) => s.mode === "practice")
              .length.toString()
              .padStart(2, "0")}
          </strong>
          <small>
            {sessions.filter((s) => s.example).length
              ? "Includes labelled examples"
              : "Your saved practice history"}
          </small>
        </div>
        <div className="stat">
          <span>
            {latest?.example
              ? "Example practice score"
              : "Latest practice score"}
            <Target size={16} />
          </span>
          <strong>
            {latest?.report?.score ?? "—"}
            <em>{latest ? "/100" : ""}</em>
          </strong>
          <small>
            {latest?.report?.method === "checklist"
              ? "Conversation checklist"
              : latest?.example
                ? "Fictional report to explore"
                : latest
                  ? "AI coaching estimate"
                  : "Your first session sets the baseline"}
          </small>
        </div>
      </div>
      <div className="section-heading">
        <h2>Good conversations start here</h2>
        <span>YOUR DAILY TOOLKIT</span>
      </div>
      <div className="toolkit-grid">
        <section className="prepare-card">
          <div className="feature-icon">
            <NotebookPen size={23} />
          </div>
          <div>
            <span className="eyebrow">BEFORE THE MEETING</span>
            <h2>Walk in with a plan.</h2>
            <p>
              Turn what you know about your lead into a personal meeting
              outline, with the right questions to ask.
            </p>
            <Button onClick={() => go("prepare")} variant="outline">
              Prepare a meeting
              <ArrowUpRight size={16} />
            </Button>
          </div>
          <div className="paper-preview" aria-hidden="true">
            <span className="paper-title">
              A conversation
              <br />
              about what matters.
            </span>
            <div />
            <div />
            <span className="paper-check">
              <Check size={12} />
              Personal priorities
            </span>
            <span className="paper-check">
              <Check size={12} />
              Questions to explore
            </span>
            <span className="paper-page">
              YOUR MEETING OUTLINE <span>01</span>
            </span>
          </div>
        </section>
        <section className="practice-card">
          <div className="feature-icon">
            <Video size={23} />
          </div>
          <span className="eyebrow">BUILD YOUR CONFIDENCE</span>
          <h2>Find your flow.</h2>
          <p>
            Record your pitch, reflect on the feedback, and keep getting better.
          </p>
          <Button onClick={() => go("practice")}>
            Start practising
            <ArrowUpRight size={16} />
          </Button>
          <div className="practice-lines" aria-hidden="true">
            {[
              16, 26, 18, 38, 48, 28, 60, 36, 50, 72, 42, 58, 32, 44, 24, 36,
              18, 26, 16,
            ].map((h, i) => (
              <span key={i} style={{ height: h }} />
            ))}
          </div>
        </section>
      </div>
      <div className="dashboard-lower">
        <section className="panel followup-panel">
          <div className="section-heading">
            <h2>Keep the conversation going</h2>
            <button className="text-link" onClick={() => go("followups")}>
              View all
              <ArrowRight size={14} />
            </button>
          </div>
          <p className="section-intro">Small next steps make a difference.</p>
          {tasks.length ? (
            tasks.slice(0, 4).map((t) => (
              <div className="dashboard-task" key={t.id}>
                <button
                  className="round-check"
                  aria-label={`Complete ${t.title}`}
                  onClick={() =>
                    void mutate({
                      action: "complete_task",
                      id: t.id,
                      revision: t.revision,
                      done: true,
                    })
                  }
                >
                  <Check size={13} />
                </button>
                <button
                  className="task-copy"
                  onClick={() => go("followups", { lead: t.leadId })}
                >
                  <strong>{t.title}</strong>
                  <small>
                    {leads.find((l) => l.id === t.leadId)?.name} · {t.channel}
                    {t.example ? " · Example" : ""}
                  </small>
                </button>
                <span
                  className={`due-date ${t.due < new Date().toISOString().slice(0, 10) ? "overdue" : ""}`}
                >
                  {t.due === new Date().toISOString().slice(0, 10)
                    ? "Today"
                    : new Date(t.due + "T12:00:00").toLocaleDateString(
                        "en-SG",
                        { day: "numeric", month: "short" },
                      )}
                </span>
              </div>
            ))
          ) : (
            <Empty
              icon={<Check size={24} />}
              heading="You're all caught up."
              text="Add a next step from Follow-ups after your next conversation."
            />
          )}
        </section>
        <section className="panel meetings-panel">
          <div className="section-heading">
            <h2>Coming up</h2>
            <CalendarDays size={18} />
          </div>
          {next.length ? (
            next.slice(0, 3).map((l) => (
              <button
                className="meeting-item"
                key={l.id}
                onClick={() => openLead(l.id)}
              >
                <span className="calendar-box">
                  <small>
                    {new Date(l.nextMeeting).toLocaleDateString("en-SG", {
                      month: "short",
                    })}
                  </small>
                  <strong>{new Date(l.nextMeeting).getDate()}</strong>
                </span>
                <div>
                  <strong>{l.name}</strong>
                  <small>
                    Customer conversation{l.example ? " · Example" : ""}
                  </small>
                  <span>
                    Prepare your meeting
                    <ArrowUpRight size={12} />
                  </span>
                </div>
              </button>
            ))
          ) : (
            <div className="small-empty">
              Set a next meeting date on a lead to see it here.
            </div>
          )}
          <div className="meeting-tip">
            <span className="tiny-dot" />
            <p>A clear next step is a good way to end every conversation.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
function Leads({
  state,
  add,
  openLead,
}: {
  state: State;
  add: () => void;
  openLead: (id: string) => void;
}) {
  const [tab, setTab] = useState("leads"),
    [search, setSearch] = useState(""),
    [owner, setOwner] = useState("all");
  const leads = state.records.filter((r) => r.kind === "lead") as Lead[];
  const filtered = leads.filter(
    (l) =>
      (tab === "all" ||
        (tab === "customers" ? l.stage === "Won" : l.stage !== "Won")) &&
      (owner === "all" || owner === l.memberId) &&
      `${l.name} ${l.email} ${l.phone}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div>
      <div className="page-heading">
        <div className="eyebrow">PEOPLE FIRST</div>
        <div className="heading-line">
          <div>
            <h1>Every lead is a conversation.</h1>
            <p>
              Know their priorities, keep your promises, and build a lasting
              relationship.
            </p>
          </div>
          <Button onClick={add}>
            <Plus size={17} />
            Add a lead
          </Button>
        </div>
      </div>
      <div className="lead-toolbar">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList variant="line">
            <TabsTrigger value="leads">
              Leads <span>{leads.filter((l) => l.stage !== "Won").length}</span>
            </TabsTrigger>
            <TabsTrigger value="customers">
              Customers{" "}
              <span>{leads.filter((l) => l.stage === "Won").length}</span>
            </TabsTrigger>
            <TabsTrigger value="all">All contacts</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="lead-filters">
          <div className="search-box">
            <Search size={16} />
            <Input
              aria-label="Search contacts"
              placeholder="Search contacts…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {state.user.role === "manager" && (
            <Picker
              label="Contact owner"
              value={owner}
              onChange={setOwner}
              options={[
                { value: "all", label: "All advisers" },
                ...state.members.map((m) => ({ value: m.id, label: m.name })),
              ]}
            />
          )}
        </div>
      </div>
      <div className="panel contacts-table">
        {filtered.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name & contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hide-small">Priorities</TableHead>
                <TableHead className="hide-medium">Adviser</TableHead>
                <TableHead>Next meeting</TableHead>
                <TableHead>
                  <span className="sr-only">Open profile</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <button
                      className="person contact-person"
                      onClick={() => openLead(l.id)}
                    >
                      <span
                        className={`avatar ${l.stage === "Won" ? "sage" : ""}`}
                      >
                        {initials(l.name)}
                      </span>
                      <span>
                        <strong>
                          {l.name}
                          {l.example && (
                            <small className="inline-example">Example</small>
                          )}
                        </strong>
                        <small>
                          {l.email || l.phone || "Contact details not added"}
                        </small>
                      </span>
                    </button>
                  </TableCell>
                  <TableCell>
                    <Badge
                      tone={
                        l.stage === "Won"
                          ? "green"
                          : l.stage === "New"
                            ? "neutral"
                            : "orange"
                      }
                    >
                      {l.stage === "Won" ? "Customer" : l.stage}
                    </Badge>
                    {!l.contactAllowed && (
                      <small className="do-not-contact">Do not contact</small>
                    )}
                  </TableCell>
                  <TableCell className="hide-small">
                    <span className="priority-cell">
                      {l.goals || "Ask what matters to them"}
                    </span>
                  </TableCell>
                  <TableCell className="hide-medium">
                    {
                      state.members
                        .find((m) => m.id === l.memberId)
                        ?.name.split(" ")[0]
                    }
                  </TableCell>
                  <TableCell>
                    {l.nextMeeting
                      ? new Date(l.nextMeeting).toLocaleDateString("en-SG", {
                          day: "numeric",
                          month: "short",
                        })
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openLead(l.id)}
                      aria-label={`Open ${l.name}`}
                    >
                      <ArrowUpRight size={16} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty
            icon={<Users size={30} />}
            heading={
              search
                ? "No matching contacts."
                : tab === "customers"
                  ? "The relationship continues here."
                  : "Start with one person."
            }
            text={
              search
                ? "Try a different name or adviser."
                : tab === "customers"
                  ? "When a sale is confirmed as won, the lead appears here with its full history."
                  : "Add a lead and turn their priorities into your next conversation."
            }
            action={
              <Button variant="outline" onClick={add}>
                <Plus size={16} />
                Add a lead
              </Button>
            }
          />
        )}
      </div>
      <p className="helper-text mt-4">
        A confirmed sale moves a lead into Customers. Their preparation,
        recordings, and follow-ups stay together.
      </p>
    </div>
  );
}
function LeadForm({
  state,
  lead,
  close,
  mutate,
  saved,
}: {
  state: State;
  lead: Lead | null;
  close: () => void;
  mutate: Mutate;
  saved: (id: string) => void;
}) {
  const [form, setForm] = useState({
      name: lead?.name || "",
      email: lead?.email || "",
      phone: lead?.phone || "",
      age: lead?.age?.toString() || "",
      income: lead?.income?.toString() || "",
      budget: lead?.budget?.toString() || "",
      goals: lead?.goals || "",
      existingCover: lead?.existingCover || "",
      dependants: lead?.dependants || "",
      notes: lead?.notes || "",
      stage: lead?.stage || "New",
      lastContact: lead?.lastContact || "",
      nextMeeting: lead?.nextMeeting || "",
      contactAllowed: lead?.contactAllowed ?? true,
    }),
    [owner, setOwner] = useState(lead?.memberId || state.user.id),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  function value(key: keyof typeof form, v: string | boolean) {
    setForm((f) => ({ ...f, [key]: v }));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const data = {
        ...form,
        age: form.age === "" ? null : Number(form.age),
        income: form.income === "" ? null : Number(form.income),
        budget: form.budget === "" ? null : Number(form.budget),
      };
      const r = await mutate<Lead>({
        action: "save_lead",
        id: lead?.id,
        revision: lead?.revision,
        memberId: owner,
        reason,
        data,
      });
      saved(r.id);
      toast.success(lead ? "Contact updated." : "Your lead is ready.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="lead-dialog">
        <DialogHeader>
          <DialogTitle>
            {lead
              ? "A clearer picture of your customer."
              : "Start a new relationship."}
          </DialogTitle>
          <DialogDescription>
            Use information the person has shared. You can fill in the rest
            after your conversation.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)}>
          <div className="form-grid">
            <Field label="Full name">
              <Input
                required
                value={form.name}
                onChange={(e) => value("name", e.target.value)}
                placeholder="e.g. Alex Lim"
              />
            </Field>
            <Field label="Stage">
              <Picker
                label="Lead stage"
                value={form.stage}
                onChange={(v) => value("stage", v)}
                options={STAGES.map((s) => ({
                  value: s,
                  label: s === "Won" ? "Won · customer" : s,
                }))}
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => value("email", e.target.value)}
                placeholder="alex@example.com"
              />
            </Field>
            <Field label="Phone / WhatsApp">
              <Input
                type="tel"
                value={form.phone}
                onChange={(e) => value("phone", e.target.value)}
                placeholder="+65 ..."
              />
            </Field>
            <Field label="Age">
              <Input
                type="number"
                min={18}
                max={110}
                value={form.age}
                onChange={(e) => value("age", e.target.value)}
                placeholder="Optional"
              />
            </Field>
            <Field label="Dependants">
              <Input
                value={form.dependants}
                onChange={(e) => value("dependants", e.target.value)}
                placeholder="Only what they shared"
              />
            </Field>
            <Field label="Monthly income (SGD)">
              <Input
                type="number"
                min={0}
                value={form.income}
                onChange={(e) => value("income", e.target.value)}
                placeholder="Optional"
              />
            </Field>
            <Field label="Comfortable monthly budget (SGD)">
              <Input
                type="number"
                min={0}
                value={form.budget}
                onChange={(e) => value("budget", e.target.value)}
                placeholder="Optional"
              />
            </Field>
          </div>
          <Field label="What matters to them?">
            <Textarea
              rows={2}
              value={form.goals}
              onChange={(e) => value("goals", e.target.value)}
              placeholder="Protecting their family, reviewing current cover…"
            />
          </Field>
          <Field label="Existing cover / policies">
            <Textarea
              rows={2}
              value={form.existingCover}
              onChange={(e) => value("existingCover", e.target.value)}
              placeholder="Summarise confirmed information; avoid policy numbers."
            />
          </Field>
          <div className="form-grid">
            <Field label="Next meeting">
              <Input
                type="date"
                value={form.nextMeeting.slice(0, 10)}
                onChange={(e) => value("nextMeeting", e.target.value)}
              />
            </Field>
            <Field label="Last contact">
              <Input
                type="date"
                value={form.lastContact.slice(0, 10)}
                onChange={(e) => value("lastContact", e.target.value)}
              />
            </Field>
          </div>
          {!lead && state.user.role === "manager" && (
            <Field label="Assigned adviser">
              <Picker
                label="Assigned adviser"
                value={owner}
                onChange={setOwner}
                options={state.members.map((m) => ({
                  value: m.id,
                  label: m.name + (m.example ? " (example)" : ""),
                }))}
              />
            </Field>
          )}
          <Field label="Private team notes">
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => value("notes", e.target.value)}
            />
          </Field>
          {form.stage === "Won" && lead?.stage !== "Won" && (
            <Field label="How was the sale confirmed?">
              <Input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Policy issued and acceptance confirmed"
              />
            </Field>
          )}
          <label className="check-line">
            <Checkbox
              checked={form.contactAllowed}
              onCheckedChange={(v) => value("contactAllowed", !!v)}
            />
            <span>
              This person may be contacted. Uncheck to record a do-not-contact
              request.
            </span>
          </label>
          <div className="dialog-actions">
            <Button variant="outline" type="button" onClick={close}>
              Cancel
            </Button>
            <Busy busy={busy} type="submit">
              {lead ? "Save changes" : "Add lead"}
              <ArrowRight size={15} />
            </Busy>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function LeadDetail({
  state,
  lead,
  edit,
  go,
}: {
  state: State;
  lead: Lead;
  edit: () => void;
  go: (v: View, d?: Destination) => void;
}) {
  const related = state.records.filter(
    (r) => r.kind !== "lead" && r.kind !== "product" && r.leadId === lead.id,
  ) as (Prep | Session | Task)[];
  related.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <SheetHeader>
        <span className="avatar large-avatar">{initials(lead.name)}</span>
        <SheetTitle>{lead.name}</SheetTitle>
        <SheetDescription>
          {lead.example ? "Fictional example contact · " : ""}
          {state.members.find((m) => m.id === lead.memberId)?.name}&apos;s
          contact
        </SheetDescription>
      </SheetHeader>
      <div className="lead-detail-body">
        <div className="flex items-center justify-between">
          <Badge tone={lead.stage === "Won" ? "green" : "orange"}>
            {lead.stage === "Won" ? "Customer" : lead.stage}
          </Badge>
          <Button variant="outline" size="sm" onClick={edit}>
            Edit profile
          </Button>
        </div>
        <div className="contact-details">
          {lead.email && (
            <span>
              <Mail size={15} />
              {lead.email}
            </span>
          )}
          {lead.phone && (
            <span>
              <Phone size={15} />
              {lead.phone}
            </span>
          )}
          {!lead.contactAllowed && <Badge>Do not contact</Badge>}
        </div>
        <div className="profile-facts">
          <div>
            <small>Age</small>
            <strong>{lead.age ?? "Not shared"}</strong>
          </div>
          <div>
            <small>Monthly income</small>
            <strong>{money(lead.income)}</strong>
          </div>
          <div>
            <small>Monthly budget</small>
            <strong>{money(lead.budget)}</strong>
          </div>
          <div>
            <small>Next meeting</small>
            <strong>
              {lead.nextMeeting
                ? new Date(lead.nextMeeting).toLocaleDateString()
                : "Not scheduled"}
            </strong>
          </div>
        </div>
        <h3>What matters to them</h3>
        <p className="profile-prose">
          {lead.goals || "Their priorities are still to be explored."}
        </p>
        <h3>Existing cover</h3>
        <p className="profile-prose">
          {lead.existingCover || "Confirm in your next conversation."}
        </p>
        {lead.dependants && (
          <>
            <h3>Dependants</h3>
            <p className="profile-prose">{lead.dependants}</p>
          </>
        )}
        {lead.notes && (
          <>
            <h3>Team notes</h3>
            <p className="profile-prose">{lead.notes}</p>
          </>
        )}
        <div className="profile-actions">
          <Button onClick={() => go("prepare", { lead: lead.id })}>
            <NotebookPen size={16} />
            Prepare a meeting
          </Button>
          <Button
            variant="outline"
            onClick={() => go("practice", { lead: lead.id })}
          >
            <Video size={16} />
            Record a session
          </Button>
          <Button
            variant="outline"
            onClick={() => go("followups", { lead: lead.id })}
          >
            <Clock3 size={16} />
            Plan a follow-up
          </Button>
        </div>
        <div className="section-heading lower">
          <h3>Conversation history</h3>
          <span>{related.length} items</span>
        </div>
        {related.length ? (
          related.map((r) => (
            <button
              className="timeline-item"
              key={r.id}
              onClick={() =>
                go(
                  r.kind === "prep"
                    ? "prepare"
                    : r.kind === "session"
                      ? "practice"
                      : "followups",
                  {
                    lead: lead.id,
                    ...(r.kind === "session"
                      ? { session: r.id }
                      : r.kind === "prep"
                        ? { prep: r.id }
                        : {}),
                  },
                )
              }
            >
              <span className="timeline-dot" />
              <div>
                <strong>{r.title}</strong>
                <small>
                  {r.kind === "prep"
                    ? "Meeting outline"
                    : r.kind === "session"
                      ? "Recorded session"
                      : "Follow-up"}{" "}
                  · {new Date(r.createdAt).toLocaleDateString()}
                </small>
              </div>
              <ChevronRight size={15} />
            </button>
          ))
        ) : (
          <p className="small-empty">
            Your meeting outlines, sessions, and next steps will appear here.
          </p>
        )}
      </div>
    </>
  );
}
