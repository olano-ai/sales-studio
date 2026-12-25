# Database and access model

Version 0.1 | Proposed | 14 September 2026

This is a logical schema and migration contract, not an applied migration. Use PostgreSQL with UUID identifiers, explicit relational ownership, and typed/versioned JSON only where the shape genuinely varies.

## 1. Relationship overview

```mermaid
flowchart TD
    O["Organisation"] --> T["Teams and memberships"]
    T --> C["Contact and confirmed profile"]
    C --> P["Opportunities"]
    C --> H["Relationship history"]
    P --> D["Presentation revisions"]
    D --> S["Practice and meeting sessions"]
    S --> R["Transcript and coaching reports"]
    P --> F["Outreach and follow-up tasks"]
    P --> L["Agreements and payment schedules"]
    R --> H
    F --> H
    L --> H
```

One contact can have several opportunities, presentations, meetings, and agreements. Generic practice can exist without a contact or opportunity. Customer-facing meetings require a contact. Do not create separate leads and customers tables containing duplicate people.

## 2. Common conventions

- Tenant-owned entities have `id`, `organisation_id`, `created_at`, `updated_at`, `created_by_membership_id`, and `revision` as appropriate. Security/audit rows are append-only and use their own event timestamps. Global identities do not use a tenant ID.
- `memberships` is organisation membership; `team_memberships` is team assignment and team role. Contact owner references an active adviser-capable organisation membership plus an active assignment in the contact's team.
- Common financial representation: integer minor currency units where applicable, explicit ISO currency, and explicit period. Do not use floating point for price or budget arithmetic. Store budget ranges as lower/upper amounts and a period, never an ambiguous number.
- Store UTC `timestamptz` for events, separate `occurred_at` from `recorded_at`, and `date` for business dates. Organisation/user IANA timezone controls display and schedule generation.
- Enforce unique `(organisation_id, id)` on tenant entities and composite foreign keys through descendants. Add more specific composite constraints or transactional checks for matching contact/opportunity/session relationships within a tenant. A same-tenant foreign key alone cannot stop attaching Jordan's meeting to Alex's opportunity.
- Historical snapshots and revisions are immutable. Mutable business entities use optimistic concurrency with `revision`. All state-changing commands write their audit/activity event in the same transaction.
- Archive is reversible hiding, not deletion. Erasure is a separately tracked workflow across rows, files, derived outputs, providers, and backups.

## 3. Identity and tenancy

| Table | Key fields and relationships | Constraints / access |
| --- | --- | --- |
| `organisations` | name, jurisdiction, currency, timezone, status, policy revision, usage limit | Owner-managed; deleting workspace revokes processing before cleanup |
| `user_profiles` | auth user ID, display name, UI preferences | User can edit safe self fields; no tenant roles here |
| `memberships` | organisation, auth user ID, org role `owner/member`, status, joined/ended times | Unique org/user; last active owner cannot be removed without replacement |
| `teams` | organisation, name, status | Organisation scope; no cross-tenant parent relationship |
| `team_memberships` | organisation, team, membership, role `manager/adviser`, active flag | Unique team/member; explicit role grants, no email-domain elevation |
| `capability_grants` | membership, capability, team or org scope, granted_by, expiry | Product review, export, reviewer designation; owner-controlled |
| `invitations` | target email, team, fixed role, token hash, expiry, accepted/revoked times | Single-use transactional acceptance, verified email match; no raw token stored |
| `join_requests` | requester, requested workspace reference, status, decision actor | Unapproved requester sees their request only |
| `workspace_notices` | version, purposes, manager visibility, effective date, owner approver | Immutable published versions; acceptance stored separately |
| `notice_acknowledgements` | membership, notice version, accepted_at | Records adviser notice; not a substitute for each customer's recording permission |

## 4. Customer relationship management

