import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { SITE_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!SUPABASE_ANON_KEY) return [{ url: SITE_URL }];
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const [cities, lists, people] = await Promise.all([
    supabase.from("cities").select("slug, created_at"),
    supabase.from("lists").select("slug, updated_at, city:cities!lists_city_id_fkey(slug)").eq("is_public", true).order("score", { ascending: false }).limit(45000),
    supabase.from("profiles").select("username, created_at").limit(5000),
  ]);
  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/cities`, changeFrequency: "weekly" },
    ...(cities.data ?? []).map((c) => ({ url: `${SITE_URL}/${c.slug}`, changeFrequency: "daily" as const, priority: 0.9 })),
    ...((lists.data ?? []) as unknown as { slug: string; updated_at: string; city: { slug: string } }[]).map((l) => ({
      url: `${SITE_URL}/${l.city.slug}/${l.slug}`,
      lastModified: l.updated_at,
      priority: 0.8,
    })),
    ...(people.data ?? []).map((p) => ({ url: `${SITE_URL}/u/${p.username}`, priority: 0.4 })),
  ];
}
