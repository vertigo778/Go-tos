import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/lists/", "/settings", "/saved", "/search", "/login", "/import"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