| Table | Key fields and relationships | Constraints / behaviour |
| --- | --- | --- |
| `contacts` | organisation, current team, owner membership, display name, lifecycle `prospect/customer`, source, archive timestamp | Lifecycle and ownership changed only by checked commands |
| `contact_channels` | contact, type, value, normalised value, preference | Email/phone normalisation; encryption/access rules; no tenant-wide duplicate disclosure to an adviser |
| `contact_preferences` | contact, purpose/channel, contact_allowed state, evidence reference, effective/withdrawn times | Unknown is not approval; suppress marketing independently of servicing |
| `profile_revisions` | contact, structured confirmed facts, author, source refs, confirmed_at, supersedes ID | Includes company/role where relevant, goals, budget/basis/currency, current solution, decision makers, timing; immutable restricted data |
| `opportunities` | contact, title/need, stage, next_action_task_id, stage_entered_at, close outcome, estimated value/source | Owner/team resolved from contact; terminal outcomes require evidence/reason |
| `opportunity_stage_events` | opportunity, from/to stage, reason, actor, occurred_at, recorded_at | Append-only; unique command key; default Won criterion recorded |
| `activities` | contact, optional opportunity, kind, occurred_at, recorded_at, actor, validated source reference, safe summary | Underlying source permissions must also hold; no unchecked generic IDs |
| `tasks` | contact optional, opportunity optional, assignee membership, kind, due_at, status, schedule_revision, completion evidence | Assignee must be permitted; no invalid cross-team delegation; done != customer response |
| `task_events` | task, change, previous/new due dates, actor, reason | Supports snooze/overdue metrics without history rewriting |
| `objections` | contact/opportunity, customer wording, evidence span, category, resolution state, confirmed_by | Only explicitly recorded concerns; no inferred mental state |
| `import_batches` / `import_rows` | creator, target scope, checksum, proposed mapping, row validations, created record IDs | Retain temporary raw files briefly; undo only unchanged created records |
| `contact_merge_events` | surviving contact, merged record refs, field decisions, manager actor | Repoint authorised links transactionally; preserve audit, do not auto-merge shared household or office channels |

Duplicate strategy: warn within the caller's visible book based on normalised email/phone. A restricted server check can return a generic manager-review requirement for a conflict elsewhere in the organisation. Do not reveal a hidden name, owner, or ID. Shared numbers/emails are possible; they are review signals, not universal unique person identifiers.

## 5. Products and presentations

| Table | Key fields and relationships | Constraints / behaviour |
| --- | --- | --- |
| `suppliers` | organisation, name, jurisdiction, approved distribution context | Tenant-owned catalogue entries in MVP |
| `products` | supplier, category, name, current published version | Product identity survives source version changes |
| `product_versions` | product, status, version label, effective range, eligibility facts, features, limitations, terms, disclosure template, price source | Publishing requires independent designated reviewer; withdrawn/expired excluded |
| `product_sources` | product version, approved asset, source URL/title, issued date, page mapping, content hash, usage rights confirmation | Sources must be verifiable; immutable once published |
| `product_entitlements` | product, team or adviser membership, effective range | Defines authorised distribution scope and comparisons |
| `source_chunks` | source, page/section, text hash, extracted text, optional embedding | Same tenant and publication scope as source; no global cross-tenant retrieval |
| `presentation_templates` | organisation, industry, template version, slide schema, disclosure rules | Approved template revisions; schema supports reusable renderer |
| `presentations` | contact, optional opportunity, title, preparation mode, latest revision | Context validated; no public URL by default |
| `presentation_revisions` | presentation, profile revision, template revision, structured slides, speaker notes, status, generation job, output hash | Immutable once reviewed; changes fork a new revision |
| `presentation_product_refs` / `presentation_citations` | revision, product version, slide/claim key, source/page/span | All product facts tied to reviewed source/version; stale dependency detectable |
| `review_decisions` | exact entity revision, type, reviewer, decision, rationale, time | Role and review-separation policy enforced; approval cannot float to a later revision |

An approved deck has an approval event plus an exact revision hash. On present/export, verify current product eligibility/publication state. A withdrawal changes availability for future use, not the historical bytes or source versions.

## 6. Sessions, evidence, and coaching

