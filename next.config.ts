import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // vite.standalone.config.ts sets this to build the self-hosted Node.js
  // server (dist/standalone/). The default build is the Cloudflare Worker.
  output:
    process.env.SALES_STUDIO_TARGET === "standalone" ? "standalone" : undefined,
};

export default nextConfig;
