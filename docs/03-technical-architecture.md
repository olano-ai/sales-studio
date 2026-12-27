# Technical architecture

Version 0.1 | Proposed | 14 September 2026

## 1. Recommended stack

Start with a modular application and one separate background worker. Keep contact management, presentation preparation, and reporting in one codebase. Expensive or long-running media/AI jobs must survive browser closure and web deploys.

| Layer | Recommendation | Why / constraints |
| --- | --- | --- |
| Web application | Next.js App Router, React, TypeScript, Node.js runtime | Shared types and server-rendered screens; isolate interactive recorder/editor components |
| UI | Tailwind CSS, shadcn/ui, accessible primitives, Lucide icons | Reusable forms, dialogs, menus, tables; no bespoke design framework |
| Forms/data | React Hook Form, Zod, TanStack Table; TanStack Query for interactive/job state where useful | Validate on server as well as client; no duplicate global state library initially |
| Identity | Supabase Auth | Managed email/password, verification, recovery, MFA; workspace roles remain application data |
| Database | Supabase PostgreSQL in specific `ap-southeast-1` region | Relational lifecycle, transactions, row-level security, full-text search, optional pgvector |
| Schema tooling | SQL migrations with Supabase CLI and generated TypeScript types | RLS, constraints, and transactional RPCs are version-controlled together; no second migration authority |
| Files | Supabase private Storage, resumable TUS uploads | Reuse identity/storage policy stack; signed upload grants scoped to authorised object paths |
| Jobs | Supabase Queues / pgmq plus application job records | Durable queue without adding Redis for the pilot; workers acknowledge only committed stages |
| Worker | Node.js/TypeScript Docker service with FFmpeg; sandboxed parsers and malware scanning | Media validation, normalisation, speech/AI requests, PDF rendering, retries, retention |
| AI | Replaceable speech, language, OCR, and optional vision adapters; OpenAI API as initial candidate | Final model IDs and processing settings selected by P0 benchmark and data review, not assumed from model branding |
| Product retrieval | Approved structured facts plus PostgreSQL search; pgvector only when measured useful | Small catalogues often do not need a separate vector database |
| Deck rendering | Schema-driven React slides, PDF generated in isolated Chromium worker | Same approved content in preview/presentation/export; accessible text and deterministic layouts |
| Hosting | DigitalOcean App Platform, Singapore, separate web and worker components | Managed deployment and independent scaling; verify FFmpeg, scanning, temporary disk, and resource fit in P0 |
| Notifications | In-app first; Resend candidate for transactional internal email through an adapter | Verify provider agreement/region/settings; no customer content in notification body |
| Quality/ops | GitHub Actions, Vitest, Playwright, pgTAP, axe, OpenTelemetry, scrubbed error reporting | Tests and observability aligned to tenant isolation and full workflows |

Pin supported stable versions and a lockfile at P1; do not use floating `latest` in deployments. Containerise both components. If App Platform resource constraints fail the P0 media spike, move only the worker to a Singapore VM/container host behind the same queue interface and document that decision. Vercel is a valid web-host alternative if later chosen; the default plan does not require it or duplicate authentication vendors.

