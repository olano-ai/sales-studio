# Delivery plan, action items, and acceptance tests

Version 0.1 | Proposed | 14 September 2026

All backlog items below are **Planned**. IDs are stable specification IDs, not existing GitHub issues. No implementation or tests have been completed by creating this document. Create issues from these rows when a phase starts, and attach the referenced feature/acceptance evidence.

## 1. Phases and release boundaries

Planning assumption: two experienced full-stack engineers, part-time product design and QA, a responsive product owner from the pilot sales team, and an authorised product reviewer. Effort ranges are approximate. The nominal sequence is 14 weeks plus up to four weeks of contingency; vendor approval, product licensing, mobile capture findings, or unavailable reviewers can extend it.

| Phase | Nominal window | Deliverable | Exit gate |
| --- | --- | --- | --- |
| P0: Validate | Week 1; allow 1-2 weeks | Agreed pilot scope, clickable flows, mobile/media spike, AI benchmark, provider/privacy decisions | Core capture/upload works on target phones; source rights and review process understood |
| P1: Foundation | Weeks 2-3 | Repo scaffold, environments, identity, tenants, roles, design primitives, CI | Isolation/auth tests pass; invited member and manager journeys work |
| P2: CRM and tasks | Weeks 4-5 | Leads/customers, profile history, opportunity pipeline, activities, reminders, minimal agreement link | Adviser/manager CRM journey works end to end with correct access |
| P3: Prepare | Weeks 6-7 | Reviewed product catalogue, grounded drafts, versioned slides, PDF/presenter mode | Source and review gates prevent unsupported customer-facing output |
| P4: Practise and coach | Weeks 8-10 | Recording/upload, transcription, playback annotations, score history, basic manager review | Supported-device journey and benchmark pass; internal training beta |
| P5: Meetings and follow-up | Weeks 11-12 | Participant permissions, linked live sessions, outreach evidence, reviewed drafts, next steps | Complete first-meeting-to-follow-up flow works with interruption/opt-out handling |
| P6: Pilot hardening | Weeks 13-14; contingency through week 18 | Full manager views, privacy/recovery tools, usage limits, tested operations, limited pilot | MVP release gate and named sales team and engineering sign-off |
| P7: Agreements, renewals, and delivery enhancements | After pilot; estimate 3-5 additional weeks | Payment schedules/confirmations and optional validated visual delivery feedback | Schedule audit/reconciliation and optional vision evaluation pass |
| P8: Integrations and expansion | Separate estimates after discovery | Official WhatsApp/email/calendar connections, role-play, Olano adapter, industry-specific extensions | Each integration has permission, delivery, security, and quality evidence |

P0-P6 is the pilot MVP. P4 is useful for internal training but is not the complete sales-follow-up release. Raw video playback is in P4; automated visual delivery measurements are deliberately P7, after the core speech/content coaching proves useful. Payment schedules and renewals are deferred as requested, while the relationship and agreement link exist from the start.

Do not start every phase simultaneously. Catalogue source/review preparation can proceed while the CRM is built. Mobile recording feasibility and provider/privacy choices must be tested early so they do not become late surprises.

## 2. Backlog ownership convention

Product = founder/partner and sales team sponsor; Domain = product reviewer; Design = product designer; Web = frontend/full-stack engineer; Backend = backend/full-stack engineer; QA = test lead; Security = engineering/security/privacy reviewer. These are responsibilities to assign, not people who have accepted work. Each implementation item includes UI states, authorisation, failure handling, and documentation where relevant, not just its happy path.

