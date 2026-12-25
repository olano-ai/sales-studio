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

Read this before deploying the application anywhere. There are two builds, and
they answer this question differently. Which one you have is fixed at build
time.

### The standalone server

Built with `pnpm build:standalone` or the `Dockerfile`; see
[docs/self-hosting.md](docs/self-hosting.md). It signs people in itself.

- **Accounts.** An email address and a password of at least 12 characters.
  Passwords are stored as salted scrypt hashes (N=32768, r=8, p=3), never in
  readable form.
- **Sessions.** Signing in sets a random token in a cookie that scripts cannot
  read (`HttpOnly`, `SameSite=Lax`, and `Secure` when the configured address
  is HTTPS). The database stores only a hash of the token. A session ends
  after 30 days without use, after 90 days in any case, on sign-out, and when
  the password is changed or reset from elsewhere.
- **The first account** can be created only with the setup code that the
  server prints in its own log, so reaching a new server first is not enough.
  It can be created once.
- **Every other account** is created through an invitation link from a
  manager. There is no open sign-up.
- **Guessing.** Ten wrong passwords for an address pause sign-in for that
  address for 15 minutes. The answer to a wrong password is the same whether
  or not the address has an account.
- **Password links.** There is no email. The workspace owner, or whoever
  operates the server from its command line, makes a one-time link that
  expires in 24 hours and passes it on. The owner can also remove a
  teammate's access, which ends their sessions and stops them signing in.
- **The identity headers below are ignored.** The code that reads them is not
  part of this build.

What this build does not have: two-step sign-in, single sign-on, email
verification, and a lockout that survives a restart (the count of wrong
passwords is kept in memory).

### The hosted build

Built with `pnpm build` for ChatGPT Sites. It has no sign-in of its own. It
reads the signed-in person from request headers that the hosting layer sets:

- `oai-authenticated-user-id`
- `oai-authenticated-user-email`
- `oai-authenticated-user-full-name`

The server trusts these headers completely. Sites signs people in and adds the
headers before a request reaches the application.

**If you run the built Worker anywhere else, anyone who can reach it can send
those headers themselves and act as any user, in any workspace.** Do not expose
it directly to the internet. To run Sales Studio outside ChatGPT Sites, use the
standalone server. A Worker deployment elsewhere needs a layer in front of it
that authenticates every request, removes any `oai-authenticated-user-*` header
the client sent, and then sets the headers from the identity it verified.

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
`tests/standalone.test.mjs` does the same for the standalone server's storage
and accounts.

## What you are responsible for when you deploy it

The application stores personal data: names, contact details, budget figures,
notes about what people told you, meeting recordings, transcripts and
screenshots of conversations.

- Tell everyone in a recording that it is being made, and get the permission
  your jurisdiction and your organisation require. The consent box in the
  interface records that you said so; it does not check it.
- Decide how long recordings and records are kept, and delete them when that
  period ends. In the application you can delete a session with its recording
  and transcript, but not a lead, follow-up, outline or product note. There is
  no retention job or data export yet, and removing a person's access keeps
  their records.
- When the OpenAI connection is on, each AI action sends what it works on to
  OpenAI under your API account and its data terms: the recording for
  transcription, the transcript for coaching, the lead's profile, the meeting
  goal and any selected product notes for a meeting outline, and the lead's
  first name with the follow-up's title and context for a draft.
- Keep `OPENAI_API_KEY` in the host's secret store, in the server's `.env`
  file, or in a local `.dev.vars` file. Never commit it.
- On ChatGPT Sites, review who can open the site. Team membership inside the
  application and the hosting platform's own sharing settings are two separate
  gates.

On a standalone server you are also the host:

- Serve it over HTTPS for anything beyond a private network, and set
  `SALES_STUDIO_URL`. Over plain HTTP, passwords and session cookies can be
  read by anyone on the path.
- Whoever can read the data directory can read every record, recording and
  password hash, and whoever can run the admin command can sign in as anyone.
  Restrict access to the server, and protect backups the same way.
- Remove a person's access in Settings when they leave. Nothing does it for
  you.
- Keep the server, Docker and Node.js updated, and pull new versions of Sales
  Studio yourself.

[docs/06-security-and-privacy.md](docs/06-security-and-privacy.md) is the longer
plan, and [docs/10-mvp-implementation.md](docs/10-mvp-implementation.md) lists
what this version implements and what it does not. Neither is legal advice.

## Out of scope

- Vulnerabilities in ChatGPT Sites, Cloudflare or OpenAI themselves. Report
  those to the vendor.
- Problems that need an attacker to already control the host, its secrets or a
  signed-in manager account.
- A deployment that exposes the hosted Worker without the identity layer
  described above.
- A standalone server reached over plain HTTP across an untrusted network.
