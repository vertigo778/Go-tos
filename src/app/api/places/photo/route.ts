import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { downloadPlacePhoto, placeMediaInfo, placesEnabled } from "@/lib/places";

const ID = /^[A-Za-z0-9_-]{10,300}$/;
const BUCKET = "place-photos";
const RATING_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

type Media = {
  photo_path: string | null;
  photo_author: string | null;
  photo_author_uri: string | null;
  rating: number | null;
  rating_count: number | null;
  photo_fetched_at: string | null;
  rating_fetched_at: string | null;
};

/**
 * Photo and Google rating for a place on Go-Tos: GET /api/places/photo?pid=<google place id>.
 *
 * The first view of a place fetches its photo from Google and stores a copy in
 * Supabase Storage; after that the stored copy is served and Google isn't
 * called for the photo again. The rating is re-fetched after 30 days.
 * Only places already in our database are looked up, so the route can't be
 * used to spend our Google quota on arbitrary ids.
 */
export async function GET(req: NextRequest) {
  const pid = req.nextUrl.searchParams.get("pid") ?? "";
  if (!ID.test(pid)) return NextResponse.json({ photo: null }, { status: 404 });

  const admin = createAdminClient();
  const { data: place } = await admin.from("places").select("id").eq("google_place_id", pid).limit(1).maybeSingle();
  if (!place) return NextResponse.json({ photo: null }, { status: 404 });

  const { data: stored } = await admin.from("place_media").select("*").eq("place_id", place.id).maybeSingle<Media>();
  let media: Media = stored ?? {
    photo_path: null,
    photo_author: null,
    photo_author_uri: null,
    rating: null,
    rating_count: null,
    photo_fetched_at: null,
    rating_fetched_at: null,
  };

  const needPhoto = !media.photo_fetched_at;
  const needRating = !media.rating_fetched_at || Date.now() - Date.parse(media.rating_fetched_at) > RATING_MAX_AGE_MS;

  if ((needPhoto || needRating) && placesEnabled()) {
    try {
      const info = await placeMediaInfo(pid, needPhoto);
      const now = new Date().toISOString();
      const next: Media = { ...media, rating: info.rating, rating_count: info.ratingCount, rating_fetched_at: now };
      if (needPhoto) {
        next.photo_fetched_at = now;
        if (info.photoName) {
          const { bytes, type } = await downloadPlacePhoto(info.photoName);
          const path = `${place.id}.${EXT[type] ?? "jpg"}`;
          const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: true, cacheControl: "31536000" });
          if (up.error) throw up.error;
          next.photo_path = path;
          next.photo_author = info.author;
          next.photo_author_uri = info.authorUri;
        }
      }
      const { error } = await admin.from("place_media").upsert({ place_id: place.id, ...next });
      if (error) throw error;
      media = next;
    } catch (err) {
      console.error("place media", err);
    }
  }

  const photo = media.photo_path
    ? {
        uri: admin.storage.from(BUCKET).getPublicUrl(media.photo_path).data.publicUrl,
        author: media.photo_author,
        authorUri: media.photo_author_uri,
      }
    : null;
  return NextResponse.json(
    { photo, rating: media.rating != null ? Number(media.rating) : null, ratingCount: media.rating_count },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } },
  );
}
