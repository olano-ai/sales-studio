declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    // Optional secrets, set in the host's secret store or a local `.dev.vars`.
    OPENAI_API_KEY?: string;
    OPENAI_MODEL?: string;
  }
}
