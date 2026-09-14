# Olano Sales Studio

A working, private MVP for insurance sales teams: manage leads, prepare a meeting, practise or record a conversation, review the transcript, and follow up with context.

The interface uses Olano's orange, flat surfaces, and a responsive desktop/mobile layout. The initial workspace includes clearly labelled fictional examples that can be removed in Settings.

## What works now

- ChatGPT sign-in and private workspaces; manager/adviser permissions enforced by the server.
- Persistent leads and customers, contact preferences, financial profile fields, meeting dates, and linked conversation history.
- Personalised **guided** meeting outlines, editable slides, private speaking notes, review status, presentation view, and print/PDF export.
- Camera/microphone recording and file uploads, linked to a lead and presentation; private playback with seeking, interrupted-upload retry, session notes, and deletion.
- Transcript editing and a transparent **checklist rating**, suggestions, optional timed annotations when transcript segments exist, and manager feedback.
- Follow-up tasks, editable message drafts, screenshot evidence, manual sent/completion logging, and do-not-contact enforcement.
- Team activity and practice history, with example, checklist, and AI scores distinguished.
- Optional server-side OpenAI integration for transcription, richer meeting outlines, and transcript coaching. These actions become available when the workspace connection is configured.

## Deliberate prototype limits

Automatic AI is **not connected by default**. The included reports labelled Example are fictional; a new checklist review uses phrase checks, not AI. Neither form of review analyses faces or infers emotions. No insurance quotes, suitability decisions, or claims of policy accuracy are generated.

Recording is foreground-only, limited to 20 minutes in the capture UI. Keep the page open while recording and uploading. Files are limited to 100MB (120MB combined video/audio server limit). Provider transcription accepts at most 12MB of the audio or uploaded file. Screenshots are stored as evidence; paste their relevant text for drafting. Native mobile apps, background recording, automatic WhatsApp/email sending, payments, and renewals are later work.

The hosted site starts owner-private. An app invitation does not grant access through the ChatGPT Site's outer sharing controls. See [the implementation guide](docs/10-mvp-implementation.md) before a team pilot.

## Stack

React 19 + TypeScript, Vinext (Next.js App Router API on Vite), shadcn/ui, Tailwind CSS, Cloudflare D1 (managed SQLite), Drizzle migrations, and private R2 media storage. ChatGPT Sites provides the hosting and authenticated identity boundary. This is a smaller implementation than the long-term architecture in the original planning documents.

## Development

Use Node 22.13+ and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

The project uses the Sites/Vinext starter and its build scripts. `pnpm dev` runs the framework locally; real authenticated requests require the supported Sites identity boundary. Do not add a production authentication bypass to simplify local testing. The API tests use a test-only adapter for D1, R2, and authenticated headers.

Change `db/schema.ts`, then run `pnpm db:generate` to generate schema migrations. The deployment package stages the checked-in `drizzle` migrations; the application never creates tables at request time. All runtime data stays outside Git.

For ChatGPT Sites, use the Sites build/package/publish workflow. Preserve `.openai/hosting.json` to update the same site. The SQLite and R2 binding names are `DB` and `BUCKET`. Optional secrets are `OPENAI_API_KEY` and `OPENAI_MODEL`; never commit credentials. Read the implementation guide for configuration and validation boundaries.

## Documentation

- [MVP implementation, operation, and next steps](docs/10-mvp-implementation.md) — current working scope.
- [Product specification](docs/01-product-specification.md)
- [UX and interface plan](docs/02-ux-and-interface.md)
- [Long-term technical architecture](docs/03-technical-architecture.md)
- [Long-term data model](docs/04-data-model.md)
- [AI and recording plan](docs/05-ai-and-recording.md)
- [Security and privacy plan](docs/06-security-and-privacy.md)
- [Phases and delivery backlog](docs/07-delivery-plan.md)
- [Architecture decisions](docs/08-architecture-decisions.md)
- [Sources and open decisions](docs/09-sources-and-open-decisions.md)

Documents 01–09 remain the full product plan. They describe future capabilities as well as MVP work; they are not a claim that those capabilities are already implemented.
