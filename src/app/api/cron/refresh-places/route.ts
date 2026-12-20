import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { placeDetails, placesEnabled } from "@/lib/places";

/**
 * Google Maps Platform terms: cached Places content (lat/lng included) can't
 * be kept past 30 days. Daily cron (vercel.json) refreshes anything older
 * than 25 days. A place Google no longer returns has its cached location
 * cleared so we never serve stale Google coordinates.
 */
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!placesEnabled()) return NextResponse.json({ skipped: "GOOGLE_PLACES_API_KEY not set" });

  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 25 * 864e5).toISOString();
  const { data: stale, error } = await admin
    .from("places")
    .select("id, google_place_id")
    .eq("source", "google")
    .lt("fetched_at", cutoff)
    .order("fetched_at")
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let refreshed = 0;
  let failed = 0;
  for (const p of stale ?? []) {
    try {
      const d = await placeDetails(p.google_place_id as string);
      await admin
        .from("places")
        .update({
          name: d.name,
          address: d.address,
          neighborhood: d.neighborhood,
          primary_type: d.primary_type,
          price_level: d.price_level,
          maps_uri: d.maps_uri,
          location: d.lat != null && d.lng != null ? `SRID=4326;POINT(${d.lng} ${d.lat})` : null,
          fetched_at: new Date().toISOString(),
        })
        .eq("id", p.id);
      refreshed++;
    } catch {
      failed++;
      await admin.from("places").update({ location: null, fetched_at: new Date().toISOString() }).eq("id", p.id);
    }
  }
  return NextResponse.json({ checked: stale?.length ?? 0, refreshed, failed });
}