### P0. Validation and decisions

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-001 | Confirm first sales team, personas, target market, product categories, and definitions of Won | Product + Domain | None | Written scope and outcome definition accepted; assumptions updated |
| SS-002 | Collect authorised product examples, needs discovery templates, notices, and retention requirements | Domain + Security | SS-001 | Rights, reviewers, processing purposes, and unresolved legal questions documented |
| SS-003 | Spike iPhone/Android capture, interruption, part upload, recovery, and slide timing | Web + Backend | SS-001 | Real-device recordings and recovered partial results demonstrated, codec matrix recorded |
| SS-004 | Benchmark speech, source-grounded generation, timestamps, and provider data controls | Backend + Domain | SS-002 | Synthetic benchmark results, cost measurements, and provider settings recorded |
| SS-005 | Prototype adviser and manager journeys and test terminology | Design + Product | SS-001 | Five representative users attempt flows; usability findings recorded |
| SS-006 | Finalise hosting, queue, BFF auth, schema, and worker feasibility ADRs | Backend | SS-003, SS-004 | Chosen deployment can process media within resource limits; ADRs updated |
| SS-007 | Complete access matrix, threat model, data-flow map, and launch policy checklist | Security + Backend | SS-002, SS-006 | Roles, providers, purpose boundaries, and required controls have owners |
| SS-008 | Create fixed evaluation sets and human scoring anchors | QA + Domain | SS-004, SS-005 | Versioned synthetic/permissioned datasets meet AI-spec coverage |

### P1. Secure foundation

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-009 | Scaffold workspace, web, worker, contracts, tooling, and pinned dependencies | Backend + Web | SS-006 | Clean checkout installs, builds, and runs both processes |
| SS-010 | Configure isolated dev/staging/prod, private storage, secrets, and deployment pipeline | Backend | SS-009, SS-007 | No production secrets/data enter preview; staging deploy and rollback verified |
| SS-011 | Implement signup, verification, login, recovery, refresh, and logout | Backend + Web | SS-009 | Full auth lifecycle and generic safe errors tested |
| SS-012 | Implement organisation/team membership, invitation, and join-request flows | Backend + Web | SS-011 | Invite replay, altered roles, wrong email, and pending access tests pass |
| SS-013 | Enforce MFA, role changes, session revocation, and last-owner rules | Backend | SS-012 | Revoked valid-token access fails; privileged actions require recent verification |
| SS-014 | Add tenant RLS/grants/composite keys and reusable authorisation services | Backend | SS-012 | Positive and negative database/API tests pass across fixture organisations |
| SS-015 | Build responsive shell, tokens, forms, tables, loading/error states | Web + Design | SS-005, SS-009 | Phone/desktop and keyboard navigation reviewed |
| SS-016 | Implement append-only audit metadata, safe logs, and correlation IDs | Backend | SS-014 | Seeded errors/log samples contain no customer content or secrets |
| SS-017 | Implement job records, queue leases, retries, idempotency, and status UI | Backend + Web | SS-010, SS-014 | Worker crash/redelivery does not duplicate committed output |
| SS-018 | Establish CI for type/lint/unit/DB/e2e/secret checks and synthetic seeds | QA + Backend | SS-014, SS-015 | Required checks run on PRs and prevent unsafe migrations |

### P2. Contacts, opportunities, and next actions

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-019 | Implement contacts/channels, Leads and Customers views, profile revisions | Backend + Web | SS-014, SS-015 | F02 required/unknown fields, units, ownership, and visibility work |
| SS-020 | Implement CSV preview/import, validation, dedupe review, and bounded undo | Backend + Web | SS-019 | Invalid rows and hidden conflicts handled without leakage |
| SS-021 | Build opportunity pipeline, transitions, optimistic concurrency, and history | Backend + Web | SS-019 | F03 transitions and stale-update conflicts have enforced rules |
| SS-022 | Implement contact preferences, source provenance, and contact restrictions | Backend + Web | SS-019 | Opt-out and unknown-permission states persist and affect actions |
| SS-023 | Build task assignment, primary next action, completion, and snooze | Backend + Web | SS-021 | Active opportunities have next action/exception; retries do not double-complete |
| SS-024 | Build internal reminder scheduler, dedupe, and timezone/quiet hours | Backend | SS-017, SS-023 | Downtime recovery, rescheduling, cancellation, and deactivation tests pass |
| SS-025 | Implement relationship timeline and occurrence/recording timestamps | Backend + Web | SS-021, SS-023 | Every stage/contact/task event links to the correct permitted source |
| SS-026 | Build Today queue, filters, and basic manager team access | Web | SS-023, SS-025 | Adviser sees own priorities; manager drills into only managed records |
| SS-027 | Implement Won conversion, evidence, and minimal agreement record atomically | Backend | SS-021, SS-023 | Contact ID/history retained; repeat command creates no duplicate agreement; catalogue FK added P3 |
| SS-028 | Implement contact reassignment, safe merge/archive, leaver handover | Backend + Web | SS-019, SS-024, SS-025 | Old owner loses dossier access; reminders/tasks move correctly |

