# Olano Sales Studio

[![CI](https://github.com/olano-ai/sales-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/olano-ai/sales-studio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A small workspace that helps a sales team get better at conversations and keep
track of them: manage leads, prepare a meeting, practise or record the
conversation, review the transcript, and follow up with context.

It was built first for insurance advisers, so the example data and wording lean
that way, but nothing in the loop is specific to one industry.

> **Status: early prototype.** It works end to end and has tests, but it has
> not been through a security audit or a production pilot. Read
> [SECURITY.md](SECURITY.md) before you put real customer data in it.

<p align="center">
  <img src="docs/assets/overview.png" alt="The overview page: open leads, follow-ups to make, practice sessions, and shortcuts to prepare a meeting or start practising" width="820">
</p>

| Practice and meetings | Follow-ups |
| --- | --- |
| <img src="docs/assets/practice.png" alt="The practice page: session setup, consent checkboxes and the recording area" width="400"> | <img src="docs/assets/follow-ups.png" alt="The follow-ups page: a list of tasks due and the panel for reviewing context and drafting a message" width="400"> |

The people in these screenshots are fictional examples that ship with the
application and are labelled as examples in the interface.

## What it does

- **Leads and customers.** Profiles, contact preferences, stages, meeting
  dates, search, and one linked history per person. A confirmed sale moves a
  lead to Customers without losing that history.
- **Meeting preparation.** A guided outline built from what you actually know
  about the lead, editable slides, private speaking notes, a review step, a
  presentation view, and print or PDF export.
- **Practice and meetings.** Record with the camera and microphone or upload a
  file, linked to a lead and a presentation. Private playback with seeking,
  retry for interrupted uploads, session notes, and deletion.
- **Review.** Edit the transcript, then get a transparent checklist rating with
  suggestions. Managers can leave feedback on the same session.
- **Follow-ups.** Tasks with dates, the context you want to remember,
  screenshot evidence, editable message drafts, and a manual sent log that
  respects a do-not-contact setting.
- **Team and progress.** Activity and practice history per adviser, with
  example, checklist and AI scores kept visibly apart.
- **Workspaces and roles.** Each workspace is private. Managers see the whole
  workspace, advisers see their own leads and work, and the server enforces
  both. Invitations are bound to an email address, expire, and work once.
- **Optional AI.** With an OpenAI API key configured on the server:
  transcription, richer meeting outlines, transcript coaching, and follow-up
  drafts. Without a key, everything else still works.

## What it deliberately does not do

- It does not analyse faces, infer emotions, predict buying intent, or score
  people for employment decisions.
- It does not produce insurance quotes, coverage claims, or suitability advice.
- It does not send anything on a person's behalf. Drafts are for a human to
  review and send.
- The checklist rating matches phrases. It is a coaching aid, not AI and not a
  measure of ability.

Limits worth knowing before you try it:

- Recording runs in the foreground only and stops at 20 minutes. Keep the page
  open while you record and upload.
- Uploads are limited to 100 MB per file (120 MB for video and audio together).
  Transcription accepts at most 12 MB of audio.
- A workspace read returns every record the person may see. That suits a small
  pilot, not a large CRM.
- There are no native mobile apps, no background recording, no calendar or
  messaging integrations, and no payments.

[docs/10-mvp-implementation.md](docs/10-mvp-implementation.md) is the detailed
account of what this version implements and what it leaves out.

## Run it on your own server

Sales Studio installs on any Linux server as one Node.js process with a SQLite
file and a folder of uploads, and signs people in with its own email and
password accounts. With Docker:

```bash
git clone https://github.com/olano-ai/sales-studio.git
```

```bash
cd sales-studio
```

```bash
docker compose up -d --build
```

```bash
docker compose logs sales-studio
```

Open `http://<server address>:3000` and create the first account with the setup
code from the log. That account owns the workspace; everyone else joins through
an invitation link.

[docs/self-hosting.md](docs/self-hosting.md) covers the rest: HTTPS with a
domain (`compose.https.yaml`), installing without Docker, the settings,
backups, upgrades, and what to do about a forgotten password. Use HTTPS for
anything beyond a private network.

## Develop it locally

You need Node.js 22.13 or later. The pnpm version is pinned in `package.json`,
and Corepack (shipped with Node.js 22) installs it for you.

```bash
git clone https://github.com/olano-ai/sales-studio.git
cd sales-studio
corepack enable
pnpm install --frozen-lockfile
pnpm db:migrate:local
pnpm dev
```

Open <http://localhost:5173> and choose **Sign in with ChatGPT**. On your own
machine that signs you in as a simulated user (`seedy@sites.test`). No account
is needed and nothing leaves your machine. The first sign-in creates a workspace
filled with labelled fictional examples, which you can remove in Workspace
settings.

`pnpm db:migrate:local` creates the tables in a local SQLite database under
`.wrangler/`. Run it again whenever a migration is added. To start over, stop
the dev server and delete `.wrangler/`.

### Optional: the AI actions

```bash
cp .dev.vars.example .dev.vars
```

Put an OpenAI API key in `.dev.vars` and restart `pnpm dev`. The file is ignored
by Git. Text actions default to `gpt-4.1-mini` (change it with `OPENAI_MODEL`)
and transcription uses `whisper-1`. Calls are billed to your OpenAI account, and
the server allows at most 30 AI requests per workspace per day.

### Checks

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` runs the real route handlers against SQLite databases built from
the checked-in migrations, for both builds.

To work on the standalone server instead of the hosted build:

```bash
pnpm dev:standalone
```

It serves <http://localhost:3000>, keeps its data in `./data`, and prints the
setup code for the first account in the terminal. `pnpm build:standalone` and
`pnpm start:standalone` build and run the production server.

## Two builds, two ways of signing in

The same code builds for two hosts. Which one you get is fixed when you build;
there is no switch to flip at run time.

| | Standalone server | ChatGPT Sites |
| --- | --- | --- |
| Build | `pnpm build:standalone` | `pnpm build` |
| Runs on | Node.js on your own server | A Cloudflare Worker on Sites |
| Database and files | A SQLite file and a folder | D1 and R2 |
| Sign-in | Its own email and password accounts | Done by the host, passed in request headers |

### The standalone server

It signs people in itself, and the code that reads the host's identity headers
is not in this build at all, so sending those headers does nothing.
[docs/self-hosting.md](docs/self-hosting.md) is the guide.

### The hosted build: how sign-in works, and why it matters

The hosted build has **no sign-in of its own**. It trusts three request headers
that its host sets after authenticating the person
(`oai-authenticated-user-id`, `oai-authenticated-user-email` and
`oai-authenticated-user-full-name`).

That is safe only when every request reaches the application through a host that
removes those headers from incoming requests and sets them itself. **If you
expose the built Worker directly to the internet, anyone can send those headers
and act as any user.** Do not do that. To run Sales Studio somewhere other than
Sites, use the standalone server.

The development server (`pnpm dev`) strips those headers from browser requests
and supplies the simulated user on your own machine only. The production preview
(`pnpm start`) has no sign-in at all, so it is useful for checking that the
build boots and little else.

### ChatGPT Sites

The project is built on the ChatGPT Sites starter, and Sites is the host it was
developed on and tested against. Sites provides the hosting, the SQLite
database, the object storage and the identity headers described above.

- `.openai/hosting.json` names the two bindings the code expects: `DB` (SQLite)
  and `BUCKET` (object storage).
- That file also contains a `project_id`, which points at Olano's own hosted
  project. **If you deploy your own copy, delete the `project_id` line first.**
  Sites adds a new one when it creates your project.
- The build copies the checked-in migrations in `drizzle/` into the deployment
  package so the host can apply them. The application never creates tables at
  request time.
- The optional secrets are `OPENAI_API_KEY` and `OPENAI_MODEL`. Set them in the
  host's secret store, never in the repository.
- A newly published site is private to its owner. Inviting someone inside Sales
  Studio does not give them access to the site itself; those are two separate
  gates, and both have to be opened for a teammate to get in.

See the [ChatGPT Sites documentation](https://learn.chatgpt.com/docs/sites) for
the publishing workflow itself.

### The Worker on your own Cloudflare account

The hosted build is a Cloudflare Worker that uses D1 and R2, so it can run on
your own Cloudflare account, but we have not done that and do not document it.
If you try, you must put an authenticating proxy in front of the Worker that
removes the three identity headers from every incoming request and sets them
from a verified session. Treat that proxy as part of the application's security
boundary. The standalone server is the supported way to run it yourself.

## Security and privacy

This software stores personal data about leads and, if you use recording, audio
and video of real people. If you run it for a team, you are responsible for
recording consent, retention, access, and the law that applies where you work.
The application gives you some of the controls (consent checkboxes, deletion,
do-not-contact, roles) but it does not make a deployment compliant on its own.

[SECURITY.md](SECURITY.md) explains how to report a vulnerability privately,
what the application enforces, and what is left to the person deploying it.

## How it is built

React 19 and TypeScript on [Vinext](https://github.com/cloudflare/vinext) (the
Next.js App Router API on Vite), [shadcn/ui](https://ui.shadcn.com) with
Tailwind CSS 4, and SQLite through Drizzle migrations. The hosted build uses
Cloudflare D1 and R2; the standalone server uses Node's built-in SQLite and a
folder on disk behind the same interfaces, with no extra dependencies.

| Path | Contents |
| --- | --- |
| `app/` | The pages and the API routes (`studio`, `media`, `evidence`, `ai`, `account`, `health`) |
| `lib/server.ts` | Identity, workspace access, record ownership, audit |
| `standalone/` | The standalone server: SQLite and disk storage, accounts, start and admin commands |
| `Dockerfile`, `compose*.yaml` | The standalone server as a container |
| `lib/coaching.ts` | Guided preparation, the checklist review, the follow-up template |
| `db/schema.ts`, `drizzle/` | Database schema and checked-in migrations |
| `tests/` | Route tests against SQLite, for the hosted and the standalone build |
| `components/ui/`, `vendor/` | shadcn/ui, vendored as published |
| `build/`, `scripts/` | Hosting plugin and starter scripts from the Sites tooling |

[CONTRIBUTING.md](CONTRIBUTING.md) has the longer version of this table.

## Documentation

- [Running it on your own server](docs/self-hosting.md): install, settings,
  accounts, backups and upgrades for the standalone server.
- [What this version implements](docs/10-mvp-implementation.md): the working
  scope, the data model, the exact AI boundaries, and the validation done.

The numbered documents below are the original product plan, written before the
code existed. They describe a larger product than this prototype, including
capabilities and an architecture that have not been built. Read them as design
background, not as a description of the software.

- [Product specification](docs/01-product-specification.md)
- [UX and interface plan](docs/02-ux-and-interface.md)
- [Long-term technical architecture](docs/03-technical-architecture.md)
- [Long-term data model](docs/04-data-model.md)
- [AI and recording plan](docs/05-ai-and-recording.md)
- [Security and privacy plan](docs/06-security-and-privacy.md)
- [Phases and delivery backlog](docs/07-delivery-plan.md)
- [Architecture decisions](docs/08-architecture-decisions.md)
- [Sources and open decisions](docs/09-sources-and-open-decisions.md)

## Contributing

Bug reports and small, focused pull requests are welcome. Start with
[CONTRIBUTING.md](CONTRIBUTING.md), and please follow the
[Code of Conduct](CODE_OF_CONDUCT.md). Never put real personal data in an issue,
a pull request, a test or a screenshot.

## License

[MIT](LICENSE). Third-party code that is vendored in this repository keeps its
own licence; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The licence covers the code. It does not grant a right to use the Olano name or
logo for your own product or service; the same file says more about that.
