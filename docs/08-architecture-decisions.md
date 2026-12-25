# Architecture decision records

Version 0.1 | 14 September 2026

All decisions are **Proposed for the pilot**. They capture a concrete recommended direction for review, not a claim that infrastructure or code exists. Update a decision when evidence changes; preserve the reason for the original choice.

## ADR-001. A modular web application plus a separate worker

**Decision:** One TypeScript workspace with a Next.js web application and independently deployed Node.js media/AI worker. Domain modules share contracts and PostgreSQL.

**Reason:** Most features operate on the same customer/opportunity history. Media processing needs long-running execution and resource limits that normal page requests should not carry.

**Alternatives:** Microservices for every feature introduce premature operations; a single synchronous web process makes recording analysis fragile. Kubernetes is unnecessary at the pilot scale.

**Consequences:** Queue contracts and idempotency are required early. Split more services only when load, isolation, or ownership clearly demands it.

## ADR-002. Managed PostgreSQL, identity, and private storage

**Decision:** Supabase PostgreSQL/Auth/Storage, specific Singapore region, SQL migrations, user-scoped API access and RLS. Keep organisation/team roles in application tables.

**Reason:** Reuse managed identity and file primitives while retaining relational integrity and database-enforced tenant isolation.

**Alternatives:** Clerk plus another PostgreSQL/object store is viable but adds providers and role synchronisation; self-hosted identity increases security operations; a document-only database makes the related timeline and transactional conversion harder.

**Consequences:** Verify plan features, backup/media recovery, connection limits, regional processing, and provider terms. Add no second authentication system or migration tool without a clear need.

## ADR-003. One contact, many opportunities and agreements

**Decision:** Leads and Customers are lifecycle views of one contact. Sales stages belong to opportunities. A successful first opportunity converts the relationship without replacing the contact.

**Reason:** A customer may sign several agreements and have many meetings. Separate person tables cause duplicated profiles and broken history.

**Consequences:** Reassignment moves the linked dossier; actor attribution remains historical. Won requires explicit evidence and does not imply confirmed payment.

## ADR-004. Reviewed product sources and human-reviewed decks

**Decision:** Generate from confirmed profile snapshots and team-approved, versioned product materials. Sparse data yields discovery material. Customer-facing product decks require human approval of the exact revision.

**Reason:** A name, company, and budget alone do not define needs, affordability, what the customer uses today, or a complete product recommendation. Product terms change and must be traceable.

**Alternatives:** General web search/live scraping is unsuitable as the default official product catalogue; completely manual decks miss the productivity goal.

**Consequences:** Catalogue curation and reviewers are dependencies, not optional cleanup. Historical sources remain linked; withdrawn material blocks future customer use until reviewed.

## ADR-005. Responsive browser capture with honest recovery

**Decision:** Browser MediaRecorder with runtime format checks, resumable uploads, run/part manifests, and audio/upload/notes fallbacks. No native mobile app in MVP.

**Reason:** Phones and laptops can share one workflow. Browser interruption behaviour must be validated rather than assumed.

**Consequences:** Phone lock/background capture is not guaranteed. Raw fragments are not assumed independently playable. A native app is reconsidered only if validated user demand requires capture continuity the browser cannot provide.

## ADR-006. Evidence-linked content coaching; optional visual mechanics

**Decision:** Core score assesses observed communication content. Pace/pauses/audio quality and optional camera/framing cues are separate. Video replay is MVP; automated visual cues need later validation.

**Reason:** Timestamped examples and specific exercises are easier to understand and correct. Visual emotion or personality inference is unreliable for this purpose and inappropriate for a manager-facing system.

**Consequences:** No emotion, honesty, customer intent, attractiveness, or automated employment decisions. Audio-only and accessibility needs do not reduce the core score. Missing evidence is explicit.

## ADR-007. Manual outreach before official channel integrations

**Decision:** MVP accepts selected screenshots/email evidence, supports redaction/confirmation, drafts improvements, and lets the adviser copy/send externally and log the outcome.

**Reason:** Delivers useful coaching without assuming access to personal WhatsApp history or integrating every mailbox. Prevents drafts being mistaken for sent messages.

**Consequences:** Follow-up accuracy depends partly on human logging. Later official integrations require verified APIs, scopes, account eligibility, opt-outs, signed webhooks, idempotent delivery, and explicit send review.

## ADR-008. Durable stages and transactionally queued work

**Decision:** Supabase Queues with application job/stage records, visibility leases, transactional enqueuing, idempotency, and a usage ledger. Database-backed scheduler for internal reminders.

**Reason:** Reuse PostgreSQL instead of adding Redis for the pilot. Jobs survive page closure and deploys.

**Consequences:** Treat processing as at-least-once; expensive provider calls may have ambiguous outcomes after a timeout. Keep cost reservations for unknown outcomes, use provider request IDs/idempotency when supported, and reconcile before blindly retrying. Separate queue infrastructure can be considered when measured throughput requires it.

## ADR-009. Singapore primary deployment with explicit provider assessment

**Decision:** Singapore primary database/storage and DigitalOcean web/worker region. Assess each AI, email, logging, backup, and support data path independently.

**Reason:** Good proximity to the first market and a clear starting location for data governance. Fits the existing Olano infrastructure direction without assuming the same deployment configuration already exists.

**Consequences:** No blanket Singapore-only or compliant claim. If a company requires stricter residency or private infrastructure, estimate a separately configured deployment before handling its data.

## ADR-010. Sales Studio remains the system of record

**Decision:** AI provider adapters, including optional Olano, run bounded jobs. Application records own identity, authorisation, profile/deck/session versions, workflow state, and audit.

**Reason:** Providers and agent frameworks can change without losing sales history or bypassing approvals. Do not assume an undocumented Olano API contract.

**Consequences:** All generated outputs pass the same schemas, citations, permissions, and review. No unrestricted autonomous agent access to customer databases or messaging.

## ADR-011. Separate coaching scores from observed sales outcomes

**Decision:** Versioned transparent rubric with evidence coverage; distinct practice/live series. Pipeline metrics are defined from confirmed events and show sample/cohort context.

**Reason:** Better speech does not prove higher sales conversion; model reruns must not masquerade as more practice. Team managers need interpretable evidence.

**Consequences:** No opaque close-probability score or automatic personnel action. Pilot hypotheses require measured baselines and cannot be advertised as validated results.

## ADR-012. Agreements and renewals are an extension, not payment processing

**Decision:** Create minimal agreement linkage at confirmed sale; add payment schedules, manual confirmations, and renewal reminders in P7. SaaS billing is a separate later commercial decision.

**Reason:** The initial value is preparation, coaching, and follow-up. Payment collection/reconciliation needs additional supplier/payment integration and controls.

**Consequences:** Payment status and agreement lifecycle remain separate; user-entered payment confirmations are labelled and corrected by history. No card/bank credential storage or inferred end of an agreement.