### P3. Product materials and personalised presentations

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-029 | Build product/source schema, entitlements, version/effective-date rules | Backend | SS-002, SS-014 | Candidate access reflects jurisdiction, adviser scope, and publication status |
| SS-030 | Implement private source upload, malware scan, isolated extraction, page mapping | Backend | SS-017, SS-029 | Malicious/invalid documents rejected; extracted passages retain citations |
| SS-031 | Build catalogue review, independent approval, withdrawal, and affected-deck query | Web + Backend | SS-030 | Uploader cannot self-approve; withdrawn sources block new use |
| SS-032 | Implement profile completeness, needs questions, and two generation modes | Backend + Domain | SS-019, SS-029 | Sparse/contradictory examples route to discovery/questions |
| SS-033 | Build source retrieval, structured generation, claim validation, and cost reservation | Backend | SS-031, SS-032, SS-017 | Benchmark rejects unsupported claims and excludes unapproved products |
| SS-034 | Implement reusable slide schema/templates and private notes renderer | Web + Design | SS-005, SS-009 | Same structured content renders consistently on phone/desktop |
| SS-035 | Build guided deck editor, citation drawer, revisions, and save conflicts | Web + Backend | SS-033, SS-034 | Source lookup and version history work; edits do not overwrite approval |
| SS-036 | Implement adviser/team review, decision history, and future-use validity gate | Backend + Web | SS-035 | Exact revision approved; required independent review cannot be bypassed |
| SS-037 | Build clean presenter mode and private PDF export | Web + Backend | SS-036 | Draft/stale decks blocked; no private notes leak into exported/presented output |
| SS-038 | Validate full preparation flow with product reviewer and benchmark | QA + Domain | SS-037, SS-008 | F04/F05 and AI claim/disclosure gates pass |

### P4. Practice and coaching beta

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-039 | Implement session/run/part/timeline schemas and ownership rules | Backend | SS-014, SS-003 | Contact-linked and generic practice access correctly distinguished |
| SS-040 | Build preflight and camera/audio-only recorder with runtime codec checks | Web | SS-039, SS-015 | Target phones can start/stop safely; denied permission has usable fallback |
| SS-041 | Implement resumable parts, manifest finalisation, checksums, and partial recovery | Backend + Web | SS-040, SS-017 | Disconnect/retry works; gaps and unsupported recovery remain explicit |
| SS-042 | Implement media scan/normalisation, fragment assembly, and timeline mapping | Backend | SS-041 | Safe playable output and slide/annotation mapping across pauses/interruptions |
| SS-043 | Build speech adapter, timed transcript, correction/versioning, and speaker controls | Backend + Web | SS-042, SS-004 | Critical words/timestamps meet gate; corrections mark reports stale |
| SS-044 | Implement structured coaching, measurable audio metrics, and evidence validators | Backend + Domain | SS-043, SS-008, SS-033 | Observations cite actual evidence; low-quality cases withhold unsupported claims |
| SS-045 | Implement scenario rubrics, coverage, score formula, and versioned trends | Backend + Web | SS-044 | N/A/missing media not zero; incomparable sessions not merged |
| SS-046 | Build playback/transcript/annotation report UI and retry/status states | Web | SS-043, SS-044 | Marker seeks to correct moment; failed/partial analyses recover visibly |
| SS-047 | Integrate slide rehearsal, pause/resume events, and repeated attempts | Web + Backend | SS-037, SS-040, SS-046 | Selected deck revision/timing stays linked to every attempt |
| SS-048 | Implement manager report access, timestamp comments, and practice assignments | Backend + Web | SS-046, SS-026 | Managed team review works; other-team/adviser access denied |
| SS-049 | Add limits, cancellation, temporary-file cleanup, and budget reconciliation | Backend | SS-044, SS-017 | At-cap/failed/cancelled jobs cannot leak data or exceed approved retry budget |
| SS-050 | Run physical-device, recovery, accessibility, and coaching benchmark gate | QA + Domain | SS-045, SS-047, SS-048, SS-049 | P4 training beta checks pass with recorded limitations |

