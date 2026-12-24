"use client";
import { useState } from "react";
import {
  NotebookPen,
  Plus,
  ChevronLeft,
  ChevronRight,
  Check,
  Printer,
  Video,
  BookOpen,
  Sparkles,
  ArrowUpRight,
  Pencil,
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
import { Picker, Field, Busy, Badge, Empty, type Mutate } from "./ui";
import type { State, Lead, Prep, Product, Slide } from "@/lib/types";
export default function Preparation({
  state,
  mutate,
  initialLead,
  initialPrep,
  practice,
}: {
  state: State;
  mutate: Mutate;
  initialLead: string;
  initialPrep: string;
  practice: (prep: Prep) => void;
}) {
  const leads = state.records.filter((r) => r.kind === "lead") as Lead[],
    preps = state.records.filter((r) => r.kind === "prep") as Prep[],
    products = state.records.filter(
      (r) => r.kind === "product" && r.reviewed,
    ) as Product[];
  const [leadId, setLeadId] = useState(initialLead || leads[0]?.id || ""),
    [goal, setGoal] = useState(
      "Understand their needs and agree on a useful next step.",
    ),
    [selected, setSelected] = useState(initialPrep),
    [busy, setBusy] = useState(false),
    [slide, setSlide] = useState(0),
    [present, setPresent] = useState(false),
    [editing, setEditing] = useState(false),
    [draft, setDraft] = useState<Slide[]>([]),
    [productIds, setProductIds] = useState<string[]>([]);
  const prep = preps.find((p) => p.id === selected),
    lead = leads.find((l) => l.id === (prep?.leadId || leadId));
  async function generate(ai = false) {
    setBusy(true);
    try {
      const p = await mutate(
        { action: "prepare", leadId, goal, productIds },
        ai,
      );
      setSelected(p.id);
      setSlide(0);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!prep) return;
    setBusy(true);
    try {
      await mutate({
        action: "save_prep",
        id: prep.id,
        revision: prep.revision,
        data: { title: prep.title, slides: draft },
      });
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }
  const activeSlide = prep?.slides[Math.min(slide, prep.slides.length - 1)];
  return (
    <div className="preparation-view">
      <div className="page-heading">
        <div className="eyebrow">GO IN PREPARED</div>
        <h1>A meeting with a clear direction.</h1>
        <p>Build a personal outline, review it, then make it your own.</p>
      </div>
      <div className="prep-layout">
        <aside className="panel prep-controls">
          <h2>Prepare a conversation</h2>
          <Field label="Who are you meeting?">
            <Picker
              label="Choose a lead"
              value={leadId}
              onChange={setLeadId}
              options={leads.map((l) => ({ value: l.id, label: l.name }))}
            />
          </Field>
          <Field label="What would a good meeting achieve?">
            <Textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={3}
            />
          </Field>
          {products.length > 0 && (
            <div className="field">
              <span>Reference notes</span>
              {products.map((p) => (
                <label className="check-line" key={p.id}>
                  <Checkbox
                    checked={productIds.includes(p.id)}
                    onCheckedChange={(v) =>
                      setProductIds(
                        v
                          ? [...productIds, p.id]
                          : productIds.filter((id) => id !== p.id),
                      )
                    }
                  />
                  <span>{p.title}</span>
                </label>
              ))}
            </div>
          )}
          <Busy
            busy={busy}
            disabled={!leadId}
            onClick={() => void generate()}
            className="w-full"
          >
            <NotebookPen size={17} />
            Create meeting outline
          </Busy>
          {state.aiEnabled && (
            <Busy
              busy={busy}
              disabled={!leadId}
              variant="outline"
              onClick={() => void generate(true)}
              className="w-full mt-2"
            >
              <Sparkles size={16} />
              Prepare with AI
            </Busy>
          )}
          <p className="helper-text">
            Guided outlines use the facts you enter. Review everything before
            presenting. Product advice needs a full needs assessment.
          </p>
          <div className="saved-preps">
            <span className="eyebrow">SAVED PREPARATION</span>
            {preps.length ? (
              preps.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelected(p.id);
                    setSlide(0);
                    setEditing(false);
                  }}
                  className={selected === p.id ? "selected" : ""}
                >
                  <NotebookPen size={16} />
                  <span>
                    {p.title}
                    <small>
                      {p.reviewed ? "Reviewed" : "Draft"} · {p.slides.length}{" "}
                      slides
                    </small>
                  </span>
                  <ChevronRight size={14} />
                </button>
              ))
            ) : (
              <p>Your saved outlines will appear here.</p>
            )}
          </div>
        </aside>
        <section className="prep-workspace">
          {prep && activeSlide ? (
            <>
              <div className="prep-toolbar">
                <div>
                  <Badge tone={prep.reviewed ? "green" : "orange"}>
                    {prep.reviewed ? "Reviewed" : "Draft"}
                  </Badge>
                  <Badge>
                    {prep.method === "ai" ? "AI-assisted" : "Guided outline"}
                  </Badge>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraft(structuredClone(prep.slides));
                      setEditing(true);
                    }}
                  >
                    <Pencil size={15} />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => practice(prep)}
                  >
                    <Video size={15} />
                    Practise
                  </Button>
                </div>
              </div>
              {editing ? (
                <div className="panel slide-editor">
                  <h2>Edit your slides</h2>
                  <p className="muted">
                    Edits return this presentation to Draft.
                  </p>
                  {draft.map((s, i) => (
                    <div className="edit-slide" key={i}>
                      <span className="eyebrow">SLIDE {i + 1}</span>
                      <Field label="Title">
                        <Input
                          value={s.title}
                          onChange={(e) =>
                            setDraft(
                              draft.map((x, n) =>
                                n === i ? { ...x, title: e.target.value } : x,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label="Talking points (one per line)">
                        <Textarea
                          rows={4}
                          value={s.bullets.join("\n")}
                          onChange={(e) =>
                            setDraft(
                              draft.map((x, n) =>
                                n === i
                                  ? {
                                      ...x,
                                      bullets: e.target.value.split("\n"),
                                    }
                                  : x,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label="Private speaking notes">
                        <Textarea
                          rows={2}
                          value={s.notes}
                          onChange={(e) =>
                            setDraft(
                              draft.map((x, n) =>
                                n === i ? { ...x, notes: e.target.value } : x,
                              ),
                            )
                          }
                        />
                      </Field>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <Busy busy={busy} onClick={() => void save()}>
                      Save changes
                    </Busy>
                    <Button variant="outline" onClick={() => setEditing(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <SlideCard
                    slide={activeSlide}
                    index={slide}
                    total={prep.slides.length}
                    customer={lead?.name || ""}
                  />
                  <div className="slide-controls">
                    <Button
                      variant="ghost"
                      disabled={slide === 0}
                      onClick={() => setSlide(slide - 1)}
                      aria-label="Previous slide"
                    >
                      <ChevronLeft size={18} />
                    </Button>
                    <span>
                      {slide + 1} / {prep.slides.length}
                    </span>
                    <Button
                      variant="ghost"
                      disabled={slide === prep.slides.length - 1}
                      onClick={() => setSlide(slide + 1)}
                      aria-label="Next slide"
                    >
                      <ChevronRight size={18} />
                    </Button>
                  </div>
                  <div className="speaker-notes">
                    <BookOpen size={17} />
                    <div>
                      <strong>Private speaking notes</strong>
                      <p>{activeSlide.notes}</p>
                    </div>
                  </div>
                  {prep.missing.length > 0 && (
                    <div className="panel missing-facts">
                      <h3>Questions to confirm</h3>
                      <p>Keep these open until your customer confirms them.</p>
                      <div className="flex flex-wrap gap-2 mt-3">
                        {prep.missing.map((m) => (
                          <Badge key={m}>{m}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="review-bar">
                    <label className="check-line">
                      <Checkbox
                        checked={prep.reviewed}
                        onCheckedChange={(v) =>
                          void mutate({
                            action: "review_prep",
                            id: prep.id,
                            revision: prep.revision,
                            reviewed: !!v,
                          })
                        }
                      />
                      <span>I have reviewed this outline for my customer.</span>
                    </label>
                    <div className="flex gap-2">
                      <Button
                        disabled={!prep.reviewed}
                        variant="outline"
                        onClick={() => window.print()}
                      >
                        <Printer size={16} />
                        Print / PDF
                      </Button>
                      <Button
                        disabled={!prep.reviewed}
                        onClick={() => {
                          setSlide(0);
                          setPresent(true);
                        }}
                      >
                        Present
                        <ArrowUpRight size={16} />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="prep-empty">
              <NotebookPen size={38} />
              <h2>Make it about the person.</h2>
              <p>
                Choose a lead and your goal. Get a ready-to-edit outline with
                questions, talking points, and speaking notes.
              </p>
              <div className="outline-preview">
                {[
                  "Understand what matters",
                  "Review their current cover",
                  "Ask the right questions",
                  "Agree on the next step",
                ].map((s, i) => (
                  <div key={s}>
                    <span>0{i + 1}</span>
                    {s}
                    <Check size={14} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
      {prep && (
        <>
          <Dialog open={present} onOpenChange={setPresent}>
            <DialogContent className="presentation-dialog">
              <DialogHeader>
                <DialogTitle className="sr-only">{prep.title}</DialogTitle>
                <DialogDescription className="sr-only">
                  Customer presentation
                </DialogDescription>
              </DialogHeader>
              {activeSlide && (
                <SlideCard
                  slide={activeSlide}
                  index={slide}
                  total={prep.slides.length}
                  customer={lead?.name || ""}
                />
              )}
              <div className="slide-controls">
                <Button
                  variant="ghost"
                  disabled={!slide}
                  onClick={() => setSlide(slide - 1)}
                >
                  <ChevronLeft />
                  Previous
                </Button>
                <span>
                  {slide + 1} / {prep.slides.length}
                </span>
                <Button
                  variant="ghost"
                  disabled={slide >= prep.slides.length - 1}
                  onClick={() => setSlide(slide + 1)}
                >
                  Next
                  <ChevronRight />
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          <div className="print-deck">
            {prep.slides.map((s, i) => (
              <SlideCard
                key={i}
                slide={s}
                index={i}
                total={prep.slides.length}
                customer={lead?.name || ""}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
export function SlideCard({
  slide,
  index,
  total,
  customer,
}: {
  slide: Slide;
  index: number;
  total: number;
  customer: string;
}) {
  return (
    <article className="slide-card">
      <div className="slide-header">
        <span className="brand-word">
          olano<span>.</span>
        </span>
        <span>PREPARED FOR {customer.toUpperCase()}</span>
      </div>
      <div className="slide-body">
        <span className="eyebrow">
          {index === 0
            ? "YOUR PROTECTION, YOUR PRIORITIES"
            : `CONVERSATION ${String(index + 1).padStart(2, "0")}`}
        </span>
        <h2>{slide.title}</h2>
        {slide.subtitle && <p>{slide.subtitle}</p>}
        <ul>
          {slide.bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      </div>
      <footer>
        <span>Discussion outline · Confirm facts with your adviser</span>
        <span>
          {String(index + 1).padStart(2, "0")} /{" "}
          {String(total).padStart(2, "0")}
        </span>
      </footer>
    </article>
  );
}
