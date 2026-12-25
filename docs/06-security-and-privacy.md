# Security, privacy, and compliance review

Version 0.1 | Proposed | 14 September 2026

These are implementation requirements and launch checks for the proposed Singapore pilot. They are not a claim of certification, legal compliance, or approval by a supplier or regulator. Product choices are distinguished from legal requirements; the pilot sales team must confirm its applicable obligations and any restrictions on what it may sell before real customer use.

## 1. Data and responsibility boundaries

Sales Studio processes personal contact details, budget and commercial details, meeting recordings, employee/representative performance information, and sales conversations. Even a recording intended only for coaching may incidentally contain financial, health, or other sensitive information that a customer mentions. Treat recordings and their transcripts/embeddings as sensitive customer content.

The company's and Olano's responsibilities must be defined in service/data-processing terms for each purpose. The company normally decides customer-facing sales and team-monitoring purposes; Olano operates the platform under the agreed instructions and has its own responsibilities for account/security operations. Do not assume one blanket label resolves every processing activity. PDPC guidance addresses analytics, recordings, employment, and cloud services separately. [Primary privacy reference](09-sources-and-open-decisions.md#s11-singapore-privacy).

No shared customer-data pool between companies, cross-tenant learning, provider training opt-in, or resale of conversation data. Do not copy production customer material into staging, GitHub, support tickets, analytics, or public evaluation sets.

## 2. Login and session controls

- Verified email before workspace access; invite-only or manager-approved team joining. Self-signup cannot select an existing team's manager role.
- Managed password handling; rate-limit login, reset, invitation acceptance, upload grants, and AI commands. Use generic responses where revealing account existence would leak information.
- MFA required for owners/managers before access to real team data. Offer MFA to advisers and allow a company to require it for everyone. Step-up verification for role changes, bulk exports, provider changes, and destructive organisation operations.
- Safe account recovery, recently verified email changes, token/session revocation, allowlisted redirect destinations, and fixed invite expiration/replay checks.
- In the selected BFF design, server-managed Secure/HttpOnly/SameSite cookies, CSRF/Origin validation for writes, controlled refresh rotation, and no general session tokens in localStorage. Verify the implementation rather than relying on framework defaults.
- Idle/absolute session duration configurable by company; proposed sensitive-workspace defaults are 30-minute idle lock and 12-hour absolute login. Active recording performs safe renewal and stops gracefully if authorisation is lost; it must not silently bypass revocation.
- Deactivation checks current membership on every new request and job step. Keep the last owner safeguard and a verified, documented support recovery process.

Supabase provides MFA primitives; enforcement also requires application policy and tests. [Authentication references](09-sources-and-open-decisions.md#s03-authentication).

## 3. Tenant and record isolation

Implement the [permission matrix](01-product-specification.md#2-users-and-access) and [database contract](04-data-model.md#8-authorisation-contract) across CRUD, search, aggregate metrics, downloads, exports, AI retrieval, and background jobs. User IDs, organisation IDs, team IDs, and asset paths from the browser are never authoritative.

Use RLS and explicit grants with composite tenant foreign keys. Ordinary API requests use the caller's database identity. Special functions and worker credentials are tightly scoped and separately tested. A service credential bypassing RLS cannot be used as the default web data-access mechanism.

Managers see assigned teams, owners see the organisation, and advisers see their own book. Contact transfers update effective dossier access atomically and preserve attribution. Platform support gets operational metadata by default; content access requires workspace-authorised, time-limited, purpose-recorded access with an audit trail. No invisible support impersonation.

Exports require explicit scope, recent verification, audit, size/rate limits, and private output. A download cannot retract a copy already saved on a user's device; user-facing notices and company device procedures must be realistic about that limitation.

## 4. Recording and AI processing permissions

**Product policy:** Obtain explicit permission from every recorded participant for the disclosed recording and AI-processing purposes before starting or accepting a live customer recording. This is a conservative product workflow, not a statement that consent is legally required without exceptions in every situation or jurisdiction.

Notice includes purpose, recorded modalities, who at the company can view it, whether AI providers process it, retention setting, how to raise a concern/withdraw, and a notes-only alternative. Store the notice revision, purposes, participant, time, collection method, actor, and evidence. An adviser's unsupported checkbox alone should not be the only evidence for a real customer; the company-approved method may be a customer acknowledgement or documented written/verbal permission obtained before capture. Do not turn on the microphone merely to collect permission without first explaining that recording.

For practice, show that submitted work recordings/reports are visible to the relevant managers. Employment and representative relationships are not identical; do not assume an employment-related exception applies to every agent/contractor. Participation in optional visual analysis is separate from core audio/text coaching. Camera-off and manual-notes workflows stay available.

Refusal disables capture/AI for that purpose while retaining permitted manual CRM use. Withdrawal blocks new use, cancels queued work, suppresses unpublished results, and starts the relevant data review/deletion process. Already transmitted provider requests cannot be unsent. Existing records may have a documented retention requirement; keep any hold separate from permission to continue analytics. Consult the company on exceptional cases instead of silently overriding a refusal.

## 5. Storage, uploads, and encryption

Use TLS for all external connections and provider-supported encryption at rest for database, object storage, and backups. Store secrets in the deployment secret manager; rotate keys and give environments separate credentials. No secrets in browser bundles, logs, Git history, prompts, or generated exports.

MVP minimises sensitive fields: a coarse budget range can replace an exact figure; an agreement reference is masked; no bank/card credentials or national ID scans. Store restricted profile facts separately from ordinary list data. If the company requires application-level field encryption or customer-managed keys, implement it before ingesting those fields and accept the resulting search/operational limits. Do not advertise such encryption until implemented and tested.

Private upload workflow: authorise intended parent/path and limits -> grant upload -> quarantine -> inspect actual bytes and scan -> validate manifest -> allow approved processing. Short-lived read access uses an authenticated gateway; signed URLs, if later used, have a documented expiry and revocation limitation. Disable public bucket listing and customer-content CDN caching.

Reject unsupported active content, malicious PDFs/emails, oversized media, decompression bombs, and path/command injection. Render extracted content as data. Disable remote image loading in emails and arbitrary network fetches in document rendering. Strip unnecessary metadata from screenshots and redact before processing. Remove temporary worker files after success/failure and sweep abandoned files after crashes.

## 6. AI provider and agent controls

Before enabling a provider for a purpose, record the contract, subprocessors, processing location, retention/training settings, access controls, incident contact, and deletion options. Select a specific Singapore storage region for primary data but separately assess AI/email/logging/support transfers. Region selection alone is not a compliance finding.

Use the minimum input: redact contact names/numbers for coaching when unnecessary; use a reference ID; extract relevant product snippets; avoid sending full contact books or entire conversation archives. Zero-retention or regional-processing claims require eligibility and configuration verification for the exact endpoint. Do not equate no model training with no retention. [Provider reference](09-sources-and-open-decisions.md#s08-ai-provider-data-and-audio).

Treat uploaded documents, screenshots, transcripts, and retrieval text as untrusted. Keep instructions separate from evidence, validate output schemas, and limit tools by job type. MVP AI jobs have no customer-sending capability, arbitrary URL fetch, permission administration, or unrestricted SQL. Any future Olano adapter must meet the same rules and scope checks. Budget caps and concurrency controls apply before and during work.

## 7. Retention and privacy operations

Set retention by data class and documented purpose. The following are **proposed configuration starting points**, not statutory retention periods or authority to erase records the company is required to keep:

| Data class | Proposed starting policy | Required decision / implementation |
| --- | --- | --- |
| Unsubmitted/abandoned upload parts | 24 hours after inactivity | Auto-cleanup; explain local recovery limits |
| Raw practice media | 90 days after session | Company approves employee/representative coaching purpose and shorter options |
| Practice transcript/report | 12 months after session | Keep only needed development history; corrections/withdrawals supported |
| Customer meeting media and meeting records | No production default until company approves schedule | Distinguish coaching copy from any record the company must keep; store exact retention basis |
| Outreach evidence and contact profile | Company-approved relationship/record schedule | Periodic necessity review and do-not-contact suppression |
| Temporary export | 24 hours | Private download; worker purges object and expires access |
| Security/audit metadata | Proposed 12 months | No customer content in event payload; legal/contractual needs may differ |
| Provider request copies / backups | Actual selected provider policy | Record location, deletion limitations, expiry, and recovery procedures |

Privacy workflow supports verified access/correction requests, consent withdrawal, review of deletion requests, and records of decisions. Do not describe erasure as an unconditional PDPA right. A deletion job enumerates originals, derivatives, transcripts, summaries, embeddings, thumbnails, exports, caches, and provider-held copies; each step has completion evidence or an explicit limitation. Archive/soft-delete alone is not erasure.

Maintain deletion tombstones outside restorable customer payloads so restored backups do not resurrect erased records for users. Holds include authorised requester, basis, scope, review date, and release process. Complete privacy review before enabling real customer data; use synthetic data until then.

## 8. Regulated products and outreach review

The platform supports a sales team's own advisers; it is not presented as an independent licensed adviser, a supplier's quotation engine, a substitute for the supplier's approval, or a regulator-approved scoring system. Company reviewers define the applicable needs discovery requirements, which products each adviser may present, required disclosures, retention, and review steps by product type.

A product-specific proposal needs a reasonable evidential basis, verified source materials, and human review. Exact requirements differ across products and industries. Some teams sell regulated products (lending and financial products are examples). The platform gives no regulated advice and makes no product recommendation on its own; the team's own compliance rules and its regulator's rules apply. Confirm which rules apply to the pilot team in P0; no precise legal exemption or retention period is asserted here.

Store recorded outreach permission and do-not-contact state from P2. Customer marketing channels, DNC checks, exemptions, and messaging-platform restrictions must be verified before direct sending is implemented in P8. A generated draft never proves permission to contact someone. Do not rank opportunities by inferred vulnerability, sensitive traits, or ability to be pressured; prioritise explicitly agreed actions and recorded needs. [Outreach and regulated-product notes](09-sources-and-open-decisions.md#s12-outreach-and-regulated-products).

## 9. Threat and abuse checklist

| Threat | Required control | Verification |
| --- | --- | --- |
| Adviser changes a URL/ID to view another book | Server scope + RLS + parent checks | Two advisers/two teams/two tenants across every resource type |
| Manager role supplied at signup | Fixed invite role and protected membership commands | Forged form/body/JWT metadata tests |
| Revoked user has a valid token or queued job | Live membership checks and notification cancellation | Read, download, job, and reminder denial after revocation |
| Hidden records leak through search/metrics | Filter before aggregation/retrieval; safe errors | Search/count/export and citation isolation tests |
| Signed media link is shared | Private gateway or bounded link expiry; logging | Unauthorized new requests blocked; no perpetual public URLs |
| Malicious file or AI prompt instruction | Quarantine, isolated parsing, resource limits, no action tools | Malformed media/PDF/.eml and instruction injection cases |
| Duplicate processing burns budget or changes stages | Idempotency, unique keys, transactional ledger | Repeated finalise, queue redelivery, timeout retry |
| Incorrect or stale product claim | Published version checks, sources, human review | Withdrawn product and unsupported claim suite |
| Customer/personnel data reaches logs | Redaction and disabled sensitive session replay | Inspect logs/error payloads in seeded failure cases |
| New use after recording withdrawal | Purpose-aware cancellation and publish checks | Withdrawal before queue, during provider call, after result |
| Destructive mass export/delete | Explicit scope, step-up, audit, verified recovery | Owner/member boundary and staged erasure tests |

## 10. Launch and incident responsibilities

Named owners before P6: product/team sponsor, authorised product reviewer, privacy contact/DPO as applicable, engineering on-call, and incident lead. They approve customer/representative notices, provider terms, retention, escalation, and the limited pilot scope. These are application launch requirements, not requests to pause writing this plan.

Incident runbook must cover containment, key/session revocation, evidence preservation, impact assessment, company notification, assessment of regulator/individual notification with applicable deadlines, provider coordination, recovery, and follow-up fixes. Test a tabletop involving a mistakenly exposed recording and a cross-tenant access bug. Verify current legal notification timing with the responsible privacy adviser rather than embedding an unverified generic deadline in code.

Release requires the isolation suite, no unresolved critical/high exploitable security defects, a verified database/media recovery exercise, working deletion/withdrawal flows, reviewed AI output tests, real-device recording validation, and owner-approved processing settings. Customer trust depends on tested behaviour, not a generic privacy-policy checkbox.
