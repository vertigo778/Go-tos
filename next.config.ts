import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Takeout CSVs (1 MB cap) and entry photos (3 MB cap, resized in the browser first).
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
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