### P5. Customer meetings and outreach follow-up

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-051 | Implement participant notice/permission evidence, refusal, and withdrawal lifecycle | Backend + Web | SS-007, SS-039 | Capture/AI gates and notes-only flow tested, including in-flight withdrawal |
| SS-052 | Build linked discovery/presentation/follow-up/closure meetings and manual notes | Backend + Web | SS-051, SS-025 | Multiple meetings remain attached to one contact/opportunity history |
| SS-053 | Enable live capture, authenticated second-device selection, and recorder lease | Web + Backend | SS-052, SS-041 | No simultaneous conflicting capture; customer view hides private notes |
| SS-054 | Add multi-speaker confirmation and adviser-only live scoring | Backend + Web | SS-043, SS-051 | Unknown/overlapping speakers cannot receive a confident individual score |
| SS-055 | Build screenshot/text/.eml ingestion, redaction, scan, and safe extraction | Backend + Web | SS-030, SS-022 | External images disabled; unrelated data can be removed before AI use |
| SS-056 | Build sender/order/text confirmation and evidence timeline | Web + Backend | SS-055, SS-025 | OCR corrections and partial evidence labelled, source preserved |
| SS-057 | Implement evidence-grounded follow-up drafts and objection suggestions | Backend + Domain | SS-056, SS-033 | Opt-outs respected; no invented consent/intent/product claims |
| SS-058 | Implement review/copy/manual-send logging and response/outcome states | Web + Backend | SS-057 | Copy never counts as sent; only human-confirmed action updates timeline |
| SS-059 | Connect meeting actions, follow-up task queue, and internal digest notices | Backend + Web | SS-052, SS-058, SS-024 | Confirmed next steps persist; duplicate/removal/snooze checks pass |
| SS-060 | Test complete first meeting -> follow-up -> order submitted -> Won journey | QA + Domain | SS-054, SS-059, SS-027 | Linked evidence/history intact; no automatic sale or customer sending |

### P6. Harden and run the pilot

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-061 | Complete manager attention queues, coaching views, and governed metrics | Web + Backend | SS-048, SS-060 | Counts reconcile to events and current allowed scope |
| SS-062 | Implement retention jobs, verified privacy requests, derivative deletion, and holds | Backend + Security | SS-051, SS-055, SS-016 | Original/derived/provider steps tracked; withdrawals stop new processing |
| SS-063 | Implement authorised exports and restricted support access audit | Backend + Security | SS-062, SS-013 | Scope/step-up/expiry enforced; no routine operator content access |
| SS-064 | Run isolation/adversarial review and dependency/secrets checks | QA + Security | SS-061, SS-063 | No unresolved critical/high exploitable issue; required deny tests pass |
| SS-065 | Configure and test DB/media backup, restore, deletion replay, and incident runbooks | Backend + Security | SS-062, SS-010 | Recovery meets or explicitly renegotiates RPO/RTO before release |
| SS-066 | Load-test web/uploads/queue and validate spend caps/operational alerts | QA + Backend | SS-061, SS-049 | Capacity/SLO targets measured; noisy tenant cannot consume all workers |
| SS-067 | Complete accessible mobile usability tests and resolve critical flow blockers | Design + QA | SS-061 | UX gate and real-browser matrix pass |
| SS-068 | Approve sales team notices, source rights, providers, review rules, retention, and pilot support | Product + Domain + Security | SS-038, SS-062, SS-065 | Named sales team owner authorises limited real-data pilot scope |
| SS-069 | Onboard pilot team, measure baseline, train managers, and run feedback reviews | Product + QA | SS-064, SS-066, SS-067, SS-068 | Pilot dashboard, feedback process, stop criteria, and accountable owners active |

