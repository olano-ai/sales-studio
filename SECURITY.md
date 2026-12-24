# Security

Sales Studio is an early prototype. Only the latest commit on `main` is
supported; fixes are not backported.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately in one of two ways:

1. Open a private report from the repository's
   [Security tab](https://github.com/olano-ai/sales-studio/security/advisories/new)
   ("Report a vulnerability").
2. Email **support@olano.ai** with the affected commit, the steps to reproduce
   and the impact you expect.

We acknowledge every report, keep you informed while we work on it, and credit
you in the fix if you want that. Never include real customer data, recordings or
credentials in a report; a description and a synthetic reproduction are enough.

## How the application decides who you are

Read this before deploying the application anywhere.

Sales Studio has no sign-in of its own. It reads the signed-in person from
request headers that the hosting layer sets:

- `oai-authenticated-user-id`
- `oai-authenticated-user-email`
- `oai-authenticated-user-full-name`

The server trusts these headers completely. It was built for ChatGPT Sites,
which signs people in and adds the headers before a request reaches the
application.

**If you run the built Worker anywhere else, anyone who can reach it can send
those headers themselves and act as any user, in any workspace.** Do not expose
it directly to the internet. A deployment outside ChatGPT Sites needs a layer in
front of it that authenticates every request, removes any `oai-authenticated-user-*`
header the client sent, and then sets the headers from the identity it verified.

For local development the bundled Vite plugin does exactly that for one
simulated user, on loopback addresses only (`build/sites-vite-plugin.ts`). It
is not part of a production build.

## What the application enforces

- **Workspace isolation.** Every read and write is filtered by workspace in SQL.
  A record from another workspace answers "not available", the same as one that
  does not exist.
- **Roles.** Advisers see their own leads and the work linked to them. Managers
  see the whole workspace and manage product notes, members and settings. The
  server checks the role on every action; the interface only hides controls.
- **Request checks.** Changes are rejected when they come from another origin,
  exceed the size limits or fail schema validation. A stale revision cannot
  overwrite a newer one.
- **Uploads.** Recordings and screenshots are checked for an allowed type, a
  matching file signature and size limits. They are stored in a private bucket
  and served only through authenticated routes, never through public URLs.
- **Invitations.** Links carry a random token; only its hash is stored. A link is
  bound to the invited email address, expires after seven days and works once.
- **AI calls.** They are off unless a server-side key is configured.
  Transcription and coaching need both the recording permission and the AI
  permission on the session. Requests are limited to 30 a day per workspace, and
  the output is validated before it is saved.

`tests/mvp.test.mjs` runs the real route handlers and covers these boundaries.

## What you are responsible for when you deploy it

The application stores personal data: names, contact details, income and budget
figures, meeting recordings, transcripts and screenshots of conversations.

- Tell everyone in a recording that it is being made, and get the permission
  your jurisdiction and your organisation require. The consent box in the
  interface records that you said so; it does not check it.
- Decide how long recordings and records are kept, and delete them when that
  period ends. There is no retention job, export or account-removal flow yet.
- When the OpenAI connection is on, each AI action sends what it works on to
  OpenAI under your API account and its data terms: the recording for
  transcription, the transcript for coaching, the lead's profile for a meeting
  outline, and the lead's first name with the follow-up context for a draft.
- Keep `OPENAI_API_KEY` in the host's secret store or in a local `.dev.vars`
  file. Never commit it.
- Review who can open the site. Team membership inside the application and the
  hosting platform's own sharing settings are two separate gates.

[docs/06-security-and-privacy.md](docs/06-security-and-privacy.md) is the longer
plan, and [docs/10-mvp-implementation.md](docs/10-mvp-implementation.md) lists
what this version implements and what it does not. Neither is legal advice.

## Out of scope

- Vulnerabilities in ChatGPT Sites, Cloudflare or OpenAI themselves. Report
  those to the vendor.
- Problems that need an attacker to already control the host, its secrets or a
  signed-in manager account.
- A deployment that exposes the Worker without the identity layer described
  above.
