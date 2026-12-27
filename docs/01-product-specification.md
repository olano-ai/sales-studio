# Product specification

Version 0.1 | Proposed | 14 September 2026

## 1. Product purpose and assumptions

Give sales advisers one workspace to prepare a customer conversation, improve how they present, keep their promises to the customer, and progress appropriate opportunities. Give managers enough visibility to coach their teams and identify stalled work. The product is for any sales team with a team lead: property, lending, software, services, retail, or a sales department in any industry.

Initial assumptions: Singapore pilot; English interface and primary coaching language; SGD; Asia/Singapore display timezone; adult prospects; sales teams with 5-50 advisers; one organisation may contain multiple teams. These are configuration defaults, not restrictions embedded throughout the code. Product category, currency, timezone, and jurisdiction are stored explicitly. Confirm the pilot team's first suppliers and product categories during P0.

**MVP means P0-P6 in the [delivery plan](07-delivery-plan.md).** Agreements and renewals are P7. The specification describes both, with release labels throughout.

## 2. Users and access

The two everyday roles are **Adviser** and **Manager**. A workspace **Owner** handles organisation administration and can also act as a manager. There is no customer login in the MVP.

| Capability | Adviser | Assigned team manager | Workspace owner |
| --- | --- | --- | --- |
| Own leads, customers, opportunities, tasks | Read and update | Read and update within managed teams | Read and update across organisation |
| Another adviser's contact book | No | Managed teams only | Organisation-wide |
| Presentations, submitted recordings, reports, outreach evidence | Own contact book and own practice sessions | All within managed teams | Organisation-wide |
| Add coaching comments and assign practice | Own notes; receive assignments | Managed teams | Organisation-wide |
| Reassign a contact dossier | Request | Within managed teams | Across teams in the organisation |
| Invite advisers | No | To managed teams | Any organisation team |
| Grant manager/owner privileges | No | No | Yes, with recent MFA verification |
| Upload product material | Suggest for review | Upload and review if separately granted product-review permission | Manage review permissions |
| Publish product catalogue changes | No | Only with product-review permission; independent reviewer | Same independent-review rule |
| Export contacts or recordings in bulk | Disabled by default | Explicit export permission required | Explicit export permission and step-up verification |
| Configure retention, providers, organisation deletion | No | No | Yes, with verified elevated session |

Owners and managers have declared access to submitted workplace recordings and reports. Show this clearly at onboarding and before each recording upload. A platform support operator has no routine access to customer content. Support access is a separate, time-limited, audited process.

Authorisation is enforced on the server and in database/storage policies, including searches, charts, downloads, jobs, and exports. Hiding a button is not access control.

## 3. Core model and lifecycle

Use **Contacts** as the underlying person record. Leads and Customers are user-facing views of that record:

- A new potential customer starts as a prospect and appears under Leads.
- Opportunities record individual sales attempts or needs. A contact can have multiple opportunities over time.
- When the first opportunity is confirmed won, convert the contact to Customer in the same transaction. Keep the same ID and history.
- The default definition of Won is a signed agreement or confirmed order, supported by adviser-entered evidence. An order or application that is submitted or awaiting the supplier's approval is not Won. Payment confirmation is tracked separately.
- A customer can still have open opportunities for additional products. Show these in the opportunity pipeline while keeping the person under Customers.
- Losing one opportunity does not delete the contact. An agreement ending or being cancelled does not erase the customer relationship or historical sales.

Default opportunity stages:

| Stage | Meaning and required evidence |
| --- | --- |
| New | Assigned owner and contact source recorded |
| Contacting | At least one logged outreach attempt; draft generation alone does not qualify |
| Discovery | Customer engaged; needs discussion planned or underway |
| Presentation planned | A meeting is scheduled; deck may still be in review |
| Presented | Adviser confirms the presentation occurred and records date/outcome |
| Following up | Outstanding questions or decision; next action and due date required |
| Order submitted | Order or application submitted; submission date/reference and customer decision recorded |
| Won | Signed agreement or confirmed order recorded; human confirmation required |
| Lost | Reason required; optional future review date |
| On hold | Reason and review date required |

