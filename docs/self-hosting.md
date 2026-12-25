# Running Sales Studio on your own server

Sales Studio has a standalone build for a Linux server you run yourself. It is
one Node.js process that keeps everything in one directory: a SQLite database
file and a folder of uploaded recordings and screenshots. It signs people in
itself, with an email address and a password, so it needs no outside identity
service.

It is the same application as the hosted build described in the
[README](../README.md), with the same limits. Read
[SECURITY.md](../SECURITY.md) before you put real customer data in it: the
software is an early prototype and has not had a security audit.

## What you need

- A Linux server. Any distribution that runs Docker, or Node.js 22.16 or
  later, will do. It was tested on x86-64.
- For a server on the internet: a domain name that points at it, so that the
  connection can be encrypted. Passwords and customer data must not travel
  over plain HTTP outside a private network, and browsers only allow recording
  over HTTPS or on `localhost`.
- Very little else. In our test the server used about 90 MB of memory with a
  small workspace, and the Docker image is about 420 MB. Disk use is the
  recordings your team uploads, up to 120 MB per session.

## Install with Docker and HTTPS

This is the setup for a server on the internet. [Caddy](https://caddyserver.com)
answers on ports 80 and 443, obtains and renews a certificate for your domain,
and passes requests on to Sales Studio, which is not reachable from outside
directly.

1. Point the domain's DNS record at the server, and allow ports 80 and 443
   through its firewall.
2. Get the code and say which domain to use:

   ```bash
   git clone https://github.com/olano-ai/sales-studio.git
   ```

   ```bash
   cd sales-studio
   ```

   ```bash
   echo "SALES_STUDIO_DOMAIN=sales.example.com" > .env
   ```

3. Build and start it:

   ```bash
   docker compose -f compose.https.yaml up -d --build
   ```

4. Read the setup code from the log, then open `https://sales.example.com` and
   create the first account (see [The first account](#the-first-account)):

   ```bash
   docker compose -f compose.https.yaml logs sales-studio
   ```

## Install with Docker on a private network

`compose.yaml` runs Sales Studio alone and publishes it on port 3000 over plain
HTTP. Browsers allow recording over plain HTTP on `localhost` only, so from
any other computer you can upload a file but not record, and the Copy buttons
do nothing. Use it to try the
application, on a network you trust, or behind a
reverse proxy you already run (see
[Behind your own reverse proxy](#behind-your-own-reverse-proxy)).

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

Then open `http://<server address>:3000`.

Without Compose, the same thing is:

```bash
docker build -t sales-studio .
```

```bash
docker run -d --name sales-studio --restart unless-stopped -p 3000:3000 -v sales-studio-data:/data sales-studio
```

## Install without Docker

You need Node.js 22.16 or later. The pnpm version is pinned in `package.json`,
and Corepack, which ships with Node.js 22, installs it.

```bash
git clone https://github.com/olano-ai/sales-studio.git
```

```bash
cd sales-studio
```

```bash
corepack enable
```

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm build:standalone
```

```bash
SALES_STUDIO_DATA_DIR=/var/lib/sales-studio node standalone/start.mjs
```

The last command is the server. It needs `standalone/` and `dist/standalone/`
from the checkout and nothing else at run time; the build puts its own
`node_modules` inside `dist/standalone/`. The data directory must be writable
by the user that runs it.

To keep it running and start it at boot, a systemd unit along these lines
works. We have not tested this unit ourselves; adjust the paths and the user.

```ini
[Unit]
Description=Sales Studio
After=network.target

[Service]
User=sales-studio
WorkingDirectory=/opt/sales-studio
Environment=SALES_STUDIO_DATA_DIR=/var/lib/sales-studio
Environment=SALES_STUDIO_URL=https://sales.example.com
Environment=HOST=127.0.0.1
ExecStart=/usr/bin/node standalone/start.mjs
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

`HOST=127.0.0.1` keeps the server private to the machine, for a reverse proxy
on the same machine to reach.

## The first account

A new server has no accounts. Whoever opens it first sees a form to create
one, and that form asks for a **setup code** so that only the person who
installed the server can fill it in. Sales Studio prints the code in its log
each time it starts, until the first account exists:

```text
[sales-studio] No account exists yet. Open the site and create the first one with this setup code: ABCD-EFGH-JKLM-NPQR
```

The code changes at every start. To choose it yourself, set
`SALES_STUDIO_SETUP_CODE` before the first start.

The first account owns the workspace and is its manager. It starts with
labelled fictional examples, which you can remove in Workspace settings.

## Adding and removing people

There is no open sign-up. Nobody can create an account without an invitation.

- **Invite.** A manager opens Settings, chooses Invite, and enters the
  teammate's email address and role. Sales Studio shows a link. It sends no
  email itself, so you pass the link on. The link is tied to that email
  address, works once and expires after seven days. The teammate opens it and
  chooses their own password.
- **Forgotten password.** The workspace owner opens Settings and chooses Reset
  password next to the teammate. That makes a link, again for you to pass on,
  which works once and expires after 24 hours. Whoever holds it can sign in as
  that person, so send it privately.
- **Remove access.** The owner chooses Remove access next to a teammate, for
  example when they leave. They are signed out everywhere and can no longer
  sign in. Their leads, sessions and follow-ups stay in the workspace. Give
  access again makes a new password link if they come back.
- **Your own password.** Settings, Your account, Change password. Every other
  device signed in to your account is signed out.

Passwords need at least 12 characters. A sign-in lasts 30 days without use and
at most 90 days. Ten wrong passwords for one address pause sign-in for that
address for 15 minutes.

### If the owner is locked out

The owner has nobody to ask for a reset link, so the server has a command for
it. Run it where the data directory is:

```bash
docker compose exec sales-studio node standalone/admin.mjs reset-link owner@example.com
```

Without Docker:

```bash
SALES_STUDIO_DATA_DIR=/var/lib/sales-studio node standalone/admin.mjs reset-link owner@example.com
```

It prints a link that works once. The same tool lists the accounts
(`accounts`) and removes a person's access (`remove-access <email>`). Anyone
who can run it can sign in as anyone, which is one more reason to keep access
to the server itself restricted.

## Settings

All settings are environment variables. With Docker Compose, put them in a
`.env` file next to the compose file; [`.env.example`](../.env.example) lists
them.

| Variable | What it does | Default |
| --- | --- | --- |
| `SALES_STUDIO_URL` | The address people open, such as `https://sales.example.com`. Set it whenever the server is reached through a proxy or a domain. Invitation and password links use it, changes are accepted from this address only, and with an `https` address the sign-in cookie is sent over HTTPS only. | The address of each request |
| `SALES_STUDIO_DOMAIN` | `compose.https.yaml` only: the domain Caddy obtains a certificate for. It also sets `SALES_STUDIO_URL`. | Required by that file |
| `SALES_STUDIO_SETUP_CODE` | The code for creating the first account. At least 8 letters or digits. | A new random code at each start |
| `SALES_STUDIO_DATA_DIR` | Where the database and uploads are kept. | `./data`, or `/data` in the Docker image |
| `PORT`, `HOST` | What the server listens on. | `3000`, `0.0.0.0` |
| `SALES_STUDIO_PORT` | `compose.yaml` only: the port published on the server. `127.0.0.1:3000` keeps it private to the machine. | `3000` |
| `OPENAI_API_KEY` | Switches on the optional AI actions. Calls are billed to your OpenAI account. Docker Compose also picks up a key already set in the terminal you start it from; Workspace settings shows "AI connected" when one is in use. What each action sends to OpenAI is listed in [SECURITY.md](../SECURITY.md). | Off |
| `OPENAI_MODEL` | The model for the text actions. It has to accept OpenAI's `max_completion_tokens` setting and JSON output. Remove a line that sets `gpt-4.1-mini`, `gpt-4.1`, `gpt-4o` or `gpt-4o-mini`, which OpenAI retires on 14 January 2027. Transcription always uses `gpt-transcribe`. | `gpt-6-luna` |

After changing `.env`, run `docker compose up -d` again, with the same `-f`
file if you use one. `docker compose restart` keeps the old values. If an AI
action fails, the log says what OpenAI answered.

A wrong `SALES_STUDIO_URL` or a data directory that cannot be written to stops
the server at start, with the reason in the log.

## Behind your own reverse proxy

If nginx, Caddy, Traefik or a load balancer already terminates HTTPS for you:

- Set `SALES_STUDIO_URL` to the public address. Without it, sign-in fails
  behind a proxy, because the server sees requests arrive at a different
  address from the one in the browser.
- Publish Sales Studio to the proxy only, not to the internet
  (`SALES_STUDIO_PORT=127.0.0.1:3000`, or `HOST=127.0.0.1` without Docker).
- Allow request bodies of at least 5 MB. Recordings are uploaded in parts of
  up to 4 MB and screenshots are up to 5 MB. nginx allows 1 MB unless told
  otherwise:

  ```nginx
  server {
      server_name sales.example.com;
      client_max_body_size 8m;
      location / {
          proxy_pass http://127.0.0.1:3000;
      }
      # plus your listen and certificate lines
  }
  ```

Sales Studio does not read `X-Forwarded-*` headers. Once `SALES_STUDIO_URL`
is set it uses that address alone, so nothing a client sends can change which
address the server believes it has.

## Backups

Everything is in the data directory:

- `sales-studio.sqlite`: accounts, the workspace, every record and the audit
  trail.
- `files/`: recordings and screenshots.

The simplest safe backup is to stop the server, copy the directory and start
it again. Stopping folds the database's write-ahead log (the `-wal` and `-shm`
files) back into the one `.sqlite` file.

```bash
docker compose stop sales-studio
```

```bash
docker run --rm -v sales-studio_sales-studio-data:/data -v "$PWD":/backup debian:bookworm-slim tar czf /backup/sales-studio-backup.tar.gz -C /data .
```

```bash
docker compose start sales-studio
```

The volume name is the Compose project name, which is the directory name
unless you changed it, followed by `_sales-studio-data`; `docker volume ls`
shows it. If you copy the directory while the server is running, copy the
`-wal` and `-shm` files with the database.

To restore, stop the server, put the saved files back in an empty data
directory and start it. With Docker, into a new, empty volume:

```bash
docker run --rm -v sales-studio_sales-studio-data:/data -v "$PWD":/backup debian:bookworm-slim tar xzf /backup/sales-studio-backup.tar.gz -C /data
```

```bash
docker compose up -d
```

A backup contains personal data and password hashes. Store it accordingly.

## Upgrading

```bash
git pull
```

```bash
docker compose up -d --build
```

Use the same `-f compose.https.yaml` you started with. Database changes are
applied at start and listed in the log. Take a backup first: going back to an
older version after a newer one has changed the database is not supported.

## What the standalone build does not have

- **No email.** Invitation and password links are for you to pass on.
- **One workspace per server.** Accounts are created only by invitation into
  the workspace of the first account.
- **One server process.** The database is a local file and sign-in throttling
  is kept in memory, so run a single instance, not several behind a load
  balancer.
- **No single sign-on and no two-step sign-in.**
- **No deleting a member.** Removing access stops a person signing in and
  keeps their work; there is no way yet to remove the person and their
  records together.

The limits in the README apply as well.
