import type { Coaching, Lead, Prep, Product, Session, Task } from "./types";
export function prepareMeeting(
  lead: Lead,
  goal: string,
  products: Product[],
): Omit<Prep, "id" | "memberId" | "revision" | "createdAt" | "updatedAt"> {
  const first = lead.name.split(" ")[0],
    missing = [];
  if (!lead.goals.trim()) missing.push("What they want to protect");
  if (!lead.existingCover.trim())
    missing.push("Existing insurance and employer benefits");
  if (!lead.budget) missing.push("A comfortable monthly budget");
  if (!lead.dependants.trim()) missing.push("Who depends on their income");
  const questions = [
    `What would you most like this cover to help protect, ${first}?`,
    lead.existingCover
      ? "Where do you feel your current cover falls short?"
      : "What cover do you already have, including through work?",
    lead.budget
      ? `Would SGD ${lead.budget.toLocaleString()} a month remain comfortable if your circumstances change?`
      : "What monthly amount would feel comfortable over the long term?",
    "Who would be affected financially if you could not work?",
    "What would you like us to clarify before deciding on a next step?",
  ];
  const profile = [
    lead.age ? `Age ${lead.age}` : "Age to confirm",
    lead.income
      ? `Reported income: SGD ${lead.income.toLocaleString()}/month`
      : "Income to confirm",
    lead.goals || "Priorities to discuss",
  ];
  const approved = products.filter((p) => p.reviewed);
  return {
    kind: "prep",
    leadId: lead.id,
    title: `A conversation with ${first}`,
    goal,
    summary: `Start with ${lead.goals || "their goals and current protection"}. Confirm existing cover and affordability before discussing products. ${goal}`,
    questions,
    missing,
    method: "guided",
    reviewed: false,
    productIds: approved.map((p) => p.id),
    slides: [
      {
        title: `Let's talk about what matters to you, ${first}.`,
        subtitle: "A conversation about your protection goals",
        bullets: [
          goal || "Understand your priorities and agree on a useful next step.",
          "Your goals first. Product options after we understand your needs.",
        ],
        notes:
          "Keep the opening short. Ask if there is anything they want to add to today's agenda.",
      },
      {
        title: "What we know so far",
        bullets: profile,
        notes:
          "These details were provided by the adviser. Confirm them with the customer; do not treat income as an affordable budget.",
      },
      {
        title: "Start with the right questions",
        bullets: questions.slice(0, 3),
        notes:
          "Ask one question at a time, leave room to answer, and summarise what you heard.",
      },
      {
        title: "Understand the gaps",
        bullets: [
          lead.existingCover
            ? `Current cover: ${lead.existingCover}`
            : "Review existing personal and employer cover.",
          lead.dependants
            ? `People to consider: ${lead.dependants}`
            : "Confirm who depends on their income.",
          "Check benefits, exclusions, waiting periods, and long-term affordability.",
        ],
        notes:
          "Do not assume more insurance is always needed. Avoid discussing an exact coverage amount until a proper needs assessment is completed.",
      },
      ...(approved.length
        ? [
            {
              title: "Product information to review",
              bullets: approved
                .slice(0, 3)
                .map(
                  (p) => `${p.provider}: ${p.title} - ${p.facts.slice(0, 190)}`,
                ),
              notes: approved
                .map(
                  (p) =>
                    `${p.title}: ${p.source || "Adviser-provided notes; verify against the current official document."}`,
                )
                .join("\n"),
            },
          ]
        : [
            {
              title: "Compare options when the facts are clear",
              bullets: [
                "Bring current, approved product information.",
                "Explain benefits and limitations side by side.",
                "Obtain an official quote before discussing an exact premium.",
              ],
              notes:
                "No product materials have been selected. This is a discovery outline, not a policy recommendation or quotation.",
            },
          ]),
      {
        title: "Leave with one clear next step",
        bullets: [
          "What feels clear, and what needs another look?",
          "Agree what information is still needed.",
          "Choose who will do what and when you will speak again.",
        ],
        notes:
          "Offer a specific follow-up date without pressure. Record the customer's actual agreement, not an assumed decision.",
      },
    ],
  };
}
export function assessTranscript(
  text: string,
  duration: number,
  segments: Session["segments"] = [],
): Coaching {
  const words = text.trim().match(/\b[\w'-]+\b/g) || [],
    count = words.length;
  const sentences = text.match(/[^.!?\n]+[.!?]?/g) || [];
  const fillerMatches = [
    ...text.matchAll(/\b(um|uh|erm|you know|basically|actually)\b/gi),
  ];
  const questions = (text.match(/\?/g) || []).length;
  const dimensions = [
    {
      label: "Opening & purpose",
      regex:
        /\b(today|thank you|thanks|discuss|understand|talk about|agenda)\b/i,
      reason: "State why you are meeting and check the customer's priorities.",
    },
    {
      label: "Discovery questions",
      regex: /\b(what|how|which|tell me|could you|would you)\b[^.!\n]*\?/i,
      reason: "Ask an open question and leave space for the answer.",
    },
    {
      label: "Clear explanations",
      regex:
        /\b(for example|means|in other words|covers|excludes|exclusions|limitations|waiting period)\b/i,
      reason: "Use an example and explain the limitations in simple words.",
    },
    {
      label: "Check understanding",
      regex:
        /\b(does that|make sense|questions|how does|what do you think|is that right|have i understood)\b/i,
      reason: "Check understanding rather than assuming agreement.",
    },
    {
      label: "A clear next step",
      regex:
        /\b(next step|follow.?up|next (week|monday|tuesday|wednesday|thursday|friday)|shall we|schedule|send you|speak again)\b/i,
      reason: "Agree an action, an owner, and a time to reconnect.",
    },
  ];
  const scored = dimensions.map((d) => ({
    label: d.label,
    score: d.regex.test(text) ? 80 : 30,
    reason: d.regex.test(text)
      ? "A relevant phrase was found. Review the example in context."
      : d.reason,
  }));
  const enough = count >= 50;
  const strengths = scored
    .filter((d) => d.score === 80)
    .map((d) =>
      d.label === "A clear next step"
        ? "You introduced a next step."
        : `You included ${d.label.toLowerCase()}.`,
    );
  const improvements = scored
    .filter((d) => d.score === 30)
    .map((d) => d.reason);
  if (fillerMatches.length > 3)
    improvements.push("Replace repeated fillers with a short pause.");
  const annotations: Coaching["annotations"] = [];
  for (const d of dimensions) {
    const seg = segments.find((s) => d.regex.test(s.text));
    if (seg)
      annotations.push({
        start: seg.start,
        end: seg.end,
        label: d.label,
        quote: seg.text.slice(0, 300),
        suggestion: d.reason,
        type: "strength",
      });
  }
  if (segments.length) {
    const filler = segments.find((s) => /\b(um|uh|erm)\b/i.test(s.text));
    if (filler)
      annotations.push({
        start: filler.start,
        end: filler.end,
        label: "Pause instead of a filler",
        quote: filler.text.slice(0, 300),
        suggestion: "Take one quiet breath before the next point.",
        type: "improve",
      });
  }
  return {
    method: "checklist",
    score: enough
      ? Math.round(scored.reduce((a, d) => a + d.score, 0) / scored.length)
      : null,
    dimensions: scored,
    summary: enough
      ? "Your transcript was checked for five useful conversation habits. Use the examples to choose one thing to practise next."
      : "Add at least 50 spoken words for a useful checklist rating.",
    strengths: strengths.slice(0, 3),
    improvements: improvements.length
      ? improvements.slice(0, 3)
      : [
          "Practise the same opening again with fewer words, then compare how clear it sounds.",
        ],
    annotations: annotations.slice(0, 8),
    wordCount: count,
    wpm: duration > 0 ? Math.round(count / (duration / 60)) : null,
    fillerCount: fillerMatches.length,
    questionCount: questions,
    limitations: [
      "Checklist rating based on phrases in the transcript, not AI or a measure of sales ability.",
      "Product accuracy, emotions, facial expressions, and customer purchase intent are not assessed.",
      ...(segments.length
        ? [
            "Timestamps reflect captured transcript segments; check them against playback.",
          ]
        : [
            "This transcript has no verified timestamps. No timed annotations were invented.",
          ]),
    ],
  };
}
export function draftFollowup(lead: Lead, task: Task) {
  if (!lead.contactAllowed)
    throw new Error("This lead is marked do not contact.");
  const first = lead.name.split(" ")[0];
  return `Hi ${first}, thanks for your time. ${task.context.trim() ? `You mentioned: ${task.context.trim().slice(0, 500)}. ` : ""}${task.title.endsWith("?") ? task.title : `I wanted to follow up on ${task.title.charAt(0).toLowerCase() + task.title.slice(1).replace(/[.!]$/, "")}.`} What would be most helpful to clarify before we speak again?`;
}
