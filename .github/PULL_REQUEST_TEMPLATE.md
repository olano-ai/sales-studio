## What and why

<!-- What this pull request changes, and the reason for it. Link the issue it closes: "Closes #123". -->

## How it was verified

<!-- The commands you ran and what they showed. For interface changes, say which widths you checked. -->

## Checklist

- [ ] `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass locally
- [ ] Tests cover the change (or the description explains why none are needed)
- [ ] Changes to access, workspace isolation or limits have a test that fails without them
- [ ] `README.md` and `docs/10-mvp-implementation.md` are updated if behaviour, limits or configuration changed
- [ ] Schema changes come with a generated migration in `drizzle/`
- [ ] No secrets, tokens or real personal data in the diff, the tests or the screenshots