The Singapore region choice is supported by [Supabase region documentation](09-sources-and-open-decisions.md#s01-regions) and [DigitalOcean availability documentation](09-sources-and-open-decisions.md#s02-hosting). It specifies primary application/data placement, not a claim that every vendor log, backup, email, AI request, or support operation remains in Singapore.

## 2. System boundaries

```mermaid
flowchart TD
    B["Browser: desktop or phone"] --> W["Web app and authorised API"]
    B -->|"Scoped upload grant"| S["Private media storage"]
    W --> A["Managed authentication"]
    W --> D["PostgreSQL and access policies"]
    W -->|"Transactional enqueue"| Q["Durable jobs"]
    Q --> R["Media and AI worker"]
    R --> S
    R --> D
    R --> P["Approved AI providers"]
    R --> N["Internal notifications"]
```

Browser has no AI keys or database service credentials. API applies authentication, live membership authorisation, validation, limits, and audit. Storage uploads are direct for efficiency but are constrained by server-issued paths and independently checked before processing. Workers use narrowly granted system functions and do not accept arbitrary record IDs or URLs from an AI response.

## 3. Suggested repository layout

| Path | Responsibility |
| --- | --- |
| `apps/web/src/app` | Routes, page loading, forms/actions, route handlers |
| `apps/web/src/features` | Contacts, pipeline, decks, practice, follow-ups, team, settings |
| `apps/worker/src` | Durable stage handlers, scheduler, recovery, media processing |
| `packages/domain` | Business rules, transition logic, metric definitions |
| `packages/contracts` | Zod schemas, API/job/event types, stable error codes |
| `packages/ui` | Reusable presentation and app components |
| `packages/ai` | Provider interfaces, prompts, rubric versions, output validators |
| `packages/media` | Recording manifests, timeline mapping, format validation |
| `supabase/migrations` | Schema, grants, RLS, functions, indexes, queue installation |
| `supabase/tests` | Isolation and constraint tests |
| `tests/e2e`, `tests/evals`, `tests/fixtures` | Journeys, AI benchmarks, synthetic media/data |
| `infra` | Container definitions and declarative deployment configuration |
| `docs` | This plan, subsequent ADR changes, runbooks |

Use a pnpm workspace. Introduce additional services only for a measured security, operational, or scaling boundary. Do not deploy Kubernetes or a separate Python service by default; optional vision processing can be added when its value is demonstrated.

## 4. Authentication and authorisation implementation

Use an application backend-for-frontend for auth and data operations. Supabase manages identities; the web layer verifies tokens and resolves active application memberships on every protected operation. Keep role changes in protected database records, never user-editable profile metadata. Server Components and route handlers call the same domain/authorisation functions.

Prefer server-managed Secure, HttpOnly, SameSite session cookies in this BFF design. Login, refresh, recovery, and logout run through server endpoints; browser code does not need a general Supabase session token. Implement and verify this deliberate configuration in P1 rather than assuming default browser-SDK storage is HttpOnly. Direct upload gets a limited upload grant. All auth redirects are allowlisted; cross-origin mutations fail Origin/CSRF checks.

Normal application reads use a user-scoped PostgREST/Supabase client so RLS applies. A database connection as table owner/service role is not a substitute for this. Complex transactions use narrow functions with explicit caller checks and constrained grants. Queue processors use a distinct worker role and job-scoped application checks. See the [database](04-data-model.md) and [security](06-security-and-privacy.md) specifications. The [Next.js auth guide](09-sources-and-open-decisions.md#s03-authentication) supports enforcing authorisation where data is accessed.

Do not cache tenant/customer pages globally. Any cache key must include organisation and allowed scope; high-sensitivity responses are private and `no-store`. Deactivated memberships must fail new requests even when a JWT is still cryptographically valid.

## 5. API contracts

Version JSON endpoints under `/api/v1`; forms may call server actions that delegate to the same service. All IDs are untrusted. Default list page is 25, maximum 100; use stable cursor pagination for timelines. ISO UTC timestamps cross the API; dates without time such as payment due dates remain date values with business timezone context.

| Endpoint / command | Contract and business rule |
| --- | --- |
| `POST /organisations`, `POST /invitations`, `POST /invitations/accept` | Verified identity; invitation role/team determined server-side |
| `GET/POST /contacts`, `PATCH /contacts/:id` | User scope and revision check; restricted budget and commercial details use separate authorised payload |
| `POST /contacts/:id/reassign` | Manager authority over source and destination; transactional dossier transfer |
| `POST /contacts/imports`, `POST /contacts/imports/:id/confirm` | Preview token binds validated rows and target owner; safe row errors |
| `POST /opportunities/:id/transition` | Allowed stage, expected revision, reason/evidence, next action, idempotency key |
| `POST /products/:id/versions`, `POST /product-versions/:id/approve` | Source scan, review permission, independent reviewer |
| `POST /presentations/generate` | Authorised profile snapshot, approved product scope, mode, cost reservation; returns job ID |
| `PATCH /presentation-revisions/:id`, `POST /presentation-revisions/:id/review` | Draft-only edits; immutable reviewed revision; actor attribution |
| `POST /presentation-revisions/:id/export` | Approved/current revision, customer-safe fields, private generated asset |
| `POST /sessions`, `POST /sessions/:id/consents` | Session purpose, owned context, participant permissions, retention snapshot |
| `POST /sessions/:id/upload-grants`, `POST /sessions/:id/finalise` | Scoped media manifest, ordered parts, checksum/size/duration validation; finalise once |
| `POST /sessions/:id/analyse`, `POST /sessions/:id/transcript-revisions` | Approved processing purpose; new report version after transcript correction |
| `POST /evidence`, `POST /evidence/:id/confirm`, `POST /follow-up-drafts` | Redaction, confirmed text/speakers, permission and contact-preference checks |
| `POST /tasks`, `POST /tasks/:id/complete` | Assigned scope; schedules regenerated transactionally |
| `GET /jobs/:id`, `POST /jobs/:id/retry`, `POST /jobs/:id/cancel` | Same tenant/owner visibility as source; retry budget; cancellation best-effort for in-flight provider work |
| `GET /team/metrics`, `GET /reports/:id` | Current scope, filter validation, metric definitions, provenance |
| `POST /privacy-requests`, `POST /assets/:id/delete` | Verified request, hold checks, deletion workflow; no unaudited hard delete |
| `POST /agreements/:id/schedule` (P7) | Sourced schedule, revision, preserve settled instalments |

Errors: stable machine code, safe user message, field errors where appropriate, and correlation ID. Use 401 for unauthenticated; return consistent 404 for inaccessible resource IDs; 403 for an unavailable action on a visible record; 409 for stale revision/duplicate conflicting operation; 422 for domain validation; 429 for throttling; 503 for temporary dependencies. Never return another tenant's identity through conflict details.

Long-running commands return `202 { jobId, statusUrl }`. Jobs are polled with backoff initially; SSE is optional when useful. UI progress is derived from committed job stages, not fake percentages. Writes that may be retried accept `Idempotency-Key` scoped to tenant, actor, operation, and request hash; a mismatched replay fails.

## 6. Background work and event handling

Use database functions to commit domain changes, append the activity event, and enqueue the job in one transaction. Queue payloads contain references and a schema version, not complete transcripts or customer budget and commercial details. An application `jobs` record tracks input version/hash, requester, organisation/team, stage, attempt, progress, heartbeat, reserved usage, and error.

Default processing stages: validate upload -> scan -> normalise -> transcribe -> confirm speakers where needed -> analyse -> validate outputs -> save report -> notify. Each stage has an idempotency key and immutable output reference. Workers extend a visibility lease during work, commit stage output before acknowledgement, and safely reprocess after a crash. Design for at-least-once processing despite queue-specific delivery wording. [Queue reference](09-sources-and-open-decisions.md#s07-durable-queues).

Retry transient timeouts, 429s, and 5xx with jittered backoff and per-provider limits; do not retry unsupported files, rejected consent, or invalid domain state. Suggested initial maximum: three attempts per stage, bounded by tenant budget and job age. Dead-letter jobs retain safe metadata and an authorised manual retry. Check current access, consent, deletion holds/state, and product validity before each external processing stage and before publishing output.

Scheduler: poll due internal tasks every minute, select with database locks, enqueue using unique `(task_id, schedule_revision, reminder_kind)` keys, and recheck current state before delivery. Worker downtime triggers bounded catch-up rather than a flood. All customer sends are absent from the MVP job types.

Record domain events such as `contact.created`, `contact.reassigned`, `opportunity.stage_changed`, `presentation.approved`, `session.uploaded`, `report.ready`, `task.completed`, `agreement.confirmed`, and `asset.deleted`. Each has tenant, aggregate ID/revision, actor, happened-at, recorded-at, schema version, and minimal payload. Never count an AI-generated action as an executed customer action.

## 7. Optional Olano integration

Provide an adapter boundary for Olano to run deck generation, transcript review, and follow-up drafting once its deployed contracts and data handling are verified. No assumed Olano endpoint, SDK feature, workspace isolation guarantee, or customer integration credential is embedded in this plan.

Sales Studio remains the system of record. The adapter receives only an authorised, minimised job context; credentials stay server-side; output must pass the same schemas, citations, budget checks, and human reviews. Begin with bounded one-shot jobs. Long-running agent work is unnecessary for the MVP. Later callbacks require signature verification, expiry/replay protection, idempotency, and strict tenant mapping; agents never receive unrestricted database access.

## 8. Environments, operations, and scale

Separate development, staging, and production projects, storage buckets, secrets, AI keys, email domains, and quotas. Preview builds use synthetic fixtures. CI runs type checking, lint, meaningful unit/DB/e2e tests, dependency/secret checks, and migrations against a clean database. Deployment uses backward-compatible schema expansion, web/worker rollout, verification, then later cleanup. Application rollback must remain compatible with the active schema.

Monitor job age, stage failures, upload success, transcription quality, DB latency, storage growth, provider cost, unusual download/export volume, auth failures, and permission denials. Logs use opaque IDs and redact prompts, transcripts, contact fields, and credentials. Configure error tools to disable session replay on sensitive pages.

Planning capacity envelope: 10 pilot organisations, 20 advisers each, 10,000 contacts per organisation, 50 simultaneous web users, 10 simultaneous uploads, and 4 concurrent heavy jobs per worker pool to start. These are targets to test, not established capacity. Per-tenant concurrency prevents one team monopolising the queue. Media is streamed to storage and worker disk, never held as an entire long recording in web-server memory.

Backup plan: database point-in-time recovery where the selected plan supports it, otherwise explicitly document the weaker RPO and do not claim the target is met. Private media has a separately verified backup/recovery policy; a database backup alone does not recover storage objects. Initial pilot targets: database RPO <=1 hour, service RTO <=4 hours, tested restore before P6. Authorised deletion tombstones must be reapplied after restore before users can access restored data.

Cost is governed by active seats, stored GB-months, upload/streaming egress, transcription minutes, LLM tokens, document generation, and optional vision frames. Record actual billable usage per stage. Set organisation budgets and reserve estimated usage atomically before scheduling paid work. Reconcile on completion, stop new paid jobs at the cap, and keep ordinary CRM reads available. Current vendor prices are deliberately not quoted without a sizing exercise and procurement check.
