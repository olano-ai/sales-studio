// Loaded before Wrangler by `pnpm start`.
//
// Cloudflare's local tooling can serve a "Local Explorer" at
// /cdn-cgi/local/explorer: a browser for the local database and bucket that
// does not go through the application's sign-in. Keep it, and the request
// capture that feeds it, off unless asked for: X_LOCAL_EXPLORER=true pnpm start
//
// vite.config.ts sets the same two defaults for `pnpm dev`. Keep them in step.
process.env.X_LOCAL_EXPLORER ??= "false";
process.env.X_LOCAL_OBSERVABILITY ??= "false";
