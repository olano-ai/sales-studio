# Working MVP: implementation and handoff

Status: first implementation, 14 September 2026. This document narrows the original plan following the request to build the quickest useful prototype. It is the authority for what this version actually implements. Documents 01–09 retain the long-term product design.

## 1. Product loop

1. Add a lead with known facts and priorities. Leave unknown information blank.
2. Create a meeting outline. Optionally select manager-reviewed product reference notes.
3. Edit the slides and review them before presenting or printing. Speaker notes stay outside the customer presentation and print deck.
4. Practise with the slides visible, or choose Customer meeting and confirm all participants' recording permission. Save the recording to its contact.
5. Review a supplied transcript; correct it before rating it. Pick one suggested improvement. A manager can leave feedback on that same session.
6. Create a follow-up, preserve relevant context or screenshots, edit the draft, and manually log sending/completion.
7. Confirm a won sale to move the lead into Customers without losing its history.

## 2. Sections and delivery status

| Section | Working implementation | Deliberately deferred |
| --- | --- | --- |
| Sign-up / workspace | ChatGPT identity on Sites, or built-in email and password accounts on the standalone server; automatic first workspace; email-bound, hashed, expiring invitations; manager/adviser permissions; on the standalone server, owner-made password links and removal of a teammate's access | SSO, two-step sign-in, email delivery, deleting a member with their records, multiple-workspace switcher |
| Overview | Actual stored counts; upcoming dates; due tasks; actionable preparation/practice cards | Revenue forecasts and fabricated conversion predictions |
| Leads / customers | Profile, ownership on creation, stage, confirmed won transition, contact preference, search/filter, history | Bulk import, reassignment workflow, deduplication, multiple opportunities per contact |
| Preparation | Deterministic personal outline; editable slides; notes; explicit review; presentation; browser print/PDF | Automatic recommendations, product catalogue integration, verified quote engine, public share links |
| Practice / meetings | Foreground camera/audio; upload; consent; linked slide navigation timestamps; private media; notes; deletion | Background capture, video-call integrations, multi-party diarisation, native apps |
| Coaching | Manual transcript; optional browser captions; checklist rating; suggestions; segment timestamps if supplied; manager comments | Facial/emotion analysis, employee suitability scoring, verified audiovisual performance measurement |
| Follow-ups | Tasks/dates/status, context text, screenshot storage, editable drafts, copy, manual sent log | OCR, message ingestion, automatic sends, calendar integrations |
| Team / progress | Workspace-scoped activity, adviser filter, practice chart and accessible score table | Validated benchmark scoring, employment evaluation, advanced cohort analytics |
| Customer servicing | Won contacts retain their history and tasks | Billing, renewal schedules, payment reconciliation |

All seeded contacts and reports are fictional and labelled. Generated work linked to an example lead is removed with that lead when the manager removes examples. Real unrelated records remain.

## 3. Why this stack

The requested SQLite approach is implemented with **Cloudflare D1**, a managed SQLite database supported by ChatGPT Sites. Recording bytes belong in private **R2** storage, not SQLite rows. **Vinext + React + TypeScript** reuses the supported Sites starter and its Next.js-style App Router. **Drizzle** owns the migration schema. **shadcn/ui** provides accessible dialog, sheet, sidebar, tabs, select, checkbox, table, and progress primitives.

This avoids separate web hosting, auth, database, and media-service provisioning for the prototype. The original plan's Next.js/Supabase/worker architecture remains a future option; no migration to that stack is required to try the current loop.

### Application map

| File / directory | Responsibility |
| --- | --- |
| `app/studio.tsx` | Workspace shell, dashboard, lead list/forms/history, URL view state, WebMCP actions |
| `app/preparation.tsx` | Guided outline flow, editor, presentation and print |
| `app/recording.tsx` | Capture/upload, transcript, reviews and manager comments |
| `app/followups.tsx` | Follow-up context, evidence and drafts |
| `app/team-settings.tsx` | Progress, members, product notes and settings |
| `app/api/studio/route.ts` | Validated workspace reads and mutations |
| `app/api/media/[id]/route.ts` | Authenticated chunk upload and range playback |
| `app/api/evidence/[id]/route.ts` | Private screenshot attachment/read |
| `app/api/ai/route.ts` | Optional OpenAI calls, limits, consent and validation |
| `lib/server.ts` | Identity, workspace access, record ownership, audit, persistence |
| `lib/coaching.ts` | Guided preparation, documented phrase checks and follow-up template |
| `db/schema.ts`, `drizzle/` | D1 schema and checked-in migrations |
| `tests/mvp.test.mjs` | Real route/domain code against SQLite and test hosting adapters |

