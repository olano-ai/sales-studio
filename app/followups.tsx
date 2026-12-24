"use client";
import { useState } from "react";
import {
  Plus,
  MessagesSquare,
  Check,
  Copy,
  Upload,
  Send,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Picker, Field, Busy, Badge, Empty, type Mutate } from "./ui";
import type { State, Task, Lead } from "@/lib/types";
export default function Followups({
  state,
  mutate,
  initialLead,
}: {
  state: State;
  mutate: Mutate;
  initialLead: string;
}) {
  const tasks = state.records.filter((r) => r.kind === "task") as Task[],
    leads = state.records.filter((r) => r.kind === "lead") as Lead[];
  const [selected, setSelected] = useState(""),
    [filter, setFilter] = useState("open"),
    [create, setCreate] = useState(!!initialLead),
    [leadId, setLeadId] = useState(initialLead || leads[0]?.id || ""),
    [title, setTitle] = useState(""),
    [due, setDue] = useState(new Date().toISOString().slice(0, 10)),
    [channel, setChannel] = useState("WhatsApp"),
    [busy, setBusy] = useState(false);
  const task = tasks.find((t) => t.id === selected);
  async function add() {
    setBusy(true);
    try {
      const t = await mutate<Task>({
        action: "save_task",
        data: {
          leadId,
          title,
          due,
          channel,
          status: "open",
          context: "",
          draft: "",
        },
      });
      setSelected(t.id);
      setCreate(false);
      setTitle("");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="page-heading">
        <div className="eyebrow">KEEP YOUR PROMISES</div>
        <div className="heading-line">
          <div>
            <h1>Good follow-up feels thoughtful.</h1>
            <p>Remember the context. Make the next message useful.</p>
          </div>
          <Button onClick={() => setCreate(true)}>
            <Plus size={17} />
            Add a follow-up
          </Button>
        </div>
      </div>
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList variant="line">
          <TabsTrigger value="open">
            To follow up ({tasks.filter((t) => t.status === "open").length})
          </TabsTrigger>
          <TabsTrigger value="done">Completed</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="followup-layout">
        <section className="followup-list">
          {tasks
            .filter((t) => t.status === filter)
            .sort((a, b) => a.due.localeCompare(b.due))
            .map((t) => (
              <button
                key={t.id}
                className={`followup-card ${selected === t.id ? "selected" : ""}`}
                onClick={() => setSelected(t.id)}
              >
                <div className="flex justify-between">
                  <Badge
                    tone={
                      t.due < new Date().toISOString().slice(0, 10) &&
                      t.status !== "done"
                        ? "orange"
                        : "neutral"
                    }
                  >
                    {t.status === "done"
                      ? "Completed"
                      : t.due < new Date().toISOString().slice(0, 10)
                        ? "Overdue"
                        : t.due === new Date().toISOString().slice(0, 10)
                          ? "Today"
                          : new Date(t.due + "T12:00").toLocaleDateString(
                              "en-SG",
                              { day: "numeric", month: "short" },
                            )}
                  </Badge>
                  <span>{t.channel}</span>
                </div>
                <h3>{t.title}</h3>
                <p>
                  {leads.find((l) => l.id === t.leadId)?.name || "Contact"}
                  {t.example && " · Example"}
                </p>
                <footer>
                  {t.sentAt
                    ? "Message logged as sent"
                    : t.draft
                      ? "Draft ready to review"
                      : "Next step planned"}
                </footer>
              </button>
            ))}
          {!tasks.filter((t) => t.status === filter).length && (
            <Empty
              icon={<MessagesSquare size={30} />}
              heading={
                filter === "done" ? "A fresh start." : "You're all caught up."
              }
              text={
                filter === "done"
                  ? "Completed follow-ups will appear here."
                  : "Plan the next helpful conversation with a lead."
              }
            />
          )}
        </section>
        {task ? (
          <TaskDetail
            key={task.id}
            task={task}
            lead={leads.find((l) => l.id === task.leadId)!}
            mutate={mutate}
            aiEnabled={state.aiEnabled}
          />
        ) : (
          <section className="panel followup-empty">
            <MessagesSquare size={37} />
            <h2>Pick up the conversation.</h2>
            <p>
              Choose a follow-up to review the context, prepare a message, and
              record what happened.
            </p>
          </section>
        )}
      </div>
      <Dialog open={create} onOpenChange={setCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Plan the next step</DialogTitle>
            <DialogDescription>
              Give every open conversation a clear action and date.
            </DialogDescription>
          </DialogHeader>
          <Field label="Lead or customer">
            <Picker
              label="Follow-up customer"
              value={leadId}
              onChange={setLeadId}
              options={leads.map((l) => ({ value: l.id, label: l.name }))}
            />
          </Field>
          <Field label="What needs to happen?">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Clarify the monthly budget"
            />
          </Field>
          <div className="form-grid">
            <Field label="Due date">
              <Input
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </Field>
            <Field label="Channel">
              <Picker
                label="Follow-up channel"
                value={channel}
                onChange={setChannel}
                options={["WhatsApp", "Email", "Call", "Meeting"].map((v) => ({
                  value: v,
                  label: v,
                }))}
              />
            </Field>
          </div>
          <Busy
            busy={busy}
            disabled={!leadId || !title.trim() || !due}
            onClick={() => void add()}
          >
            Save follow-up
          </Busy>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function TaskDetail({
  task,
  lead,
  mutate,
  aiEnabled,
}: {
  task: Task;
  lead: Lead;
  mutate: Mutate;
  aiEnabled: boolean;
}) {
  const [context, setContext] = useState(task.context),
    [draft, setDraft] = useState(task.draft),
    [due, setDue] = useState(task.due),
    [busy, setBusy] = useState(false),
    [showImage, setShowImage] = useState("");
  async function save() {
    return mutate({
      action: "save_task",
      id: task.id,
      revision: task.revision,
      data: {
        leadId: task.leadId,
        title: task.title,
        due,
        status: task.status,
        channel: task.channel,
        context,
        draft,
      },
    });
  }
  async function generate(ai = false) {
    setBusy(true);
    try {
      await save();
      const t = await mutate<Task>(
        { action: ai ? "followup" : "draft_followup", id: task.id },
        ai,
      );
      setDraft(t.draft);
    } finally {
      setBusy(false);
    }
  }
  async function screenshot(file: File) {
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Choose a screenshot under 5MB.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/evidence/${task.id}`, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const data: { error?: string } = await r.json();
      if (!r.ok) throw new Error(data.error);
      await mutate({
        action: "save_task",
        id: task.id,
        data: {
          leadId: task.leadId,
          title: task.title,
          due,
          status: task.status,
          channel: task.channel,
          context,
          draft,
        },
      });
      toast.success(
        "Screenshot saved. Add the relevant words in the context box.",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel task-detail">
      <div className="section-heading">
        <div>
          <span className="eyebrow">{lead?.name || "CUSTOMER"}</span>
          <h2>{task.title}</h2>
        </div>
        <Badge>{task.channel}</Badge>
      </div>
      {lead && !lead.contactAllowed && (
        <p className="notice-text">
          Do not contact: message generation and sent logging are disabled.
        </p>
      )}
      <Field label="When should you follow up?">
        <Input
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
        />
      </Field>
      <Field
        label="What did the customer actually say?"
        hint="Paste a relevant message or email. Remove unrelated personal details. Screenshots are stored as evidence; enter their key text here."
      >
        <Textarea
          rows={5}
          value={context}
          onChange={(e) => setContext(e.target.value)}
          placeholder="They said the monthly cost felt high and asked about a simpler option..."
        />
      </Field>
      <div className="evidence-row">
        <label className="upload-evidence">
          <Upload size={15} />
          Attach screenshot
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              if (e.target.files?.[0]) void screenshot(e.target.files[0]);
            }}
          />
        </label>
        <small>Redact before uploading. PNG/JPG/WebP, up to 5MB.</small>
      </div>
      {task.evidence && task.evidence.length > 0 && (
        <div className="evidence-gallery">
          {task.evidence.map((e) => (
            <button
              key={e.id}
              onClick={() =>
                setShowImage(`/api/evidence/${task.id}?file=${e.id}`)
              }
            >
              {/* A private screenshot read with the signed-in session and never
                  cached, so the image optimiser can neither fetch nor store it. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="Saved outreach screenshot"
                src={`/api/evidence/${task.id}?file=${e.id}`}
              />
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2 mt-4">
        <Busy
          busy={busy}
          disabled={!lead?.contactAllowed}
          onClick={() => void generate()}
        >
          <MessagesSquare size={16} />
          Draft a follow-up
        </Busy>
        {aiEnabled && (
          <Busy
            busy={busy}
            disabled={!lead?.contactAllowed}
            variant="outline"
            onClick={() => void generate(true)}
          >
            <Sparkles size={16} />
            Improve with AI
          </Busy>
        )}
      </div>
      <Field label="Your message draft">
        <Textarea
          rows={7}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Your draft will appear here. Edit it before sending."
        />
      </Field>
      <p className="helper-text">
        Nothing is sent automatically. Copy the draft, send it in your messaging
        app, then log the result.
      </p>
      <div className="flex flex-wrap gap-2">
        <Busy
          busy={busy}
          onClick={() => {
            setBusy(true);
            void save().finally(() => setBusy(false));
          }}
        >
          Save changes
        </Busy>
        <Button
          variant="outline"
          disabled={!draft || !lead?.contactAllowed}
          onClick={() =>
            void navigator.clipboard
              .writeText(draft)
              .then(() =>
                toast.success(
                  "Copied. Review and send it in your messaging app.",
                ),
              )
              .catch(() =>
                toast.error(
                  "Copy was unavailable. Select and copy the text manually.",
                ),
              )
          }
        >
          <Copy size={15} />
          Copy draft
        </Button>
        <Button
          variant="outline"
          disabled={busy || !draft || !!task.sentAt || !lead?.contactAllowed}
          onClick={() => {
            setBusy(true);
            void save()
              .then(() => mutate({ action: "mark_sent", id: task.id }))
              .finally(() => setBusy(false));
          }}
        >
          <Send size={15} />
          {task.sentAt ? "Logged as sent" : "I sent this"}
        </Button>
      </div>
      <div className="task-complete">
        <span>
          {task.status === "done"
            ? "This follow-up is complete."
            : "Finished this next step?"}
        </span>
        <Button
          variant="ghost"
          onClick={() =>
            void mutate({
              action: "complete_task",
              id: task.id,
              revision: task.revision,
              done: task.status !== "done",
            })
          }
        >
          <Check size={16} />
          {task.status === "done" ? "Reopen" : "Mark complete"}
        </Button>
      </div>
      <Dialog open={!!showImage} onOpenChange={() => setShowImage("")}>
        <DialogContent className="image-dialog">
          <DialogHeader>
            <DialogTitle>Outreach evidence</DialogTitle>
            <DialogDescription>
              Uploaded by your team. Verify the context before using it.
            </DialogDescription>
          </DialogHeader>
          {showImage && (
            // The same private screenshot at full size; see the gallery above.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={showImage} alt="Outreach screenshot" />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