### P7. Agreements and renewals, and optional visual delivery

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-070 | Extend agreement schema, lifecycle, sourced terms, and reference masking | Backend + Domain | SS-069, SS-027 | Multiple agreements/customer supported without changing CRM ownership |
| SS-071 | Implement schedule revisions, instalments, renewals, and partial payments | Backend | SS-070 | Settled history immutable; cancelled/revised schedules handled correctly |
| SS-072 | Build agreements and renewals UI, confirmation evidence, and internal reminder rules | Web + Backend | SS-071, SS-024 | Reported/verified status clear; no automatic cancellation or payment collection |
| SS-073 | Test reconciliation/corrections, duplicate imports, and agreement permissions | QA + Domain | SS-072 | All F11 acceptance cases and date/currency edge cases pass |
| SS-074 | Prototype opt-in, adviser-only visual delivery cues and evaluate accessibility/value | Web + Backend + QA | SS-050, SS-068 | No emotion/identity inference; technical reliability and benefit demonstrated |
| SS-075 | Ship only validated visual observations or retain human visual review | Product + Domain | SS-074 | Optional cues have evidence, quality limits, consent, and no effect on core score |

### P8. Separately scoped extensions

| ID | Action | Owner | Depends on | Done when |
| --- | --- | --- | --- | --- |
| SS-076 | Discover official WhatsApp Business, email, calendar permissions and commercial access | Product + Backend + Security | SS-069 | Actual APIs/scopes/account eligibility, current rules, and pricing verified |
| SS-077 | Implement chosen inbound/outbound integration with explicit send approval and suppression | Backend + Web | SS-076 | Webhook signatures/dedupe, delivery truth, opt-out, revocation, and account isolation tested |
| SS-078 | Implement optional Olano adapter against verified deployed contracts | Backend | SS-069, SS-006 | Same tenant/purpose/output/budget gates as direct provider jobs; no assumed API |
| SS-079 | Evaluate voice role-play, scenario library, and additional coaching languages | Product + Domain + Backend | SS-069, SS-008 | Labelled simulation, cost/latency/quality evals and language-specific rubric pass |
| SS-080 | Evaluate enterprise SSO, customer portal, and industry-specific extensions separately | Product + Backend | SS-069 | Each extension has a distinct scope, permission model, and migration ADR |
| SS-081 | Evaluate SaaS subscription billing, seat/usage plans, and purchase flows | Product + Backend | SS-066, SS-069 | Commercial model chosen and billing distinguished from customers' agreement payments |

## 3. Feature-to-release traceability

| Feature | Primary work | Acceptance reference |
| --- | --- | --- |
| F01 Signup and team onboarding | SS-011 to SS-014 | Invite, role, MFA, tenant-denial tests |
| F02 Leads/customers/profile | SS-019, SS-020, SS-025, SS-028 | Conversion, fact history, duplicate/import/reassignment tests |
| F03 Opportunity pipeline | SS-021, SS-023, SS-027 | Stage evidence, concurrency, next-action and Won transaction tests |
| F04 Product catalogue | SS-029 to SS-031, SS-038 | Entitlement, independent approval, withdrawal and citation tests |
| F05 Personalised decks | SS-032 to SS-038 | Sparse facts, source claims, revision approval, customer-safe export |
| F06 Practice | SS-039 to SS-050 | Recording/recovery/timestamp/evaluation/device tests |
| F07 Customer meetings | SS-051 to SS-054, SS-060 | Participant permissions, repeated sessions, speaker identity and notes-only tests |
| F08 Outreach support | SS-055 to SS-060 | Redaction, OCR confirmation, opt-out and draft/sent distinction |
| F09 Progress and management | SS-045, SS-048, SS-061 | Metric reconciliation, rubric coverage, team visibility, correction tests |
| F10 Reminders | SS-023, SS-024, SS-059 | Schedule revision, quiet hours, catch-up, suppression tests |
| F11 Agreements and renewals | SS-027, SS-070 to SS-073 | Agreement continuity, instalment corrections and confirmation provenance |