Every API route that touches workspace data authenticates the request. Client controls only offer actions; they do not decide access. WebMCP tools invoke the same visible actions and server mutations. Tool registration is feature-detected; normal browser use does not depend on WebMCP.

## 4. Database and storage

| Table | Purpose and constraints |
| --- | --- |
| `workspaces` | One initial workspace per new account; owner and display name |
| `members` | Workspace/user membership, role; unique workspace/user pair; fictional member has no login identity |
| `records` | Lead, prep, session, task, or product; workspace and member foreign keys; JSON payload; revision and timestamps |
| `media_parts` | Session/channel/part metadata; unique part number per session/channel; private object key and byte length |
| `invitations` | SHA-256 token hash, invited email, workspace, role, expiry and redemption |
| `audit` | Actor, action, record ID, time; no raw transcript or contact content |

JSON records reduce migration work in the first prototype. Every write still validates its payload, verifies its linked record and owner, and uses an optimistic revision check. Before wider scale, split stable entities into typed tables with explicit relational constraints and pagination. The current workspace read returns all visible records and is designed for a small pilot, not a large CRM.

A contact's `Won` stage determines the Customers view. This preserves one contact ID across all activities. A real sale needs a user-entered confirmation; a coaching score never moves a sale to Won.

The budget field currently uses **SGD**; the sample market and currency are assumptions to confirm. A lead profile holds a name, contact details, an optional company, a budget, what matters to the person, what they use today, who else is involved, and notes. It is not tied to one industry. There is no payment processing and no recommendation engine.

Leads saved by earlier versions are read into these fields. Two fields had other names and keep their text. Age and monthly income, which are no longer fields, are kept as a line in the notes. The next save stores the lead in the new shape.

### Recording persistence

Capture requests camera/microphone only after the user presses Record. The primary MediaRecorder records one continuous container; a separate low-bitrate microphone track is captured where supported for more economical transcription. Saved files are split into 4MiB object parts, uploaded sequentially, and committed only when the expected part counts match. Repeating an existing part is idempotent.

Playback concatenates byte ranges from the original file parts through an authenticated stream with backpressure. It supports ordinary and suffix Range requests and rejects invalid ranges. Recordings are never exposed through public R2 URLs. Deleting a session removes its objects, transcript and report.

Capture is held in browser memory before upload, with a 20-minute stop and an approximately 100MB safety cap. The server permits at most 120MB across video/audio. A tab close, browser crash or phone lock can lose unsaved capture. Hiding the page stops capture and marks it interrupted; save or discard before navigating inside the app. Upload retry requires keeping that tab open. There is no promise of offline capture, background upload or browser-crash recovery.

## 5. Coaching and AI: exact boundaries

### Available without an API key

- Guided preparation uses confirmed profile values, goals, and selected reviewed notes. Unknown information stays as questions. It does not choose a product or invent prices.
- The checklist detects five conversation habits using explicit phrases: opening/purpose, discovery, explanation, checking understanding, next step.
- Each phrase match is 80 and a non-match 30; the displayed score is their mean. It is a simple coaching aid, not a calibrated capability measure. Text under 50 words has no overall rating.
- Word count, filler count, question count and estimated words/minute are transcript-derived. Meeting estimates can mix speakers and include silence; they are not adviser speech-rate measurements.
- Timed annotations use available segments only, which come from the browser's live captions while their text is unedited. A manual transcript or an AI transcription clears segments and never receives invented timestamps.
- Browser live captions are an optional separate browser capability, may contact its speech service, and vary by browser. Review them for accuracy.
- Example scores are fictional. Chart lines distinguish example, checklist and AI scores; real saved practice reviews replace the default example chart.

### Optional OpenAI connection