| Table | Key fields and relationships | Constraints / behaviour |
| --- | --- | --- |
| `sessions` | kind `practice/live`, meeting purpose, contact/opportunity optional, performer membership, deck revision, parent session, capture/processing states, occurred_at | Live requires contact; generic practice uses performer/team scope; contact-linked work follows current contact access |
| `session_participants` | session, role label, contact/membership or session-local label, confirmed speaker label | No face recognition; identity only user-confirmed |
| `consent_records` | session, participant, purpose(s), notice version, method, recorder, evidence ref, granted/withdrawn_at | Immutable grants/withdrawals; refusal supported; capture and AI purposes distinguishable |
| `assets` | organisation, validated parent/context, uploader, object key, type, bytes, MIME, checksum, scan state, retention policy, deletion state | Private buckets, opaque paths, no arbitrary URL ingestion; restrict downloads by parent permission |
| `recording_runs` / `recording_parts` | session, device/run ID, ordered sequence, asset ID, first/last media timestamp, upload verified flag | Unique run/sequence; raw fragments are not assumed independently playable |
| `session_timeline_events` | session, run, event `slide/pause/resume/interruption`, monotonic time, mapped media time | Preserve mapping between wall time, capture runs, and processed media |
| `transcript_revisions` / `transcript_segments` | session, provider/source, revision, speaker, start/end ms, text, quality state | Bounds checked against playable media; corrections fork revision and invalidate dependent reports |
| `coaching_rubrics` | organisation, version, scenario, dimensions, anchors, weights, supported languages | Immutable used versions; rubric change creates a separate comparison series |
| `analysis_reports` | session, transcript revision, rubric version, input hash, provider/model/prompt versions, measured metrics, dimension scores, coverage, review state | Unique session/input/rubric/report kind; preserve generated report and corrections separately |
| `report_annotations` | report, dimension, evidence spans, observation, suggestion, confidence/quality, reviewer disposition | Observation must reference supported evidence; missing evidence produces no factual claim |
| `coach_comments` / `practice_assignments` | session/report/member, manager, timestamp span or exercise, due/review date | Manager scope and visibility explicit; append attributed corrections |
| `outreach_evidence` | contact/opportunity, channel, redacted asset/text, sender/order confirmation, occurred_at, provenance | Unverified extraction cannot become confirmed customer fact |
| `outreach_messages` / `follow_up_drafts` | contact/opportunity, evidence refs, draft revision, status, reviewed/copied/sent/replied times, human actor | Sending remains manually reported in MVP; status history retained |

Store annotated moments as offsets plus transcript/asset revision IDs. Do not burn annotations into the source recording. This lets users inspect evidence, correct transcripts, and regenerate reports without overwriting the original capture.

## 7. Agreements, operations, and privacy

| Table | Key fields and relationships | Availability / behaviour |
| --- | --- | --- |
| `agreements` | contact, originating opportunity, supplier/product label, nullable product version, masked reference, signed/confirmed evidence, lifecycle | Minimal record P2; product-version FK added P3 and unlinked entries labelled; renewal and payment fields added P7 |
| `payment_schedule_revisions` / `payment_instalments` | agreement, due date, currency, due/paid amount, status, schedule revision | P7; locked settled history; no inferred cancellation |
| `payment_confirmations` | instalment, amount, reported/verified source, actor, time, correction reference | P7; does not store card/bank credentials; double-count prevention |
| `jobs` / `job_stages` | tenant, actor, source revision, kind, status, lease/attempt, idempotency key, cost reservation | Worker-only lifecycle mutation; authorised source-based status visibility |
| `usage_ledger` | job stage, provider, units, estimated/actual amount, reservation state | Atomic budget accounting; no full prompt content |
| `notifications` / `notification_deliveries` | recipient, task/source, schedule revision, channel, dedupe key, delivery state | Recheck membership; generic external payloads |
| `audit_events` | actor/system identity, organisation, action, validated target, outcome, correlation ID, time | Append-only; redacted metadata, not duplicated sensitive document content |
| `retention_policies` / `legal_holds` | category, duration/start basis, approver, reason, effective dates, held targets | Configurable and reviewed; legal hold blocks erasure but does not grant fresh analysis permission |
| `privacy_requests` / `deletion_tasks` | requester verification, scope, action, status, deadlines, provider/object steps | Track completion/failure, exports, corrections, withdrawals, retention exceptions |
| `provider_configurations` | organisation/platform scope, permitted purposes/regions, secret reference, enabled flag | Secrets are referenced from a secret store, not returned as normal data |

## 8. Authorisation contract

Every read/write requires an active organisation membership and the relevant scope:

| Resource | Read rule | Write rule |
| --- | --- | --- |
| Contact and its dossier | Current owner, current managed team, or org owner | Current owner or authorised manager; reassignment/merge require elevated command |
| Generic practice without contact | Performer, managers of its current assigned team, or org owner | Performer creates; authorised reviewers comment; generated records worker-only |
| Team metrics | Current manager team scope or org owner | Computed server-side; no direct score writes |
| Published catalogue | Active entitled member within organisation | Designated source editors/reviewers via checked commands |
| Unpublished source material | Source reviewer/editor within org scope | Authorised editing; independent publishing approval |
| Media/transcripts/reports | Same current permission as validated parent plus active retention/processing state | Upload/finalise/correct through narrow commands; no arbitrary asset relinking |
| Usage/audit/privacy administration | Org owner or narrowly delegated admin capability | Owner/worker scoped commands; audit appends only |