## 4. Test strategy and meaningful scenarios

Unit tests target business rules and pure calculations, not component implementation details. Database tests verify real grants/RLS and transactional invariants. API tests use genuine authenticated identities. End-to-end tests cover user outcomes. Browser automation is necessary but cannot substitute for physical iPhone/Android recording tests.

| Test ID | Scenario | Required result |
| --- | --- | --- |
| T01 | Create workspace, invite member, accept once, attempt privilege escalation | Correct roles and single use; denied escalation/pending access |
| T02 | Adviser A requests B's contacts/media/reports/jobs/search; manager requests another team | Uniform denial without existence/content leakage |
| T03 | Organisation A tries B's IDs through RPC, upload, citation, metrics, exports, and retries | All paths deny; no queue/provider request for wrong tenant |
| T04 | Remove membership with active JWT, queued job, playing media, and pending reminder | New requests/range fetches and processing/delivery denied; existing downloaded bytes cannot be revoked |
| T05 | Reassign/merge contact during a task reminder and an open editor | New owner gets correct dossier; old owner denied; stale edit rejected; reminders rebuilt |
| T06 | Import malformed/duplicate/shared-number contacts including hidden-owner match | Clear safe review, no unintended merge or leaked identity |
| T07 | Close/reopen opportunity; retry after response timeout | Correct evidence/history; exactly one conversion/agreement/transition effect |
| T08 | Generate from only name/company/budget and from contradictory facts | Discovery/questions or blocked product output; no invented recommendation |
| T09 | Withdraw product or modify approved deck/profile | Stale use flagged/blocked; original revisions preserved; review required |
| T10 | Export and present customer deck | Approved exact revision only; no notes, coaching, unrelated PII, or executable content |
| T11 | Record on iOS/Android; deny mic, switch apps, lock phone, receive call, lose network | Tested supported flow or honest partial/fallback; already saved data retained |
| T12 | Upload interrupted/reordered/duplicate media fragments and changed codecs | Manifest catches gaps; same-run assembly and global timestamps correct |
| T13 | Submit long/oversized/malicious media/PDF/email and forged object path | Safe rejection/quarantine; resource limits; no command/SSRF execution |
| T14 | Crash worker after provider result or before queue acknowledgement | Safe stage resumption; no duplicate committed report/notification; cost recorded accurately |
| T15 | Correct transcript/speaker and compare reports | New revision, old report stale; customer voice not scored as adviser |
| T16 | Audio-only, poor quality, unsupported language, non-applicable rubric dimension | Honest missing/unsupported state; no zero penalty or misleading combined score |
| T17 | Withdraw recording/AI permission before job, mid-job, and after output | New use stopped; publish blocked; deletion/hold/provider limitations recorded |
| T18 | Upload incomplete screenshots/email with prompt injection and false sender labels | Human-confirmed evidence only; no tool execution or fabricated chronology |
| T19 | Copy a draft, log sent, opt out, reschedule follow-up | Distinct events; copy != sent; marketing suggestions suppressed; old reminder cancelled |
| T20 | Compute team metrics with reassigned records, reruns, reopened deals, and sample gaps | Results reconcile to definitions; current permissions and author attribution preserved |
| T21 | Exhaust budget with concurrent jobs; provider returns rate limits/outage | Atomic reservations, bounded retry, clear recovery; CRM remains available |
| T22 | Erase record/derivatives; restore an older backup | Deleted content stays inaccessible after tombstone replay; holds and limitations documented |
| T23 | P7 partial payment, missed date, duplicate confirmation, amended payment schedule | Correct amount/status history; no automatic cancellation or double counting |
| T24 | Keyboard/reader/zoom/mobile usability and reduced motion | Main workflows operable; captions/text equivalents; no inaccessible blocking control |

