import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCityById, getViewer } from "@/lib/data";
import { autocomplete, placesEnabled } from "@/lib/places";
import type { PlaceSuggestion } from "@/lib/types";

/** Place picker search. Google Autocomplete (New) when configured, plus places we already know. */
export async function GET(req: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const cityId = req.nextUrl.searchParams.get("city") ?? "";
  const session = req.nextUrl.searchParams.get("session") ?? "";
  if (q.length < 2) return NextResponse.json({ suggestions: [] });
  const city = await getCityById(cityId);
  if (!city) return NextResponse.json({ error: "Unknown city" }, { status: 400 });

  const supabase = await createClient();
  const { data: local } = await supabase.rpc("search_places", { p_query: q, p_city: city.is_multi ? null : city.id, p_limit: 5 });
  const localSuggestions: PlaceSuggestion[] = ((local ?? []) as { id: string; name: string; neighborhood: string | null; address: string | null; google_place_id: string | null }[]).map((p) => ({
    id: p.id,
    source: "local",
    name: p.name,
    secondary: p.neighborhood ?? p.address ?? "",
  }));

  let google: PlaceSuggestion[] = [];
  if (placesEnabled()) {
    try {
      google = await autocomplete(q, city, session);
    } catch (e) {
      console.error(e);
    }
  }
  // Prefer Google results; keep local ones that aren't duplicates by name.
  const names = new Set(google.map((g) => g.name.toLowerCase()));
  const suggestions = [...google, ...localSuggestions.filter((l) => !names.has(l.name.toLowerCase()))].slice(0, 8);
  return NextResponse.json({ suggestions, google: placesEnabled() });
}
