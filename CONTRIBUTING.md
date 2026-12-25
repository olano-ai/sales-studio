# Contributing

Thanks for your interest in Sales Studio. It is an early prototype, so bug
reports, documentation fixes and small focused pull requests are all welcome.
For anything larger, open an issue first so we can agree on the direction before
you spend time on it.

## Getting started

You need Node.js 22.16 or later. (`pnpm dev` runs on 22.13, but the tests and
the standalone server do not.) The pnpm version is pinned in `package.json`;
Corepack installs it for you.

```bash
git clone https://github.com/olano-ai/sales-studio.git
cd sales-studio
corepack enable
pnpm install --frozen-lockfile
pnpm db:migrate:local
pnpm dev
```

Open <http://localhost:5173> and choose **Sign in with ChatGPT**. Locally that
signs you in as a simulated user, `seedy@sites.test`; no account is needed and
nothing leaves your machine. The first sign-in creates a workspace with clearly
labelled fictional examples.

`pnpm db:migrate:local` creates the tables in the local database under
`.wrangler/`. Run it again after you add a migration. To start from an empty
database, stop the dev server, delete `.wrangler/` and run it again.

Cloudflare's Local Explorer, a browser for the local database and bucket at
`/cdn-cgi/local/explorer`, is switched off in `pnpm dev` and `pnpm start`
because it does not go through sign-in. Set `X_LOCAL_EXPLORER=true` on either
command (for example `X_LOCAL_EXPLORER=true pnpm dev`) when you want it.

The AI actions are optional. To try them, copy `.dev.vars.example` to
`.dev.vars`, add an OpenAI API key and restart `pnpm dev`.

### The standalone server

`pnpm dev` runs the hosted build. The standalone server, which has its own
accounts and stores everything in a directory, has its own commands:

```bash
pnpm dev:standalone
```

It serves <http://localhost:3000>, keeps its database and uploads in `./data`
(ignored by Git) and prints the setup code for the first account in the
terminal. Delete `./data` to start over. Migrations are applied at start, so
there is no migrate command for this build.

```bash
pnpm build:standalone
```

```bash
pnpm start:standalone
```

build and run the production server. Both builds write to `dist/`, so build
the one you are about to run. `vite.standalone.config.ts` is the whole
difference between them: it swaps the hosting bindings for
`standalone/bindings.ts` and leaves the host's identity headers out.

## Checks

Run these before you open a pull request. CI runs the same five, then builds
the standalone server and starts it once.

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

A change under `standalone/`, to sign-in, or to the Docker files also needs
`pnpm build:standalone` and a start of the result.

`pnpm format` rewrites files with Prettier.

`pnpm lint` runs ESLint. Fix what it reports in the code rather than switching
the rule off. Where a rule is genuinely wrong for one line, disable it for that
line only, with a one-line reason above it, and list the suppression in the
pull request.

## Project layout

| Path | Contents |
|---|---|
| `app/studio.tsx` | Workspace shell, overview, leads, forms and history |
| `app/preparation.tsx` | Guided outline, slide editor, presentation and print |
| `app/recording.tsx` | Capture, upload, transcript, reviews and manager comments |
| `app/followups.tsx` | Follow-up tasks, context, evidence and drafts |
| `app/team-settings.tsx` | Progress, members, product notes and settings |
| `app/api/studio/route.ts` | Validated workspace reads and changes |
| `app/api/media/[id]/route.ts` | Chunked recording upload and range playback |
| `app/api/evidence/[id]/route.ts` | Private screenshot upload and read |
| `app/api/ai/route.ts` | Optional OpenAI calls, limits, consent and validation |
| `app/api/account/route.ts` | Standalone only: setup, sign-in, registration, passwords |
| `app/api/health/route.ts` | Whether the database answers, for the start script and Docker |
| `app/account-gate.tsx` | Standalone only: the setup, sign-in, join and new-password screens |
| `lib/server.ts` | Identity, workspace access, record ownership, audit |
| `lib/identity.ts`, `lib/accounts.ts` | Who the request is from, in either build; the accounts contract |
| `standalone/` | SQLite and disk storage, the accounts, the start and admin commands |
| `Dockerfile`, `compose*.yaml`, `.env.example` | The standalone server as a container |
| `lib/coaching.ts` | Guided preparation, the checklist review, the follow-up template |
| `db/schema.ts`, `drizzle/` | Database schema and checked-in migrations |
| `tests/mvp.test.mjs` | The real route handlers run against SQLite |
| `tests/standalone.test.mjs` | The standalone storage, accounts and routes, on a real SQLite file and folder |
| `components/ui/`, `vendor/` | shadcn/ui, vendored as published. Do not edit by hand |
| `build/`, `scripts/` | Hosting plugin and starter scripts from the Sites tooling |
| `docs/` | The product plan (01 to 09) and what this version implements (10) |

