import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Takeout CSVs are uploaded one per request and capped at 1 MB in the action.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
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
