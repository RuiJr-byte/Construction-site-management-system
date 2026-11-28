import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // Photos are sent through server actions (limit is 1 MB by default).
    serverActions: { bodySizeLimit: "10mb" },
  },
  // cacheComponents / partialPrefetching are left off on purpose: every page here is per-user and
  // reads the session, so there is nothing to prerender, and with them on `next dev` reports
  // false "blocking route" errors (Supabase reads the clock, pages read cookies).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