Backward stage changes and reopening require a reason and create an event. Reports use the event history and their documented metric definition. AI can propose an update; only an authorised user commits it. Practice sessions never advance an opportunity stage.

## 4. Feature catalogue

### F01. Signup, login, and team onboarding (P1)

Manager journey: verify email, create workspace, complete manager MFA, name team, confirm recording/access notice, invite advisers. Workspace creator becomes Owner. A member can sign up with an invitation or request to join a workspace; an unapproved request grants no team data access. Do not allow discovering organisations or joining teams merely by matching an email domain.

Support email/password, email verification, password reset, expired/revoked invitations, logout, session revocation, and account recovery. Passwordless or social sign-in is an enhancement once account-linking rules are verified. Invitations bind a verified email, organisation, team, allowed role, expiry, and one-time token.

**Accept:** An invited adviser sees only their own records; a manager sees their assigned team; a pending request sees only its status; altered invite data cannot grant manager access. Removing membership blocks new reads and queued notifications without waiting for token expiry.

### F02. Leads, customers, and profile management (P2)

Create/edit/search/filter contacts; assign owner; archive; review duplicates; CSV import with column mapping, preview, validation, and undo of an unmodified import batch. Advisers import only into their own book. Managers can assign within scope. Prevent duplicates within a visible book; route hidden-owner conflicts to a manager without disclosing the other adviser's customer details.

Minimum lead: display name, at least one contact channel or a documented reason it is unavailable, source, owner, status, and collection/contact-permission context. Additional facts: company and role where relevant, budget amount/range, one-off versus recurring basis, currency, what matters to them, what they use today, who else is involved in the decision, timing, preferences, notes, and adviser-confirmed needs. Unknown is different from zero. Names are used for addressing the person only.

Keep a timeline of notes, contact attempts, meetings, presentations, uploaded evidence, tasks, stage changes, objections, and outcomes. Profile facts record source, author, and confirmation date. Avoid collecting national identifiers, health details, or bank/card details in the MVP.

**Accept:** Conversion retains all links; a profile change does not silently change a previously reviewed presentation; duplicate review cannot leak an inaccessible contact; CSV errors identify the exact row.

### F03. Opportunity pipeline and next actions (P2)

List and board views; stage filters; owner and date filters for managers; next action, deadline, last meaningful contact, recorded objections, estimated value where sourced, and lost/on-hold reason. One next action is designated primary; additional tasks are allowed. A task is an internal obligation, not proof of customer engagement.

Dashboard alerts: overdue follow-up, no next action, stale opportunity, upcoming meeting, and proposals awaiting review. Configurable stale threshold defaults to seven days without a recorded meaningful interaction for open engaged opportunities; display the rule and allow team adjustment.

**Accept:** Repeated task completion is idempotent; stage history is preserved; stale status excludes closed and intentionally paused opportunities; all active stages require a next action or an explicit recorded exception.

### F04. Approved product catalogue (P3)

Managers with product-review permission maintain supplier, jurisdiction, sales scope, product category, approved source documents, version, effective dates, eligibility rules, features, limitations, terms, price/quote source, required disclosures, and comparison restrictions. Upload PDF/structured data; scan, extract, review, then publish. A document uploader cannot approve their own version. Pilot must have two designated catalogue reviewers, even if one is also an owner.

Only products the team/adviser is authorised to sell appear as candidates. No automatic web scraping or assumption that every supplier exposes a catalogue/pricing API. A new brochure does not automatically supersede a reviewed version. Withdrawal prevents new generation, flags affected decks, and preserves historical references.

**Accept:** Every generated product claim resolves to an approved version and page/section; expired, unapproved, out-of-market, or unauthorised products are excluded; missing price data is shown as requiring an official quote.

### F05. Personalised presentation builder (P3)

Start from a lead/customer or opportunity. Select preparation goal and approved products, review missing facts, generate a structured draft, edit sections/slides, inspect sources, save versions, and request review. Default deck is 6-10 slides plus private speaking notes and a separate preparation brief.

Two outputs:

