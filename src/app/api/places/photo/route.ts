import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import { placeExtras, placesEnabled } from "@/lib/places";

const ID = /^[A-Za-z0-9_-]{10,300}$/;

/**
 * Photo and Google rating for a place on Go-Tos: GET /api/places/photo?pid=<google place id>.
 * Only places already in our database are looked up, so the route can't be
 * used to spend our Google quota on arbitrary ids. Responses are cached at the
 * edge for a day to keep Place Photo costs low.
 */
export async function GET(req: NextRequest) {
  const pid = req.nextUrl.searchParams.get("pid") ?? "";
  if (!placesEnabled() || !ID.test(pid)) return NextResponse.json({ photo: null }, { status: 404 });

  // Cookieless client: keeps this response cacheable at the edge.
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data } = await supabase.from("places").select("id").eq("google_place_id", pid).limit(1).maybeSingle();
  if (!data) return NextResponse.json({ photo: null }, { status: 404 });

  try {
    const extras = await placeExtras(pid);
    return NextResponse.json(
      extras,
      { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600" } },
    );
  } catch (err) {
    console.error("place extras", err);
    return NextResponse.json({ photo: null }, { status: 502 });
  }
}
