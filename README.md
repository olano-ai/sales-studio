<div align="center">

<a href="#quick-start">
  <img src="docs/assets/hero.webp" alt="Olano Sales Studio. Prepare. Practise. Follow up. The overview page in a browser window, and a lead's profile on a phone." width="100%">
</a>

# Olano Sales Studio

**Prepare the meeting. Practise the pitch. Follow up with context.**

The open-source, self-hosted workspace that helps a sales team get better at
conversations, and keep track of them. For any team that sells by talking to
people: property, lending, software, services, or a sales department in any
industry.

[![CI](https://github.com/olano-ai/sales-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/olano-ai/sales-studio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f6f4f.svg)](LICENSE)
[![Self-hosted: Docker or Node.js](https://img.shields.io/badge/self--hosted-Docker%20%7C%20Node.js-2b6cb0.svg)](docs/self-hosting.md)
[![Database: SQLite](https://img.shields.io/badge/database-SQLite-003b57.svg?logo=sqlite&logoColor=white)](docs/self-hosting.md)
[![TypeScript: strict](https://img.shields.io/badge/TypeScript-strict-3178c6.svg?logo=typescript&logoColor=white)](tsconfig.json)
[![AI: optional](https://img.shields.io/badge/AI-optional-6e746a.svg)](#ai-is-optional)
[![GitHub stars](https://img.shields.io/github/stars/olano-ai/sales-studio?style=flat&color=2b6cb0)](https://github.com/olano-ai/sales-studio/stargazers)
[![Clones](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Folano-ai%2Folano%2Fstats%2Fsales-studio%2Fbadges%2Fclones.json&color=2b6cb0&labelColor=555555)](#clones)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-92a376.svg)](CONTRIBUTING.md)

[Quick start](#quick-start) ·
[See it in action](#see-it-in-action) ·
[Features](#features) ·
[Self-hosting guide](docs/self-hosting.md) ·
[Contributing](CONTRIBUTING.md)

</div>

> [!NOTE]
> **Early prototype.** It works end to end and has tests, but it has not been
> through a security audit or a production pilot. Read
> [SECURITY.md](SECURITY.md) before you put real customer data in it.

## See it in action

<p align="center">
  <img src="docs/assets/demo.gif" alt="A 36-second walkthrough: open a lead, turn what you know into a meeting outline, review and present it, read the checklist review of a practice session, draft a follow-up, and look at the team's progress." width="100%">
</p>

<p align="center">
  <sub>One pass through the whole loop, recorded on a self-hosted server with the
  fictional examples that ship with it.
  <a href="docs/assets/demo.mp4">Get it as an MP4</a> (1.3 MB).</sub>
</p>

## Why Sales Studio

<table>
<tr>
<td width="50%" valign="top">

### One loop, not five tools

Lead, preparation, practice, review and follow-up live in one place and link
to each other, so the context from one step is there for the next.

</td>
<td width="50%" valign="top">

### Yours to run

One Node.js process, one SQLite file, one folder of uploads. Install it with
Docker in four commands and keep your customers' data on your own server.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### AI is optional

Guided outlines, the checklist review and follow-up templates need no key.
Add an OpenAI API key on the server for transcription, richer outlines,
transcript coaching and follow-up drafts.

</td>
<td width="50%" valign="top">

### Honest about what it is

No face analysis, no emotion scores, no messages sent for you. The checklist
rating matches phrases in the transcript and says so: a coaching aid, not a
measure of ability.

</td>
</tr>
</table>

```mermaid
flowchart LR
    L["Lead<br/>what matters to them"] --> P["Prepare<br/>outline, slides, notes"]
    P --> R["Practise<br/>record or upload"]
    R --> V["Review<br/>transcript and checklist"]
    V --> F["Follow up<br/>context and a draft"]
    F -. next conversation .-> L
```

## Features

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/lead.webp" alt="A lead's profile opened over the list of leads: company, budget, last contact, next meeting, what matters to them, what they use today, who else is involved, and buttons to prepare a meeting, record a session or plan a follow-up." width="100%">

**Leads and customers**

Profiles, priorities, contact preferences, stages, meeting dates and search,
with one linked history per person. A confirmed sale moves a lead to Customers
without losing that history.

</td>
<td width="50%" valign="top">
<img src="docs/assets/prepare.webp" alt="Meeting preparation: the first slide of an outline prepared for a lead, private speaking notes, the review checkbox, and buttons to print or present." width="100%">

**Meeting preparation**

A guided outline built from what you actually know about the lead: editable
slides, private speaking notes, a review step, a presentation view, and print
or PDF export.

</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/review.webp" alt="A practice session: the transcript on the left and the coaching review on the right, with a score, five checklist items, what to keep doing and what to try next." width="100%">

**Practice and review**

Record with the camera and microphone or upload a file, linked to a lead and a
presentation, with private playback. Edit the transcript, then get a
transparent checklist rating with suggestions. Managers can leave feedback on
the same session.

</td>
<td width="50%" valign="top">
<img src="docs/assets/follow-ups.webp" alt="Follow-ups: three tasks on the left, and on the right what the customer said, a drafted message, and buttons to copy the draft or log it as sent." width="100%">

**Follow-ups**

Tasks with dates, the context you want to remember, screenshot evidence,
editable message drafts, and a manual sent log that respects a do-not-contact
setting. Nothing is sent for you.

</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/assets/team.webp" alt="Team and progress: open opportunities, follow-ups due, practice sessions, customer meetings, and a chart of practice scores over time." width="100%">

**Team and progress**

Activity and practice history per adviser, with example, checklist and AI
scores kept visibly apart.

</td>
<td width="50%" valign="top">
<img src="docs/assets/settings.webp" alt="Workspace settings: your account with change password and sign out, and the team members with their roles and an invite button." width="100%">

**Workspaces, roles and sign-in**

Built-in accounts on your own server. Managers see the whole workspace,
advisers see their own leads and work, and the server enforces both.
Invitations are bound to an email address, expire, and work once.

</td>
</tr>
</table>

It works on a phone as well:

<p align="center">
  <img src="docs/assets/phone-overview.webp" alt="The overview page on a phone" width="30%">
  &nbsp;
  <img src="docs/assets/phone-lead.webp" alt="A lead's profile on a phone" width="30%">
  &nbsp;
  <img src="docs/assets/phone-follow-ups.webp" alt="The follow-ups list on a phone" width="30%">
</p>

The people in these images are fictional examples that ship with the
application and are labelled as examples in the interface.

### AI is optional

With an OpenAI API key configured on the server you also get transcription,
richer meeting outlines, transcript coaching and follow-up drafts. Text actions
default to `gpt-6-luna` (change it with `OPENAI_MODEL`), transcription uses
`gpt-transcribe`, calls are billed to your OpenAI account, and the server allows
at most 30 AI requests per workspace per day. Without a key, everything else
still works.

`gpt-transcribe` returns text without times, so a review of an AI transcript has
no timed moments to jump to. A review
of the browser's live captions does, until you edit the text.

Docker Compose also passes in an `OPENAI_API_KEY` that is already set in your
terminal. Workspace settings says "AI connected" when a key is in use and
"Guided tools ready" when none is.

## Quick start

Sales Studio installs on any Linux server as one Node.js process with a SQLite
file and a folder of uploads, and signs people in with its own email and
password accounts. With Docker:

```bash
git clone https://github.com/olano-ai/sales-studio.git
cd sales-studio
docker compose up -d --build
docker compose logs sales-studio
```

Open `http://<server address>:3000` and create the first account with the setup
code from the log. That account owns the workspace; everyone else joins through
an invitation link.

| You want | Do this |
| --- | --- |
| HTTPS on your own domain | Use `compose.https.yaml`, which puts [Caddy](https://caddyserver.com) in front: [Install with Docker and HTTPS](docs/self-hosting.md#install-with-docker-and-https) |
| No Docker | Node.js 22.16 or later: [Install without Docker](docs/self-hosting.md#install-without-docker) |
| To try it on your own machine | `pnpm dev:standalone`: [Develop it locally](#develop-it-locally) |
| Backups, upgrades, a lost password | [The self-hosting guide](docs/self-hosting.md) |

In our test the server used about 90 MB of memory with a small workspace. It
was tested on x86-64. Use HTTPS for anything beyond a private network.

## What it deliberately does not do

- It does not analyse faces, infer emotions, predict buying intent, or score
  people for employment decisions.
- It does not produce price quotes, product claims, or advice on what a customer
  should buy.
- It does not send anything on a person's behalf. Drafts are for a human to
  review and send.
- The checklist rating matches phrases. It is a coaching aid, not AI and not a
  measure of ability.

It is not tied to one industry. The lead profile, the guided outline, the
checklist and the examples that ship with it are deliberately general. Money is
shown in Singapore dollars.

Limits worth knowing before you try it:

- Recording needs HTTPS or `localhost`, because browsers do not give a page on a
  plain `http://` address the camera or microphone. Uploading a file works
  either way. The Copy buttons need the same; select the text instead.
- Recording runs in the foreground only and stops at 20 minutes. Keep the page
  open while you record and upload.
- Uploads are limited to 100 MB per file (120 MB for video and audio together).
  Transcription accepts at most 12 MB: the microphone track of a recording made
  in the app, or the whole file if you uploaded one.
- Practice sessions and meetings can be deleted. Leads, follow-ups, outlines and
  product notes cannot be yet, and there is no data export.
- A workspace read returns every record the person may see. That suits a small
  pilot, not a large CRM.
- There are no native mobile apps, no background recording, no calendar or
  messaging integrations, and no payments.

[docs/10-mvp-implementation.md](docs/10-mvp-implementation.md) is the detailed
account of what this version implements and what it leaves out.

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

> [!WARNING]
> That is safe only when every request reaches the application through a host
> that removes those headers from incoming requests and sets them itself. **If
> you expose the built Worker directly to the internet, anyone can send those
> headers and act as any user.** Do not do that. To run Sales Studio somewhere
> other than Sites, use the standalone server.

The development server (`pnpm dev`) strips those headers from browser requests
and supplies the simulated user on your own machine only. The production preview
(`pnpm start`) has no sign-in at all, so it is useful for checking that the
build boots and little else.

<details>
<summary><b>ChatGPT Sites, and the Worker on your own Cloudflare account</b></summary>

### ChatGPT Sites

The project is built on the ChatGPT Sites starter, and Sites is the host the
hosted build was developed on. Sites provides the hosting, the SQLite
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

</details>

## Develop it locally

You need Node.js 22.13 or later (22.16 for the tests and the standalone server).
The pnpm version is pinned in `package.json`, and Corepack (shipped with Node.js 22)
installs it for you.

```bash
git clone https://github.com/olano-ai/sales-studio.git
cd sales-studio
corepack enable
pnpm install --frozen-lockfile
```

Then pick the build you want to work on.

**The standalone server**, the one you would install on a Linux machine:

```bash
pnpm dev:standalone
```

It serves <http://localhost:3000>, keeps its data in `./data`, and prints the
setup code for the first account in the terminal. `pnpm build:standalone` and
`pnpm start:standalone` build and run the production server.

**The hosted build**, with a simulated sign-in:

```bash
pnpm db:migrate:local
pnpm dev
```

Open <http://localhost:5173> and choose **Sign in with ChatGPT**. On your own
machine that signs you in as a simulated user (`seedy@sites.test`). No account
is needed and nothing leaves your machine. `pnpm db:migrate:local` creates the
tables in a local SQLite database under `.wrangler/`. Run it again whenever a
migration is added. To start over, stop the dev server and delete `.wrangler/`.

Either way, the first sign-in creates a workspace filled with labelled fictional
examples, which you can remove in Workspace settings.

To try the AI actions in the hosted build, copy `.dev.vars.example` to
`.dev.vars`, put an OpenAI API key in it and restart `pnpm dev`. The file is
ignored by Git. The standalone server reads `OPENAI_API_KEY` from its
environment; [the settings](docs/self-hosting.md#settings) are in the guide.

### Checks

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm build:standalone
```

`pnpm test` runs the real route handlers against SQLite databases built from
the checked-in migrations, for both builds. CI runs all of these on every pull
request, then starts the standalone server and checks that it refuses forged
identity headers.

## How it is built

[![React 19](https://img.shields.io/badge/React-19-20232a.svg?logo=react&logoColor=61dafb)](https://react.dev)
[![Vinext](https://img.shields.io/badge/Vinext-Next.js%20API%20on%20Vite-646cff.svg?logo=vite&logoColor=white)](https://github.com/cloudflare/vinext)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%20CSS-4-0ea5e9.svg?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-components-111111.svg?logo=shadcnui&logoColor=white)](https://ui.shadcn.com)
[![Drizzle](https://img.shields.io/badge/Drizzle-migrations-1f2420.svg?logo=drizzle&logoColor=c5f74f)](https://orm.drizzle.team)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite%20or%20D1-003b57.svg?logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![Docker](https://img.shields.io/badge/Docker-image%20and%20compose-2496ed.svg?logo=docker&logoColor=white)](Dockerfile)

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

## Not built yet

These are gaps we know about, not promises. If one of them matters to you, open
an issue or a pull request.

- Email delivery for invitations and password links (today you pass the link
  on yourself).
- Single sign-on and two-step sign-in for the standalone server.
- Removing a member together with their records.
- Deleting a lead, follow-up, outline or product note, and exporting data.
- Paging for large workspaces.
- Calendar and messaging integrations.
- More than one workspace per standalone server.
- Testing on arm64 servers.

Issues are labelled by area. The ones that are ready to pick up are marked
[good first issue](https://github.com/olano-ai/sales-studio/labels/good%20first%20issue)
or [help wanted](https://github.com/olano-ai/sales-studio/labels/help%20wanted),
and larger ideas under consideration are marked
[roadmap](https://github.com/olano-ai/sales-studio/labels/roadmap).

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

## Security and privacy

This software stores personal data about leads and, if you use recording, audio
and video of real people. If you run it for a team, you are responsible for
recording consent, retention, access, and the law that applies where you work.
The application gives you some of the controls (consent checkboxes, deleting
a recorded session, do-not-contact, roles) but it does not make a deployment
compliant on its own.

[SECURITY.md](SECURITY.md) explains how to report a vulnerability privately,
what the application enforces, and what is left to the person deploying it.

## Star history

[![Star history chart](https://api.star-history.com/svg?repos=olano-ai/sales-studio&type=Date)](https://star-history.com/#olano-ai/sales-studio&Date)

## Clones

<img src="https://raw.githubusercontent.com/olano-ai/olano/stats/sales-studio/charts/traffic.svg" alt="Cumulative clones for olano-ai/sales-studio since the first recorded day">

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

<div align="center">
<br>

**If Sales Studio is useful to you, a star helps other teams find it.**

<sub>Built by <a href="https://olano.ai">Olano</a>.</sub>

</div>