1. **Discovery draft:** Name, company, and budget can personalise an introduction and questions. Show uncertainties and topics to explore. Do not recommend a specific product or an invented price from this sparse profile.
2. **Product discussion draft:** A fuller, confirmed needs discovery and available approved sources support options, rationale, trade-offs, budget assumptions, limitations, and questions to resolve. An authorised adviser must review; designated manager approval can be required by team policy. A manager reviewing their own deck needs another designated reviewer when independent review is enabled.

Presentation states: draft, awaiting review, changes requested, approved, superseded, withdrawn. The exact profile snapshot, catalogue versions, template, and output are immutable once approved. Editing creates a new draft. PDF export and customer presentation mode require an approved revision and current product-validity check. Internal practice can use drafts with a visible draft label. No public share links in the MVP.

**Accept:** One-click source inspection works; missing facts block only the product-specific output that needs them; adviser changes trigger re-review; customer exports omit private notes, budget fields not intentionally included, and coaching information.

### F06. Practice studio (P4)

Choose a presentation or generic practice goal, check microphone/camera, view slides while recording, pause/resume where supported, stop, preview, name the attempt, and submit for analysis. Record slide changes against the same media timeline. Show an always-visible recording indicator, timer, and microphone meter. Video is optional; audio-only and uploading an existing recording are supported.

Reports contain playback, corrected transcript, slide markers, evidence-linked observations, strengths, three priority improvements, suggested phrasing, and next practice exercise. Store every submitted attempt and report version. A practice attempt can be linked to a contact/opportunity but does not appear as a completed customer meeting.

**Accept:** A user can complete the journey on supported real iPhone/Android devices; interrupted capture is explicitly labelled; retrying an upload does not produce duplicate sessions or billing; a report marker seeks to the correct recording moment.

### F07. Customer meetings and closure meetings (P5)

Create a meeting linked to contact and optionally opportunity; classify discovery, first presentation, follow-up, or closure. Select deck revision, record participants and recording permissions, capture audio/video on a phone or laptop, or upload authorised existing media. Explicit permission is a product requirement for all recorded participants and AI processing, with a clear alternative to continue using manual notes.

Support repeated meetings, parent meeting links, shared timeline, confirmed customer questions, outstanding objections, agreed next step, owner, and due date. Multiple speaker labels are provisional until an adviser confirms them. Rate only confirmed adviser speech; a customer's speech or gestures must not be scored as adviser performance.

MVP captures the local device camera/microphone or uploaded media. It does not silently record telephone calls, Zoom, WhatsApp calls, or other apps. One phone can show slides and use its microphone/camera; a second authenticated device can select the same meeting for recording. Presenter mode has no manager notes or coaching overlays.

**Accept:** No capture starts without the recorded permission step; consent withdrawal during a meeting stops new capture/processing as applicable; a notes-only meeting can still generate a follow-up task; every follow-up meeting appears under the correct contact.

### F08. Outreach evidence and closing support (P5)

Upload selected WhatsApp screenshots, pasted email text, or sanitised .eml; redact unrelated details before processing; identify contact/opportunity/channel/date; extract text; let the adviser confirm message order, senders, and content. No automatic claim that a screenshot proves a message was delivered or read.

Suggest a concise next message, response to an explicitly stated objection, clarifying question, or respectful follow-up schedule. Each suggestion cites the evidence it used and can say there is insufficient context. Track draft, reviewed, copied, sent-as-reported, response received, and outcome as distinct states. Copying a draft does not mark it sent. Advisers review and send externally in the MVP, then log the result. Do-not-contact preferences suppress sales prompts and marketing tasks.

**Accept:** OCR mistakes are editable; a user can save evidence without using AI; malicious instructions inside screenshots/emails cannot trigger actions; AI cannot send messages, change a deal to Won, or infer unstated willingness to buy.

### F09. Coaching progress and manager workspace (P4 basic; P6 complete)

Adviser view: recent attempts, goals, report history, improvement themes, and separate practice/live trend lines. Manager view: team activity, follow-up hygiene, pipeline, opportunity outcomes, submitted reports, coach comments, and assigned exercises. Drill through each metric to allowed source records. Avoid public leaderboards by default.

