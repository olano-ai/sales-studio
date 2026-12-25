# UX and interface specification

Version 0.1 | Proposed | 14 September 2026

## 1. Design direction

Use a calm, practical sales workspace with a flat layout, clear sections, generous spacing, and one obvious primary action per screen. The interface should answer: **Who needs my attention, what should I do next, and how can I improve?**

Working brand: Olano Sales Studio. Use a warm orange accent, near-white surfaces, dark text, subtle borders, and restrained status colours. Avoid walls of metric cards, decorative gradients, agent animations, or technical terms in everyday flows. Suggested design tokens are starting points to validate for contrast:

| Token | Proposed value/use |
| --- | --- |
| App background | `#F8FAFC` |
| Surface | `#FFFFFF` |
| Main text | `#0F172A` |
| Secondary text | `#475569` |
| Brand/action | `#C2410C`; verify every foreground/background combination |
| Border | `#CBD5E1` |
| Positive / caution / error | Semantic variants with icon and text, never colour alone |
| Typography | Inter or a local system sans-serif; minimum 16px body/form inputs |
| Spacing | 4px scale, usually 16-24px between sections |
| Interaction | Minimum 44px primary touch targets; visible keyboard focus |

Use shadcn/ui and accessible primitives, React Hook Form, shared validation schemas, TanStack Table, and a chart library with text/table equivalents. Reuse components across adviser and manager views. The project accessibility target is WCAG 2.2 AA; [W3C source](09-sources-and-open-decisions.md#s10-accessibility).

## 2. Navigation and routes

Desktop: compact left navigation, workspace/team switcher, page title, search, and profile menu. Mobile: bottom navigation for Today, Leads, Record, Follow-ups, and More. Manager-specific sections live under Team; avoid giving advisers a sidebar full of unavailable items.

| Page / route | Primary purpose | Main action |
| --- | --- | --- |
| `/` | Short product explanation, supported workflow, sign-in/signup | Create a workspace / Join your team |
| `/sign-up`, `/sign-in`, `/reset-password` | Authentication with clear success/error states | Continue |
| `/invite/[token]` | Validate invitation before revealing team details | Accept invitation |
| `/onboarding` | Workspace or team setup, notice, MFA when required | Finish setup |
| `/app/today` | Prioritised tasks, upcoming meetings, recent coaching | Complete next action |
| `/app/leads` | My prospects; manager can switch authorised owner scope | Add lead |
| `/app/customers` | Existing customer relationships and open opportunities | Open customer |
| `/app/contacts/[id]` | Complete relationship dossier | Contextual next action |
| `/app/opportunities` | List/board of sales opportunities, including existing customers | Update stage |
| `/app/opportunities/[id]` | One sales attempt and its next steps | Record next action |
| `/app/presentations` | Drafts, review status, recent decks | Create presentation |
| `/app/presentations/[id]/edit` | Guided deck editor and source inspection | Request review |
| `/app/presentations/[id]/present` | Clean, approved customer presentation | Present |
| `/app/practice` | Practice goals, attempts, assigned exercises | Start practice |
| `/app/record` | Select practice/customer meeting and linked context | Check devices |
| `/app/sessions/[id]` | Processing status or recording/report workspace | Review feedback |
| `/app/follow-ups` | Due/overdue/scheduled actions and message drafts | Review next message |
| `/app/progress` | My development and sales outcomes | Open an example |
| `/app/team` | Manager attention queue and team outcomes | Review adviser |
| `/app/team/[membershipId]` | One member's workload and coaching history | Assign practice |
| `/app/products` | Approved products; authorised review workspace | Review source |
| `/app/settings` | Account, team, permissions, privacy, usage | Save changes |
| `/app/customers/[id]/agreements` (P7) | Payment schedule, agreements, renewals | Add servicing task |

Routes are illustrative product contracts. Internal route groups can change without changing these user-facing concepts. Every route and action must have a corresponding permission check.

## 3. Key screen specifications

### Today

Top: greeting, date, one primary action such as Add lead. Main area: **Needs attention**, ordered by overdue promised action, today's meetings, unscheduled follow-ups, and proposal reviews. Show customer, next action, due time, and quick completion/snooze. Secondary area: one recent coaching recommendation and compact activity summary. A new account gets a guided first lead and sample practice flow using clearly labelled fictional data.

Manager Today adds **Team needs attention**: advisers with overdue customer promises, stalled opportunities, and recordings awaiting human review. It must not require inspecting every member's dashboard.

### Leads and Customers

Desktop table columns: name, owner where authorised, most recent open opportunity/stage, last contact, next action/due date, and source. Budget is not in the default table. Search is tenant- and owner-filtered. Save useful filters: Needs first contact, Follow-up overdue, Meeting this week, and On hold.

On mobile use readable cards with a name, status label, next action, and one menu. Put extended profile fields in a detail page. Board mode is optional; list is the default on phones. CSV import is available on desktop with a mobile-friendly review summary. Do not allow a drag operation to change owner or stage without persisting and displaying errors.

### Contact workspace

Header: name, Prospect/Customer badge, owner, preferred channel, and next action. Tabs: Overview, Opportunities, Presentations, Meetings, Follow-ups, and Files; Agreements appears when relevant. Consolidate low-use tabs into More on small screens.

Overview has a short confirmed profile, missing-information prompt, and chronological timeline. Put budget and commercial details behind an intentional expanded section. Each event shows type, author, occurred date, recorded date if different, and a link. Show practice attempts as practice, not customer activity. A visible manager-access notice appears in the file/recording area.

Actions are contextual: New lead -> Plan first contact; scheduled meeting -> Prepare presentation; presentation ready -> Practise; meeting complete -> Set follow-up; signed agreement or confirmed order -> Confirm sale.

### Presentation builder

Four steps: **1. Customer details, 2. Topics and products, 3. Review slides, 4. Approve and use.** Show unknown facts before generation and explain whether the output is a discovery draft or a product discussion draft. Generation runs in the background with real status and retry.

Editor: slide list, readable slide preview, private speaker notes, and a Sources drawer. Editing uses structured fields and a limited rich-text editor; no arbitrary layout canvas in the MVP. Main actions: Save, Request review, Practise. Approved versions expose Present and Export PDF. The export confirmation lists exactly what will be included.

Customer mode hides the sidebar, internal notes, prompts, manager comments, and customer facts not selected for the slide. Show clean previous/next controls, keyboard shortcuts, large text, and a clear exit action. Never display internal analysis on the customer screen.

### Practice / record

Preflight shows the linked contact, opportunity, session type, deck revision, recording/access notice, camera/microphone test, and capability check. Real meetings add participant permission confirmation before enabling capture. Camera-disabled users can choose audio-only. Unsupported browsers receive Upload a recording and Use notes actions.

Desktop recording layout: slides use approximately two-thirds of the content area; self-view and microphone meter use the remainder. Controls stay fixed: recording indicator, elapsed media time, pause when supported, stop. Notes can expand in practice; customer presentation mode excludes them.

Phone portrait layout: slide at top, small self-view, persistent recording controls above the safe area. Landscape enlarges the slide. Do not force rotation or fullscreen. Warn clearly that locking the phone or switching apps can interrupt recording. After an interruption show what was saved and what is missing; never display a misleading uninterrupted timer.

After Stop: preview, duration, complete/partial status, Upload and analyse, Discard. During upload show verified progress, retry, and whether the tab must remain open. Show Saved only after the server confirms durable storage. A second device flow requires login, selection of the same meeting, and exclusive recorder ownership; it is not a public recording link.

### Report and annotation workspace

Desktop: player with slide markers; transcript beside it; observations below. Phone: player first, then tabs for Highlights, Transcript, and Progress. Clicking a timestamp seeks playback and highlights the relevant transcript span. Filter observations by explanation, questions, objection handling, next step, and speech/delivery.

Report opening summary: two strengths, three priorities, example replacement phrasing, and a short next exercise. Place the coaching score alongside rubric version and evidence coverage; show Needs more evidence instead of a fake score. Transcript editing creates a new version and marks the old report as stale. Separate AI observation, adviser correction, and manager feedback.

### Follow-ups

Default queue: Overdue, Today, Upcoming. Each item displays contact, last confirmed exchange, agreed action, due date, and stage. Detail page has evidence preview, confirmed extracted text, draft editor, and next-action control. A draft can be saved, copied, or marked sent by the adviser with time/channel; these are separate actions.

Upload flow: select evidence -> redact -> choose/contact-check -> confirm sender/order/text -> request feedback. Show Draft only and Not sent clearly. A do-not-contact record disables marketing draft actions and explains why without blocking unrelated servicing notes.

### Manager workspace

Use three sections: **Follow-up health**, **Sales pipeline**, **Coaching**. Filters: managed team, member, time period, session type, and lead source. Drill down to records, not just numbers. A manager can view a recording, add a timestamped comment, assign a specific practice exercise, and set a review date.

Do not mix synthetic/demo data with real team reporting. A practice score should never be styled as an official compliance grade or probability of closing.

## 4. Component and interaction inventory

| Shared component | Reuse |
| --- | --- |
| AppShell and ScopeSwitcher | All authenticated pages; manager scopes only when permitted |
| ContactSummary / OpportunityStage | Leads, customers, tasks, presentations, sessions |
| ActivityTimeline | Contact, opportunity, agreement history |
| NextActionCard / TaskEditor | Today, pipeline, follow-ups, team |
| ProfileFact / MissingFacts | Needs discovery and generation review |
| SourceCitation / VersionBadge | Catalogue, deck, transcript, AI report |
| Recorder / UploadRecovery | Practice and customer meetings |
| MediaPlayer / Transcript / TimestampLink | Self-review and manager review |
| CoachingObservation / ScoreBreakdown | Report and progress |
| PermissionNotice / ConsentStep | Onboarding, upload, live recording |
| EmptyState / ErrorState / JobProgress | Every asynchronous workflow |
| AccessibleTable / FilterBar | CRM, team, catalogue, agreements |

Forms save explicit revisions; do not lose text on validation errors or token refresh. Use optimistic updates only for reversible low-impact actions, with rollback. Ownership changes, closing a sale, deleting media, and approving proposals require server acknowledgement.

## 5. Accessibility and complete states

- Keyboard access for every non-recording action, labelled controls, focus restoration after dialogs, screen-reader announcements for job completion, and reduced-motion support.
- Transcript/captions for recordings; no essential coaching information conveyed only through audio, colour, or a chart. Speech/camera participation is optional.
- All screens specify loading, empty, validation error, permission denied, stale version, disconnected, processing failed, deleted, and success states where relevant.
- Announce denied microphone/camera permission with operating-system/browser help and fallbacks. Avoid repeated permission prompts.
- Show local time with timezone context; use readable dates, currency labels, and one-off/monthly/annual units for budgets and prices.
- Sensitive pages must not put customer names or budget and commercial details into page titles, analytics events, push notifications, or error URLs.
- Production service-worker caching is limited to static shell assets. Sensitive pages, reports, media, and API responses are not offline-cached.

## 6. Design deliverables and usability gate

P0 produces a clickable low-fidelity flow for signup -> lead -> deck -> practice -> report -> follow-up, plus the manager review flow. P1 defines tokens and reusable primitives. Later phases add detailed page designs as their data contracts settle. Use real layout prototypes for the recording spike, not static screenshots alone.

Pilot usability gate: at least four of five representative advisers complete lead creation, starting a practice, locating a feedback timestamp, and setting a follow-up without facilitation. A manager must find a member's overdue customer promise and leave a coaching comment within two minutes. Record failures as backlog items. Test at 360px, 390px, 768px, and 1440px widths, 200% zoom, keyboard-only navigation, and actual supported phones.