## Rules that keep the project safe

- **No real personal data, anywhere.** Not in issues, pull requests, tests,
  fixtures, screenshots or example data. Example people are fictional and
  labelled as examples in the interface.
- **No authentication bypass.** The hosted build trusts the identity headers
  its host sets, and the standalone server trusts its own session cookie and
  nothing else (see [SECURITY.md](SECURITY.md)). Do not add a flag,
  environment variable or code path that skips either check, even "for local
  testing", and do not make the choice between them a run-time setting: it is
  fixed at build time so that a standalone server cannot be talked into
  believing a header. The tests have their own adapter for it.
- **The server decides access.** Every route must check the workspace and the
  role itself. Hiding a control in the interface is not a permission check.
- **Be honest about what is measured.** The checklist review matches phrases; it
  is not AI and not a measure of sales ability. Do not add scoring of faces,
  emotions, buying intent or employee suitability, and do not generate prices,
  product claims or recommendations that no person has checked.
- **Nothing is sent on a person's behalf.** Drafts are for a human to review and
  send. Outreach must keep respecting the do-not-contact setting.
- **Schema changes go through migrations.** Edit `db/schema.ts`, run
  `pnpm db:generate`, and commit the generated files in `drizzle/`. The
  application never creates tables at request time.
- **Never commit credentials.** Keys live in the host's secret store or in a
  local `.dev.vars` file, which Git ignores.

## Tests

`pnpm test` runs the real route handlers against an in-memory SQLite database
built from the checked-in migrations. Only the hosting boundary is replaced:
the identity headers, the D1 API and the R2 bucket.

`tests/standalone.test.mjs` replaces less: it runs the same handlers on the
standalone server's own storage and accounts, with a real SQLite file and a
real folder in a temporary directory. A change to sign-in, sessions,
invitations or password links needs a test there that would fail without it.

A change to a route, a permission or a limit needs a test that would fail
without it. Changes to isolation between workspaces or between advisers always
need one.

## Dependencies

- **The build toolchain is pinned.** `vinext`, `@vitejs/plugin-rsc`,
  `wrangler`, `@cloudflare/vite-plugin` and `@cloudflare/workers-types` are
  pinned to exact versions, because they produce the Worker that Sites runs,
  and `vinext` builds the standalone server too. They are ahead of the ChatGPT
  Sites starter, which still ships `vinext` 1.0.0-beta.5, `wrangler` 4.92.0 and
  `@cloudflare/vite-plugin` 1.37.1. An upgrade has to pass the checks above for
  both builds; CI builds both and starts the standalone server. Nothing in CI
  publishes to Sites, so do a test publish there before you rely on a new
  toolchain on that host. `vite.config.ts` states the Worker's
  `compatibility_date`, so a tooling upgrade does not move it by accident.
- **React and the framework move together.** `vinext` requires a matching
  `react`, `react-dom` and `react-server-dom-webpack`, and `next` goes with
  `eslint-config-next`. Dependabot keeps them in one `framework` group in
  `.github/dependabot.yml` for that reason. Version 2 of
  `@cloudflare/vite-plugin` is ignored there: it replaces the Wrangler
  configuration and the build output this project and its host read, so it
  needs a planned migration.
- **New releases wait seven days.** `minimumReleaseAge` in
  `pnpm-workspace.yaml` makes pnpm refuse a version published less than a week
  ago, including one that is already in the lockfile. Pick an older version
  instead of lowering it. Dependabot waits the same seven days.
- **Security patches under a pinned package go in `overrides`** in
  `pnpm-workspace.yaml`, with the reason next to them. Remove an entry once the
  parent package depends on a fixed version itself (`pnpm why <package>` shows
  whether it still does anything).
- **After any dependency change** run the five checks, `pnpm audit`, and
  `pnpm licenses list`, and start the app once (`pnpm dev`): the tests replace
  the hosting boundary, so they cannot tell you that the local D1 and R2
  emulation still works. Update the review date in `THIRD_PARTY_NOTICES.md` if
  the set of licences changed.

As of 2026-12-24 `pnpm audit` and `pnpm audit --prod` both report nothing.

## Pull requests

- Keep a pull request to one change, and say what you verified and how.
- Update `README.md` and `docs/10-mvp-implementation.md` when behaviour, limits
  or configuration change. Documents 01 to 09 are the long-term plan; change
  them only when the plan itself changes.
- Interface changes should be checked at a desktop width and a phone width.
- By opening a pull request you confirm that you have the right to contribute
  the code and that it is offered under the [MIT License](LICENSE).

## Reporting bugs and security problems

Use the issue templates for bugs and ideas. Report security problems privately,
as described in [SECURITY.md](SECURITY.md).

Everyone taking part is expected to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).
