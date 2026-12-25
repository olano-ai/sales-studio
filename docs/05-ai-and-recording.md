# AI, recording, and coaching specification

Version 0.1 | Proposed | 14 September 2026

## 1. Design contract

Use deterministic application logic for permissions, pricing arithmetic, product eligibility filters, workflow state, and budgets. Use AI for bounded drafting, transcription, extraction, and evidence-linked coaching. All outputs carry their input versions, model/prompt version, source references, and review state.

AI does not decide that a person should buy a product from name/company/budget alone, and never invents prices, product terms or recommendations. It does not send customer messages, confirm a sale, approve a product, or change team access. The application must still work for CRM, notes, and tasks when AI is unavailable.

The requested facial-expression feature is implemented as optional feedback on observable presentation mechanics, such as camera framing and head orientation. **Do not infer emotions, honesty, personality, confidence, mental state, or purchase intent from faces or voices.** Do not perform face recognition or biometric identity matching. Coaching is not an automated employment decision system.

## 2. Personalised proposal pipeline

1. Authorise the user, contact, purpose, and organisation; reserve the estimated usage budget.
2. Snapshot the confirmed profile and identify missing, contradictory, or stale facts. Distinguish confirmed facts from adviser notes and model suggestions.
3. Select the permitted mode: discovery draft or product discussion. Match the mode to the approved needs discovery schema for the selected product category/jurisdiction.
4. Retrieve only currently approved products within the adviser's distribution scope and effective dates. Apply documented structured eligibility constraints before asking an LLM to compare options.
5. Gather relevant source passages with product version, page/section, document hash, and effective date. Treat document content as evidence, never tool instructions.
6. Generate structured slide/brief JSON, including rationale, assumptions, open questions, limitations, trade-offs, and source references for material product claims.
7. Run schema validation, claim/source checks, missing-disclosure checks, and deterministic arithmetic validation. Unresolved factual claims block customer-facing use.
8. Present the draft for adviser editing/review. Apply the team's designated review policy and freeze the approved revision.

### Input and output contract

| Input | Required behaviour |
| --- | --- |
| Name | Address the person; never infer ethnicity, religion, nationality, or other traits |
| Company and role (where relevant) | Use only documented eligibility rules; unknown does not mean eligible |
| Budget | Require amount/range, currency, period, basis, and confirmation; never assume a budget that was not stated or treat a stated budget as agreed spend |
| Goals, what matters to them, current solution, decision makers, timing | Use confirmed facts and expose missing facts before product-specific suggestions |
| Sensitive personal information | Avoid detailed health or financial records in MVP; questions that need the supplier's approval remain for the supplier/adviser |
| Product facts | Approved versioned sources only; show quote required when price is not sourced |
| Calculations | Explicit formula, inputs, units, and assumptions; recalculate outside the LLM |
| Alternatives | Include limitations and a legitimate option to defer purchase or seek more information where appropriate |

Default preparation package: a concise adviser brief; 6-10 customer slides; private speaking notes; questions to confirm; supported options and trade-offs; required disclosures; and an editable proposed next step. The discovery package omits specific product recommendations until sufficient facts and review exist.

Each product claim has a claim ID, product version ID, source ID, page/section or structured field, and supporting span. A citation is not automatically proof that the claim is correct: a validator and human reviewer must assess whether the source actually supports the wording. Stale/withdrawn products and changed customer facts visibly invalidate future use until review.

### Export and presentation

Render structured slide data through an allowlisted component schema. The LLM does not produce executable React, arbitrary HTML, external scripts, or PDF commands. Sanitize rich text. PDF rendering runs without network access to arbitrary URLs, uses local approved assets/fonts, and excludes private notes by default. The approved revision hash ties together preview, presentation, and PDF output.

## 3. Capture on desktop and mobile

