declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    // Optional secrets, set in the host's secret store or a local `.dev.vars`.
    OPENAI_API_KEY?: string;
    OPENAI_MODEL?: string;
    // Set only by the standalone server build (standalone/bindings.ts).
    // Built-in accounts, and the address people open the site at.
    ACCOUNTS?: import("./lib/accounts").Accounts;
    PUBLIC_URL?: string;
  }
}
