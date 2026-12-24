// Says whether the server can reach its database. No sign-in needed and
// nothing about the workspace is returned.
//
// The standalone server calls this once as it starts (standalone/start.mjs),
// which is what opens the database, applies migrations and, on a new
// install, prints the setup code. Container health checks and uptime
// monitors can call it too.
import { env } from "cloudflare:workers";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    if (!env.DB) throw new Error("The database is not available.");
    await env.DB.prepare("SELECT 1").first();
    // On the standalone server these two are read from its settings the
    // first time they are asked for. Ask now, so that a setting that cannot
    // be used stops the server as it starts, and a new install prints its
    // setup code.
    void env.PUBLIC_URL;
    void env.ACCOUNTS;
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    console.error(
      "[sales-studio] The health check failed:",
      error instanceof Error ? error.message : error,
    );
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