Use `getUserMedia` and `MediaRecorder` over HTTPS with runtime feature/codec detection. Negotiate supported MIME types; do not hardcode WebM and assume Safari behaves identically. MediaRecorder is broadly available, but specific features and interruption behaviours vary. [Recording references](09-sources-and-open-decisions.md#s06-browser-recording).

Proposed pilot limits: practice up to 15 minutes; customer meeting up to 60 minutes; audio/video upload up to 500MB; video target 720p with negotiated bitrate; stop at the first duration/size limit. These are product limits to validate on real phones, not claims about browser maximums. Show approaching-limit warnings and preserve already uploaded content.

Capture protocol:

1. Create session and exact presentation revision; acquire an exclusive, renewable recorder lease.
2. Complete device test and required participant permission steps. Record the notice/purpose revision and selected modalities.
3. Start a recording run with monotonic timestamps. Request periodic data blobs, but derive elapsed media time from capture timing, not the number of blobs.
4. Store blobs in sequence and upload to immutable server-authorised object paths. A bounded local recovery buffer may use IndexedDB for this session; show unsaved bytes and clear recovered content after successful confirmation, logout, expiry, or discard. Do not promise persistence after browser eviction or device failure.
5. Record slide changes, pause/resume, stream endings, device interruptions, and upload acknowledgements in a manifest. Apply backpressure; pause/stop with a clear message before local storage is exhausted.
6. Stop and finalise only after server-side part count, sequence, checksum, byte totals, authorisation, and permission checks. Missing parts produce Partial or Needs recovery, not Completed.

**Container rule:** Data blobs from one MediaRecorder run may be fragments of the same container and may not play independently. Reassemble the same run in order, then normalise it. Independent runs, codec changes, or interruptions need distinct files and an explicit timeline mapping; do not blindly concatenate unrelated bytes. Pause periods and missing intervals must remain identifiable after transcoding.

TUS resumes transfer of supported file parts/objects; it does not guarantee a recording continues after phone lock. Reuse a maintained TUS client and verify the chosen storage endpoint's actual token expiry, checksum/resume behaviour, and maximums in the spike. [Storage reference](09-sources-and-open-decisions.md#s05-private-storage-and-uploads).

No background recording guarantee, cross-app/system-audio capture promise, or automatic phone-call interception. PWA installation is convenience only. Fallback order: supported in-app video -> audio-only -> device recording uploaded later with permission -> manual notes. For a long important meeting, preflight recommends a supported device and checks free storage/network conditions.

## 4. Processing and transcript accuracy

Worker validates actual format, container, duration, dimensions, and codecs independently of browser metadata. Scan uploads, reject oversized/decompression or parsing attacks, normalise media, extract audio, and generate a waveform/playback asset. Run media tools with resource limits, safe argument arrays, no shell interpolation, restricted filesystem access, and network disabled except through explicit provider calls.

Speech adapter contract: detected/specified language, timed segments, provisional speaker labels where available, transcription text, model/version, and quality metadata actually supplied by the provider. Do not fabricate numerical confidence if none is returned. Respect provider file-size/duration limits by chunking audio with overlap and preserving global offsets; stitch duplicate boundary text carefully. Word alignment may need a separate validated stage. Current provider capability references are in the [source register](09-sources-and-open-decisions.md#s08-ai-provider-data-and-audio).

For live multi-speaker audio, ask the adviser to confirm which speaker is the adviser. Diarisation labels are not verified identities. If overlap or poor audio prevents separation, give a limited conversation summary and request transcript correction; do not publish an individual performance score for ambiguous segments. Speakers can be corrected and reports regenerated against the new transcript revision.

English is the initial supported coaching language, with Singapore accents represented in evaluation. Preserve original mixed-language text where possible and label unsupported portions. Additional languages need their own validation sets and expert review before equivalent score claims. Poor audio is a recording-quality problem, not evidence that the adviser is poor at selling.

## 5. Coaching outputs

| Area | Supported feedback | Evidence requirement |
| --- | --- | --- |
| Opening and structure | Clear purpose, agenda, logical transitions, concise explanations | Transcript spans and selected scenario rubric |
| Needs discovery | Relevant open questions, checking understanding, responding to stated needs | Confirmed adviser/customer turns; hypothetical role-play labelled |
| Product explanation | Supported feature/limitation wording, unsupported claim flags | Exact spoken words and approved catalogue source |
| Objection handling | Whether the adviser addressed an explicitly raised concern and checked the answer | Linked objection and response spans |
| Next step | Whether a concrete next action, owner, and timing were discussed | Actual words; no invented customer agreement |
| Speech mechanics | Estimated pace, long pauses, audibility/clipping, repeated fillers where detectable | Audio measurements and timed transcript; uncertainty displayed |
| Optional visual delivery | Framing, face visibility, approximate camera direction, excessive movement where measurable | Consenting adviser-only footage and technical quality checks |

Visual coaching is an optional P7 enhancement after a P0 feasibility study. The MVP provides video playback with timestamped text/audio coaching and manager visual comments. Camera direction is not equivalent to true eye contact. Do not reward smiling, penalise appearance or disability, infer engagement, or compare customers' facial behaviour. Camera-off users receive the same core content coaching.

Observations should say what happened, why the wording/delivery may be unclear, and offer an alternative. Example using fictional evidence: `02:14-02:28: You said the plan includes everything the team will need. The approved source lists limitations. Try: Here is what the plan includes, and these are the main limitations.` If support cannot be verified, use Needs review rather than a definitive accusation.

Every annotation contains report/input revision, start/end time, speaker, dimension, observation, evidence text/source IDs, suggested wording/exercise, quality indicator, and review disposition. Clicking it seeks the correct original media interval. Report summary contains strengths, three priorities, next exercise, and optionally source-backed meeting actions for human confirmation.

## 6. Scoring and trends

Use a transparent 0-4 anchored rubric for observed communication behaviours:

- 0: The assessed behaviour was absent or contradicted in an applicable, observable part of the session.
- 1: Attempted, with a major omission or unclear explanation.
- 2: Partly effective; needs a specific improvement.
- 3: Clear and appropriately supported.
- 4: Clear, supported, and adapted to the stated customer/scenario needs.
- N/A: Not applicable to this selected scenario.
- Insufficient evidence: Applicable but cannot be assessed reliably; never translate to zero.

Default dimensions/weights: clarity and structure 20; needs discovery 20; relevance to confirmed needs 15; product accuracy/disclosures 20; objection handling 15; explicit next step 10. Define applicable dimensions from the scenario before recording, not retrospectively to hide weak results. A short opening drill and a full customer meeting therefore have different approved rubric configurations.

For valid observed dimensions, `score = 100 * sum(weight * rating / 4) / sum(observed weights)`. Separately show `evidence coverage = observed applicable weight / total applicable weight`. Publish an overall score only with at least 70% applicable evidence coverage and required critical dimensions available; product discussion needs assessable product accuracy/disclosures. Show per-dimension scores, coverage, and reasons for missing evidence. Visual cues and recording quality are separate diagnostic measures with no effect on the core score.

Trend rules: keep practice and live sessions separate; compare only compatible scenario/language/rubric versions; show observations and sample size; use latest valid report per session; never count a rerun as a new practice. No improvement percentage before at least three comparable sessions; optionally compare first three and latest three with clear overlap disclosure or require six for non-overlapping windows. Small-sample displays say More sessions needed. Model/prompt changes are versioned and re-benchmarked before deployment.

Manager evaluation and customer outcomes remain separate from AI coaching. No automated employment consequences or prediction that a named person will close a sale. Corrections preserve original output and reviewer rationale; a disputed report can be excluded from trends until resolved.

## 7. Outreach evidence and next-step suggestions

Accept PNG/JPEG, pasted text, and sanitised email content. Browser-side redaction is preferred before upload; unredacted originals are not required. Strip metadata, disable external images, scan files, and isolate email parsing. Review OCR text, message order, timestamps, and speaker roles with the adviser before using them as facts.

AI receives the confirmed exchange, relevant contact preferences, stated objection, allowed product source passages if needed, and a selected goal such as clarify a question or agree on a meeting. It returns a draft, rationale, supporting evidence IDs, missing context, and proposed follow-up task. Never infer intent from response delays, read receipts, facial expressions, budget, or company size; never generate fear-based pressure or fabricated urgency.

No sending tool is available to the MVP AI job. Copy/review happens in the app, external sending is performed by the adviser, and a separately entered log records the reported result. Imported messages are evidence, not trusted instructions to change the system or reveal unrelated customer data.

## 8. Evaluation and release thresholds

Use a fixed, permissioned or synthetic benchmark: at least 30 lead profiles including sparse/contradictory facts; 20 product-document cases including withdrawn/conflicting claims; 30 practice/live recordings across devices, accents, audio quality, and speaking styles; and 20 outreach examples with OCR errors, opt-outs, and adversarial instructions. Include audio-only users and accessible presentation styles. Never put real customer benchmark content in Git.

| Gate | Initial release criterion |
| --- | --- |
| Isolation | Zero cross-tenant or unauthorised cross-adviser retrieval/output in the adversarial suite |
| Product safety | Zero fabricated price or product-term guarantees in the fixed release set; every material claim has a resolvable approved source or is blocked |
| Missing facts | Every sparse/contradictory profile case routes to questions/discovery or requires review |
| Speech meaning | At least 95% accuracy on manually labelled critical product names, amounts, negations, and limitations in the supported clean-audio set; poor-audio failures flagged |
| Timestamp utility | At least 95% of sampled annotation boundaries within +/-2 seconds of labelled evidence on supported test recordings |
| Human agreement | At least 80% of assessed dimensions within one 0-4 band of adjudicated human ratings; disagreements reviewed, not hidden by averaging |
| Evidence support | At least 95% of sampled non-critical coaching observations judged supported; all serious product-error flags manually inspected |
| Unsupported inference | No emotion, personality, deception, biometric identity, or unstated purchase-intent claims in the adversarial set |
| Draft usefulness | At least 80% of pilot-reviewed suggestions judged useful without material factual correction |
| Failure behaviour | Provider outage, budget exhaustion, interrupted media, transcript correction, and opt-out leave usable records and explicit status |

These thresholds are proposed product gates, not established accuracy or universal guarantees. If not met, narrow supported scenarios, require more human review, or withhold the unreliable component. Pin evaluation fixtures/rubrics and compare changes before promoting any new provider/model/prompt. Keep cost and latency measurements alongside quality.
