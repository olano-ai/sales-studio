# Sources, assumptions, and open decisions

Version 0.1 | Research checked 14 September 2026

The specification is a proposed product/engineering design. Official references below support platform capabilities and identify relevant regulatory guidance. They do not certify the implementation or substitute for the agency's review. Design choices, thresholds, durations, and estimates are recommendations unless explicitly described as source facts. Vendor capabilities, pricing, models, and applicable rules must be rechecked at implementation.

## S01. Regions

[Supabase available regions](https://supabase.com/docs/guides/platform/regions) lists a specific Singapore region, `ap-southeast-1`, and distinguishes primary project location from regulatory compliance. This supports choosing the specific region rather than relying on a broad APAC selection. Other processing paths still need assessment.

## S02. Hosting

[DigitalOcean regional availability](https://docs.digitalocean.com/platform/regional-availability/) and [App Platform region API reference](https://docs.digitalocean.com/reference/pydo/reference/apps/list_regions/) are the sources for the proposed Singapore deployment. Verify account availability and the selected web/worker resource sizes during provisioning. The media-processing fit remains an engineering spike, not something established by the region list.

## S03. Authentication

[Next.js authentication guide](https://nextjs.org/docs/app/guides/authentication), [Supabase server-side client guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs), and [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa) inform the auth approach. Session verification and application authorisation are distinct. Server-only HttpOnly cookie handling is a deliberate BFF implementation choice and must be tested; it is not a claim about every SDK default.

## S04. Database isolation

[Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) documents database policies, grants, privileged-role bypass, and view/function considerations. The specification adds explicit project requirements for two-level team/owner access, composite relationships, current membership, and background processing. Tests must establish that the actual implementation enforces these requirements.

## S05. Private storage and uploads

[Supabase resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads) supports the TUS-based upload direction. Verify token lifetime, file limits, storage access rules, and supported resume behaviour with the selected SDK/server versions. Resuming file transfer is different from continuing camera capture after the browser is suspended.

## S06. Browser recording

[MDN MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder) documents recording and runtime format support. [MDN dataavailable](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/dataavailable_event) describes chunk delivery and timing caveats, including device/browser behaviours that can delay events. These support real-device validation, monotonic timeline handling, and explicit interruption states. They do not establish this app's capture success rate.

## S07. Durable queues

[Supabase Queues](https://supabase.com/docs/guides/queues) provides the PostgreSQL-backed queue basis. The application design still requires idempotent effects, leases, retries, bounded costs, and committed job stages; do not infer end-to-end exactly-once provider execution from a queue capability description.

## S08. AI provider data and audio

[OpenAI file transcription](https://developers.openai.com/api/docs/guides/speech-to-text) and [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) are the initial provider references. Model/endpoint support for diarisation, timestamp granularity, file limits, retention, and regional processing must be checked for the selected configuration. No fixed model name, price, zero-retention eligibility, or universal audio capability is assumed in this plan.

## S09. Product source of truth

No insurer catalogue, licensed brochure set, premium rate table, quotation API, or internal agency fact-find template was provided with the request. P0 must obtain approved source material and confirm rights, scope, version dates, and reviewers. This plan therefore includes no actual policy recommendation, premium quotation, or assurance that an insurer API exists.

The repository was inspected through GitHub: `olano-ai/sales-studio` was empty with no branches, application files, or repository-specific instruction files on 14 September 2026. The stack is a fresh recommendation; no legacy implementation was reviewed or replaced.

## S10. Accessibility

[W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) is the accessibility reference for the AA target. The plan also proposes larger practical touch targets and explicit recorder alternatives. Targeting the standard is not equivalent to passing a formal accessibility audit.

## S11. Singapore privacy

[PDPC selected-topics guidance, revised May 2024](https://www.pdpc.gov.sg/-/media/files/pdpc/pdf-files/advisory-guidelines/ag-on-selected-topics/advisory-guidelines-on-the-pdpa-for-selected-topics-%28revised-may-2024%29.pdf) was readable and covers analytics, recordings, employment, and cloud services. It explains that purposes, consent/available exceptions, and the actual processing context matter. Its examples are not an exhaustive compliance checklist.

[PDPC data protection obligations](https://www.pdpc.gov.sg/data-protection-obligations) and [key-concepts guidance](https://www.pdpc.gov.sg/organisations/regulations-decisions/regulatory-guidance/advisory-guidelines-on-key-concepts-in-the-personal-data-protection-act) are additional official review references. Some PDPC pages/PDF endpoints returned limited content during research. No statutory retention duration or comprehensive legal interpretation is claimed. All-participant permission and human-reviewed AI use are chosen product controls; the agency/privacy reviewer must confirm its precise obligations and contracts.

## S12. Singapore insurance and outreach review

[MAS Notice FAA-N16](https://www.mas.gov.sg/regulation/notices/notice-faa-n16) and [MAS Notice 120](https://www.mas.gov.sg/regulation/notices/notice-120) are the relevant starting references for investment-product and accident/health advisory requirements. Search indexing identified the FAA-N16 subject, but the notice pages and attempted current FAA-N16 PDF returned MAS maintenance responses. Their full operative text was not verified during this session. Confirm current versions, applicability, exemptions, and insurer requirements before translating them into production rules.

[PDPC Do Not Call Registry overview](https://www.pdpc.gov.sg/overview-of-pdpa/the-legislation/do-not-call-registry) is a required review reference before any direct marketing integration; the page did not render successfully during this session. The specification implements do-not-contact tracking now and leaves current channel-specific permission/DNC mechanics for verified P8 discovery. It does not assert a universal exemption or claim a draft may legally be sent.

## 1. Open decisions with safe planning defaults

These questions do not block saving or reviewing the plan. Resolve each by its stated phase before activating the relevant feature with real customer data.

| Decision | Current planning default | Who resolves it | By when |
| --- | --- | --- | --- |
| Product name/domain and co-branding | Olano Sales Studio; orange accent; no public domain assumed | Founders/partner | P0/P1 |
| First market and customer group | Singapore adults, English, one small agency team | Partner + agency sponsor | P0 |
| Product types and authorised insurers | Small curated catalogue; no assumed insurer partnership | Agency/insurance reviewer | P0 |
| Customer/adviser ownership | Organisation-owned records; individual adviser book, assigned-team management | Agency sponsor | P0 |
| Fact-find and customer review rules | Discovery from sparse data; reviewed product-specific output | Insurance reviewer | P0/P3 |
| Independent catalogue reviewer availability | Two designated reviewers; author cannot self-approve | Agency sponsor | P0 |
| Meaning of Won | Issued policy accepted by customer, human-confirmed; payment separate | Partner + agency | P0 |
| Practice visibility | Submitted recordings/reports visible to assigned manager, clearly disclosed | Agency + privacy reviewer | P0/P1 |
| Retention and consent collection | Proposed practice defaults; live customer schedule requires agency approval | Agency privacy/insurance reviewer | Before live customer data |
| AI provider, model, regional/retention settings | Adapter boundary; OpenAI initial benchmark candidate | Engineering + privacy reviewer | P0/P3 |
| Olano integration | Optional adapter, verified contracts before development | Product owner + engineering | P0 or P8 |
| Monthly usage/spend limits | Explicit per-organisation cap required; amount after benchmark | Product + engineering | P0/P6 |
| Expected volume and SLA | Pilot envelope in architecture; no contractual SLA yet | Partner + engineering | P0/P6 |
| Official messaging channels | Manual evidence and sending in MVP | Partner + agency | P8 |
| Policy/payment source | Human-confirmed policy link; premium servicing P7 | Agency + engineering | P7 |
| Platform commercial model | Pilot first; seat/usage/subscription billing separately scoped | Founders/partner | P6/P8 |

## 2. Sizing and cost worksheet

Use measured usage and current vendor quotes before choosing a customer price. Do not multiply a per-seat fee by sales income or insurance premiums.

Illustrative workload, not a forecast: 10 advisers, four 10-minute practice sessions per week for four weeks, plus four 30-minute customer meetings per adviser per month. This equals `10 * (4 * 10 * 4 + 4 * 30) = 2,800 recorded minutes/month`. At an assumed total 1Mbps recording bitrate, raw media is approximately `2,800 * 60 * 1,000,000 / 8 = 21 GB/month` in decimal units, before derivatives, retries, exports, backups, and retention. Actual device encoding varies.

Monthly cost model: web/worker compute + database/auth + retained object GB-months + streaming/download egress + transcription minutes + language-model input/output tokens + OCR/optional visual processing + email/observability + backup/recovery plan. Retention is likely to matter more than the initial upload volume after several months.

P0 measures per-deck and per-recording cost; P6 validates tenant reservations, concurrency, and alerts. Set a maximum per-job input size, run duration, retries, and estimated spend. Record ambiguous provider costs instead of claiming all timeout retries are free. Keep unit economics visible to the operator without showing customers implementation jargon.

## 3. Review checklist for the founders

1. Is the first sellable workflow the proposed preparation -> practice -> meeting -> follow-up loop?
2. Does the manager/adviser/owner access matrix match how the partner's agency works?
3. Can the agency provide approved product materials, two catalogue reviewers, and the required fact-find/notice rules?
4. Are manual outreach evidence and a later premium-servicing release acceptable for the first pilot?
5. Which phone models, languages, and expected session lengths must the P0 spike prove?
6. What monthly operating budget and pilot success threshold justify building the next phase?

The plan deliberately makes working assumptions so implementation can start with a bounded P0. It should be revised as evidence from the first team becomes available.
