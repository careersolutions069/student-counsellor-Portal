import type { NextConfig } from "next";
const config: NextConfig = {
  agentRules: false,
  // Local only: Supabase emails link to 127.0.0.1:3000 (site_url), so let the dev server serve that origin too.
  allowedDevOrigins: ["127.0.0.1"],
  experimental: { proxyClientMaxBodySize: "4.5mb", serverActions: { bodySizeLimit: "4.5mb" } },
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
};
export default config;