## 5. Performance and reliability targets

These are pilot engineering targets to measure, not guarantees already met. Load profile is defined in the [architecture](03-technical-architecture.md#8-environments-operations-and-scale).

| Measure | Proposed target / interpretation |
| --- | --- |
| Common CRM reads/writes | p95 <=500ms server time at pilot load, excluding file transfer/provider work |
| Mobile key pages | p75 LCP <=2.5s, INP <=200ms, CLS <=0.1 on measured target network/device |
| Authenticated job acknowledgement | <=2s for valid queued requests under normal load |
| 10-slide deck draft | p95 <=90s once job starts; show real queue time separately |
| 15-minute practice analysis | p95 <=8 minutes after complete upload, excluding user confirmation pauses |
| Upload outcome | >=98% of supported-device attempts complete or expose a recoverable saved partial result in pilot tests; record interruptions separately |
| Internal reminders | Enqueued within 5 minutes of due time under normal operation; catch-up after downtime |
| Availability objective | 99.5% monthly for pilot core CRM; track AI-provider availability separately |
| Recovery | Database RPO <=1 hour and service RTO <=4 hours; media recoverability tested separately |

If an objective fails, reduce documented scope or improve implementation before promising it. Do not disguise provider waiting or human transcript confirmation as application processing time.

## 6. Metric definitions

| Metric | Calculation / caveat |
| --- | --- |
| Active advisers | Unique authorised members with a meaningful saved action in the period; login alone is excluded |
| Preparation time | User-confirmed start-to-ready time or instrumented active preparation intervals; report method and compare a measured baseline |
| Next-action coverage | Open visible opportunities with current primary next action or recorded exception / open visible opportunities; show exceptions separately |
| Overdue follow-ups | Open, non-cancelled tasks past due; snooze history retained |
| First-contact timeliness | Contact creation to first human-confirmed outreach attempt; exclude generated/copied drafts |
| Closed opportunity win rate | Won / (Won + Lost) for opportunities whose latest terminal outcome falls in selected period; show reopened counts and selected cohort |
| Presentation-to-next-step | Completed customer meetings with a confirmed agreed next action / completed customer meetings in the window; confirmation source shown |
| Practice improvement | Compatible valid rubric/session comparisons only, with sample sizes and missing evidence; no causal claim |
| Agreement values | Sourced entered amounts grouped by currency and period; not revenue/commission unless separately defined |

Manager reports filter by current authorised scope before aggregation and retain original actor attribution. Conversion comparisons by team or lead source need comparable observation windows; a 30-day pilot may not span a full sales cycle.

## 7. Pilot and definition of done

Suggested first cohort: one manager, 5-10 advisers, a small approved product catalogue, and four weeks of supported use. Establish a baseline before the pilot. Review helpfulness, time saved, follow-up completion, recording success, and actual usage weekly. Expand only after both users and reviewers can trust the outputs and the operational cost is understood.

Stop or narrow the affected feature if there is a tenant isolation failure, unsupported material product claim reaching customer output, repeated unrecoverable recording loss, unexpected provider data use, or a score systematically penalising unsupported accents/modalities. Preserve unaffected CRM/manual workflows where safe.

A phase is done when its scoped UI/API/database behaviours, permission denials, meaningful failure cases, accessibility requirements, and relevant evaluation gates pass in staging; migrations/deployment/runbooks are updated; product/domain reviewers accept the concrete result; and no core button is a placeholder. A later-phase feature is hidden or clearly unavailable until implemented. Nothing is marked passed merely because its test is written.

Before MVP release, demonstrate two complete stories: an adviser from invited signup to confirmed sale with linked follow-up evidence, and a manager reviewing workload/coaching while an unrelated adviser/tenant is denied access. Also demonstrate a permission refusal with notes-only continuation and an interrupted phone recording with truthful recovery status.