Compare like-for-like scenarios, report versions, and observation windows. Show sample sizes and incomplete/missing evidence. AI scores are developmental signals; human reviewers can challenge, correct, or suppress an unreliable observation. Manager comments are attributed and timestamped.

**Accept:** Metrics reconcile to source events; permissions also apply to aggregates and exports; no missing video component counts as zero; changed rubrics visibly break the trend series; coaching scores cannot drive automatic compensation, hiring, promotion, or termination.

### F10. Reminders and activity notifications (P2 basic; P5-P6 complete)

In-app tasks and notifications first. Internal email digests contain generic summaries and authenticated links, not customer budget or commercial details. Configurable reminder times, quiet hours, timezone, snooze with reason, and manager escalation rules. Customer messages remain manual during the MVP.

**Accept:** Scheduler recovery sends an overdue internal reminder once; rescheduling invalidates the old reminder; removing a team member suppresses notifications to that member; generated drafts are never counted as completed outreach.

### F11. Agreements and renewals (minimal agreement link P2/P5; full P7)

At Won, create or attach a minimal agreement record with supplier/product label, signing/confirmation evidence, owner/contact, and confirmation status. Link the approved product version when the P3 catalogue exists; the P2 record may have an explicitly unlinked product reference. P7 adds agreement reference masking, start/renewal dates, payment amount/currency/frequency, instalments, grace/review dates if sourced, and servicing tasks.

Represent due, partially paid, paid, overdue, waived, cancelled, and disputed instalments, with paid amount, source, and confirmation date. User-entered confirmations are labelled as such. No payment collection, bank/card storage, guaranteed supplier reconciliation, or automatic declaration that an agreement has ended. Agreement lifecycle and payment status are separate.

**Accept (P7):** Multiple agreements per customer work; corrections preserve audit history; schedule changes do not rewrite paid instalments; duplicate callbacks/imports cannot double-count a payment; advisers see only the agreements in their own contact book.

## 5. Example complete journey

All examples are fictional. Maya is an adviser on Daniel's team. She adds Jordan, who runs operations at a small company and wants a simpler setup, with a budget of about SGD 6,000 a year, contact permission, and several unanswered needs questions. Sales Studio creates a discovery draft. After Maya confirms Jordan's current supplier, budget, priorities, and the co-owner who shares the decision, she builds and reviews a product discussion deck from her team's approved sources.

Maya practises twice. Her second attempt explains the limitations more clearly; the report links to those moments. She records a permitted customer meeting using her phone. The report captures Jordan's explicit budget question, and Maya confirms a follow-up date. She uploads a selected message exchange, corrects the extracted text, and reviews a shorter follow-up draft. Daniel comments on the opportunity and assigns an objection-handling exercise. Once the agreement is signed, Maya confirms Won; Jordan appears under Customers with the full history intact. P7 later adds renewal and payment reminders.

## 6. Explicit scope boundaries

MVP excludes automated customer outreach, submitting orders or applications to suppliers, regulated advice, pricing engines, consumer self-service, payments, native mobile apps, silent/background call capture, facial emotion or personality inference, and autonomous sales decisions. These boundaries keep the first version implementable; future changes need a separate scope and data review.

The workflow is general from the start and is not tied to one industry. A team adapts it through product schemas, needs-discovery templates, coaching rubrics, and jurisdiction rules. Do not build a generic no-code platform during the pilot. Some teams sell regulated products: Sales Studio gives no regulated advice, and a team's own compliance rules apply.

## 7. Success measures

Pilot hypotheses, not marketing claims: reduce median preparation time by at least 30% against a measured baseline; at least 80% of reviewed open opportunities have a current next action; at least 70% of active pilot advisers submit two practices per week; at least 80% of sampled coaching suggestions are judged helpful by an adviser and manager. Track customer meeting-to-next-step conversion and Won/(Won + Lost) separately, with counts and lead-source context. A short pilot cannot establish causal improvement in close rates.

Engineering and AI release thresholds are in the [delivery plan](07-delivery-plan.md) and [AI specification](05-ai-and-recording.md). Privacy and compliance design assumptions are in the [security plan](06-security-and-privacy.md), with primary references in the [source register](09-sources-and-open-decisions.md).