Enable RLS and appropriate grants together on every exposed tenant table. Policies cover SELECT, INSERT, UPDATE including `WITH CHECK`, and DELETE. Ordinary users cannot change owner, organisation, team, reviewer role, approval state, or generated scores through a generic update endpoint. Exposed views must respect caller security; security-definer functions require a fixed search path, safe ownership, explicit grants, and their own caller checks. [RLS reference](09-sources-and-open-decisions.md#s04-database-isolation).

Media access uses short-lived authorised upload grants and an authenticated download/stream gateway that checks membership and asset state on every new request/range fetch. If a signed read URL is introduced, document that it remains usable until its actual expiry; do not claim immediate revocation. Never use public buckets for recordings, customer documents, or reports.

Reassignment command atomically updates the contact's owner/team, validates destination membership, reassigns outstanding tasks, clears/rebuilds reminders, and appends transfer events. Linked dossier access follows the contact, so the former owner loses access. Original authors and historical stage timestamps remain unchanged. Generic practice not attached to the contact stays with its performer. An employee's transfer does not grant access to all of either team's old contact book.

Progress views filter source sessions through current permissions before aggregating. Historical author/team attribution is retained but never used to broaden access. Explain filtered history in the UI after transfers so changes in visible counts are not presented as performance drops.

## 9. State machines and transaction invariants

| Entity | State progression and invariant |
| --- | --- |
| Invitation | pending -> accepted / expired / revoked; atomic single use |
| Product version | draft -> review -> approved -> superseded / withdrawn / expired; immutable approved source |
| Presentation revision | draft -> awaiting_review -> approved / changes_requested -> superseded / withdrawn; edits create revision |
| Capture | setup -> recording -> paused / stopped / interrupted; recorder ownership lock prevents simultaneous conflicting capture |
| Media processing | pending_upload -> uploaded -> validating -> ready / rejected / partial; report has a separate job state |
| Job | queued -> running -> waiting_for_confirmation / succeeded / retrying / failed / cancelled; bounded attempts and dedupe |
| Outreach draft | draft -> reviewed -> copied; sent_as_reported and response_received require separately logged human evidence |
| Task | open -> completed / cancelled; reschedule increments schedule revision |
| Deletion | requested -> access_blocked -> queued -> deleting -> verified / held / failed; retries and partial failures visible |

Won transition invariant: verify evidence -> mark opportunity Won -> change prospect to Customer if needed -> attach/create minimal agreement -> append stage/activity event -> cancel incompatible sales reminders -> create agreed servicing/next-step task -> commit once. Replaying the same idempotency key returns the original result. Do not create duplicate agreements or conversions.

Consent withdrawal invariant: append withdrawal -> block new capture/processing for affected purposes -> cancel queued stages -> prevent newly completed output from publishing -> schedule review/deletion subject to documented retention requirements. An already transmitted provider request cannot be retroactively unsent; record its status and pursue applicable provider deletion.

## 10. Indexes, migrations, and test data

Start with indexes on organisation/team/owner for contacts; organisation/normalised channel; opportunity contact/stage/updated time; tasks assignee/status/due time; activities contact/occurred time/ID; sessions contact/performer/occurred time; reports session/input version; citations product version; assets parent/deletion state; and unique idempotency/schedule keys. Restrict full-text/vector search before returning candidate content. Inspect real query plans before adding many indexes or partitions.

Migration sequence: identity/tenancy -> CRM -> tasks/events -> catalogue/decks -> media/consent -> reports/evidence -> reporting/privacy operations -> agreements and renewals. Each migration includes grants, RLS, constraints, tests, and realistic synthetic fixtures. Never ship a tenant table first and plan to add its access policy later.

Minimum fixture organisations: A and B, each with an owner, two teams, a manager per team, and two advisers. Include cross-team and cross-tenant ID collisions in test inputs, an ex-member with an unexpired JWT, a withdrawn product, withdrawn recording permission, a reassigned contact, partial media, and duplicate job delivery. The [delivery plan](07-delivery-plan.md) specifies acceptance coverage.