Configure a server-side `OPENAI_API_KEY` through the Sites secret workflow. The Sites hosting skill requires the **OpenAI Developers** plugin's API-key workflow and the user's approval to create or reuse the key. On the standalone server, put the key in its environment instead ([settings](self-hosting.md#settings)).

On 25 December 2026 all four actions were run against the OpenAI API with the default models, on the built standalone server and with fictional data: four outlines, two transcriptions (WebM and MP4 audio), two coaching reviews and a follow-up draft. A silent recording was refused and kept the existing transcript. Sent directly to the API, a 20-minute recording came back whole in about 25 seconds. That shows the calls work, not that the advice is good; a person still has to review it.

The server supports:

- `prepare`: a constrained discovery outline using the known profile and guide; validates returned JSON and keeps it unreviewed.
- `transcribe`: audio transcription using `gpt-transcribe`; at most 12MB of the selected audio/file, with an explicit error for larger inputs. The model returns text without segment times, so the transcript replaces any live-caption times and its review has no timed annotations. A recording without speech is refused, and the existing transcript is kept.
- `coach`: transcript-only feedback and five coaching estimates; server calculates the overall average and stores evidence/limitations. No invented timestamps or facial conclusions.
- `followup`: a revised draft using the actual saved context. Human review and manual sending remain required.

Text calls default to `gpt-6-luna`; `OPENAI_MODEL` can change that to a chat model that accepts `max_completion_tokens` and JSON output. No temperature is sent, because reasoning models refuse one. These defaults replaced `gpt-4.1-mini` and `whisper-1`, which [OpenAI retires](https://developers.openai.com/api/docs/deprecations) on 14 January and 26 February 2027. All provider requests have timeouts, validated responses, and a maximum of 30 attempts per workspace/day reserved by one SQL statement. The quota is a prototype cost boundary, not billing management. API usage is separate from the ChatGPT subscription.

Session AI requires both recording and AI permission. Transcription/coaching re-check permission and source revision before persisting results. Transcript editing clears the old review. Withdrawing permission blocks playback/new analysis and clears the report; deletion separately removes the file. The two actions are deliberately explicit.

This version does not analyse facial expressions, infer emotions, recognise identity, assess whether a product suits a customer, predict buying intent, or automate employment decisions.

## 6. Access and security implementation

- ChatGPT Sites establishes the authenticated user headers. No browser-provided workspace or owner ID is trusted without a membership lookup.
- Advisers read/write their own leads and linked work. Managers can see all workspace records. Product notes are shared within the workspace; only managers manage them.
- Workspace filtering happens in SQL and record lookups, including recordings and screenshots. Cross-workspace IDs receive a generic not-found response.
- Mutating requests validate Origin/Fetch-Site, payload size, and Zod schemas. Uploaded media has MIME, initial-signature, per-part and total-size checks; screenshots allow PNG/JPEG/WebP only.
- Product source links accept only HTTP/HTTPS. React renders user text as text; there is no raw HTML or model-generated code execution.
- API/media responses are not publicly cached. R2 keys contain opaque workspace/session IDs, not names. Secrets remain on the server.
- Invitation links contain high-entropy tokens; only hashes are stored, with invited-email matching, seven-day expiry and single redemption. Creating a link does not send an email.
- The active workspace preference is an HttpOnly, SameSite cookie, Secure when served over HTTPS; it cannot itself confer membership.
- Revisions prevent silent stale overwrites. Audit entries capture changes to records, session deletion, example removal, password links and removal of access, but not workspace renames, invitations, joining, uploads or password changes; AI reservations also count failures toward the daily limit.
- Outreach drafting and sent logging respect do-not-contact. Nothing sends WhatsApp/email messages automatically.

**Team access limitation:** a private ChatGPT Site initially allows its owner. Team membership inside this application and outer Site access are two distinct gates. A manager invitation cannot change the hosting audience. Before a real team pilot, explicitly configure the site's permitted audience and validate the adviser flow with separate permitted accounts.

Before collecting real customer recordings at scale, complete the original plan's agreed launch gates: jurisdiction and recording notices, retention/export/deletion controls, account revocation, access tests on the actual hosting boundary, backups/restore, product-material governance and a mobile capture pilot. This prototype does not claim those production controls are finished.

### The standalone server

The same application also builds as a plain Node.js server for a Linux machine (`pnpm build:standalone`, or the `Dockerfile`); [self-hosting.md](self-hosting.md) is the operator's guide. The build swaps the hosting boundary and nothing else:

- **Database.** `standalone/sqlite-d1.ts` implements the subset of the D1 API the application uses on Node's built-in SQLite, in one file in the data directory, with write-ahead logging and foreign keys on. The checked-in migrations are bundled into the build and applied at start, each in a transaction, and recorded in a `_migrations` table.
- **Files.** `standalone/disk-bucket.ts` implements the R2 subset on a folder. Keys are confined to that folder, and a file appears under its key only once it is completely written.
- **Identity.** The module that reads the host's identity headers is replaced at build time by one that returns nobody, so identity comes only from the server's own session cookie. `standalone/accounts.ts` holds the accounts: scrypt password hashes, hashed session tokens with a 30-day idle and 90-day absolute limit, a setup code for the first account, registration only through an invitation, in-memory throttling of wrong passwords, one-time password links and removal of access. Three tables (`accounts`, `sessions`, `password_resets`) hold them; they exist in the hosted database too and stay empty there.
- **Address.** `SALES_STUDIO_URL` fixes the address used for the origin check, for links and for the cookie's `Secure` flag, so the server does not depend on forwarded headers.
- **One workspace per server.** Accounts are created only by invitation into the first account's workspace.

Not built for the standalone server: email delivery, two-step sign-in, SSO, more than one server process, and deleting a member together with their records.

## 7. Validation

Run `pnpm typecheck`, `pnpm test`, and the supported Sites production build. The tests execute the actual route code against in-memory SQLite with the checked-in migration; only identity transport, D1 API wrappers and R2 objects are adapted for the test environment.

The suite covers unauthenticated rejection, stable workspace creation, clearly labelled examples, stale-write prevention, Origin rejection, cross-workspace and cross-adviser isolation, invitation email/role/redemption, manager visibility, guided-outline review/edit lifecycle, unsafe source URLs, consent, live-meeting linkage, idempotent media parts, incomplete upload rejection, byte-range playback, checklist limitations, transcript invalidation, withdrawal and deletion, screenshot evidence, do-not-contact, confirmed customer conversion, example cleanup, malformed requests (a body that is not a JSON object, or a record id, owner or revision of the wrong type) answered as client errors, and the AI requests: the models and settings sent, and saved work kept when a call fails or finds no speech.

The production build, TypeScript check, and all 15 route scenarios (16 test results including the parent suite) pass. The route test suite is part of the repository; its AI scenario uses canned replies, so no test needs a key. The real OpenAI requests described in section 5 were run by hand. No device camera/microphone session, cloud-browser visual test, or multi-account hosting-access test is represented as completed. Browser/OS capture support must be checked with the intended phones before a pilot; an upload or transcript-only path remains available.

The standalone server has its own suite, `tests/standalone.test.mjs` (25 tests), which runs the storage adapters, the accounts and the same route handlers on a real SQLite file and a real folder: the setup code and single first account, sign-in, throttling, session expiry, invitations, password change, password links, removal of access, simultaneous requests for the same one-time action, forged identity headers, the origin check and cookie behind an HTTPS address, recording upload and range playback from disk, and the admin command. In addition the built server was driven in a browser (first account, invitation, adviser isolation, sign-out, password links, removal of access, an upload read back from disk, phone width), restarted on the same data directory, run behind a TLS-terminating proxy, and run from the Docker image and both Compose files, including a backup and restore. Certificate issuance by Caddy for a public domain, the systemd unit and an arm64 server were not tested.

## 8. Next small increments

1. Configure the OpenAI key on the deployment you will use, and try one short recording plus preparation/coaching there with explicit processing permission.
2. Confirm currency/market and one team's approved product materials.
3. Try the complete loop on desktop and an actual iPhone/Android device; measure lost-capture and upload failure cases.
4. Share the Site with named pilot participants and verify owner/manager/adviser boundaries using their actual accounts.
5. Add account revocation to the hosted build, deletion and export for the remaining records, retention jobs and operational recovery before wider customer-data use.
6. Test whether the preparation and feedback measurably help the advisers, then prioritise OCR, WhatsApp ingestion, advanced speech feedback, renewals or payments based on that feedback.

## 9. Official implementation references

The current implementation follows the supported Sites starter. Provider/browser APIs are documented at [OpenAI file transcription](https://developers.openai.com/api/docs/guides/speech-to-text), [GPT-Transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe), [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [Cloudflare D1](https://developers.cloudflare.com/d1/), [Cloudflare R2](https://developers.cloudflare.com/r2/), and [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder). These links describe platform capabilities, not a claim that every runtime path has been live-tested in this deployment.
