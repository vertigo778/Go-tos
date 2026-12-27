"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { entryPhotoUrl, getCities, getCityById, getViewer } from "@/lib/data";
import { cityForPoint, cityForPoints, cityFromName, distanceM } from "@/lib/city-guess";
import { listSlug } from "@/lib/slug";
import { placeDetails, placesEnabled, searchText, type PlaceDetails } from "@/lib/places";
import { listNameFromFilename, parseTakeoutCsv } from "@/lib/takeout";
import type { MapsList } from "@/lib/google-maps-list";
import { fetchSharedList, SharedListError } from "@/lib/shared-maps-list";
import { extractWebList, namesMatch } from "@/lib/web-list";
import { fetchPublicPage, PageFetchError } from "@/lib/fetch-page";
import { isCategory, type City } from "@/lib/types";

export type ActionResult = { error?: string };

/** Refresh both the editor and the public list page after an owner edit. */
function revalidateList(listId: string) {
  revalidatePath(`/lists/${listId}/edit`);
  revalidatePath("/[city]/[list]", "page");
}

async function requireViewer() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

function msg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: string }).message);
  return "Something went wrong";
}

const Vote = z.union([z.literal(-1), z.literal(0), z.literal(1)]);
// Postgres accepts any 8-4-4-4-12 hex id; zod's .uuid() also checks RFC version bits.
const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Invalid id");
const isUuid = (v: unknown): v is string => Uuid.safeParse(v).success;
const isVote = (v: unknown): v is -1 | 0 | 1 => Vote.safeParse(v).success;

// ---------------------------------------------------------------------------
// Votes
// ---------------------------------------------------------------------------
export async function voteList(listId: string, value: -1 | 0 | 1): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to vote" };
  if (!isUuid(listId) || !isVote(value)) return { error: "Invalid vote" };
  const supabase = await createClient();
  const { error } =
    value === 0
      ? await supabase.from("list_votes").delete().match({ user_id: viewer.id, list_id: listId })
      : await supabase.from("list_votes").upsert({ user_id: viewer.id, list_id: listId, value });
  return error ? { error: error.message } : {};
}

export async function voteEntry(entryId: string, value: -1 | 0 | 1): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to vote" };
  if (!isUuid(entryId) || !isVote(value)) return { error: "Invalid vote" };
  const supabase = await createClient();
  const { error } =
    value === 0
      ? await supabase.from("entry_votes").delete().match({ user_id: viewer.id, entry_id: entryId })
      : await supabase.from("entry_votes").upsert({ user_id: viewer.id, entry_id: entryId, value });
  return error ? { error: error.message } : {};
}

// ---------------------------------------------------------------------------
// Follow / save / copy
// ---------------------------------------------------------------------------
export async function setFollow(profileId: string, follow: boolean): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to follow makers" };
  if (!isUuid(profileId)) return { error: "Invalid profile" };
  if (profileId === viewer.id) return { error: "That's you" };
  const supabase = await createClient();
  const { error } = follow
    ? await supabase.from("follows").upsert({ follower_id: viewer.id, followee_id: profileId })
    : await supabase.from("follows").delete().match({ follower_id: viewer.id, followee_id: profileId });
  revalidatePath("/", "layout");
  return error ? { error: error.message } : {};
}

export async function setSaved(listId: string, save: boolean): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to save lists" };
  if (!isUuid(listId)) return { error: "Invalid list" };
  const supabase = await createClient();
  const { error } = save
    ? await supabase.from("saves").upsert({ user_id: viewer.id, list_id: listId })
    : await supabase.from("saves").delete().match({ user_id: viewer.id, list_id: listId });
  revalidatePath("/saved");
  return error ? { error: error.message } : {};
}

export async function copyList(listId: string): Promise<ActionResult> {
  await requireViewer();
  if (!isUuid(listId)) return { error: "Invalid list" };
  const supabase = await createClient();
  const { data: src } = await supabase.from("lists").select("title").eq("id", listId).single();
  if (!src) return { error: "List not found" };
  const { data, error } = await supabase.rpc("copy_list", {
    p_list: listId,
    p_slug: listSlug(`my-version-of-${src.title}`),
  });
  if (error) return { error: error.message };
  redirect(`/lists/${data as string}/edit?copied=1`);
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------
export async function addComment(listId: string, body: string, path: string): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to comment" };
  const text = body.trim();
  if (!text) return { error: "Write something first" };
  if (text.length > 2000) return { error: "Keep it under 2,000 characters" };
  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({ list_id: listId, author_id: viewer.id, body: text });
  if (error) return { error: error.message };
  revalidatePath(path);
  return {};
}

export async function deleteComment(commentId: string, path: string): Promise<ActionResult> {
  await requireViewer();
  const supabase = await createClient();
  const { error } = await supabase.from("comments").delete().eq("id", commentId);
  if (error) return { error: error.message };
  revalidatePath(path);
  return {};
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------
const ListFields = z.object({
  title: z.string().trim().min(3, "Title needs at least 3 characters").max(120),
  description: z.string().trim().max(1000).optional().default(""),
  city_id: Uuid,
  category: z.enum(["food", "lodging", "things_to_do", "nightlife", "shopping", "mixed"]).default("mixed"),
  visibility: z.enum(["public", "private"]).optional(),
  tags: z
    .string()
    .optional()
    .default("")
    .transform((s) =>
      [...new Set(s.split(",").map((t) => t.trim()).filter(Boolean).map((t) => t.slice(0, 24)))].slice(0, 6),
    ),
});

export async function createList(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const viewer = await requireViewer();
  const parsed = ListFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lists")
    .insert({
      slug: listSlug(parsed.data.title),
      owner_id: viewer.id,
      city_id: parsed.data.city_id,
      title: parsed.data.title,
      description: parsed.data.description || null,
      tags: parsed.data.tags,
      category: parsed.data.category,
      is_public: false,
      publish_when_ready: parsed.data.visibility === "public",
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  redirect(`/lists/${data.id}/edit`);
}

export async function updateList(listId: string, _prev: ActionResult, form: FormData): Promise<ActionResult> {
  await requireViewer();
  const parsed = ListFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("lists")
    .update({
      title: parsed.data.title,
      description: parsed.data.description || null,
      tags: parsed.data.tags,
      category: parsed.data.category,
      city_id: parsed.data.city_id,
    })
    .eq("id", listId);
  if (error) return { error: error.message };
  revalidateList(listId);
  return {};
}

const ListText = z.object({
  title: z.string().trim().min(3, "Title needs at least 3 characters").max(120),
  description: z.string().trim().max(1000),
});

/** Inline edit of a list's title or description from the list page. */
export async function updateListText(
  listId: string,
  field: "title" | "description",
  value: string,
): Promise<ActionResult> {
  await requireViewer();
  if (!isUuid(listId) || (field !== "title" && field !== "description")) return { error: "Invalid edit" };
  const parsed = ListText.shape[field].safeParse(value);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lists")
    .update({ [field]: parsed.data || (field === "description" ? null : parsed.data) })
    .eq("id", listId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can only edit your own lists" };
  revalidateList(listId);
  return {};
}

export async function setPublished(listId: string, isPublic: boolean): Promise<ActionResult> {
  await requireViewer();
  const supabase = await createClient();
  const { data: list } = await supabase.from("lists").select("entry_count").eq("id", listId).single();
  if (isPublic && (list?.entry_count ?? 0) < 3) return { error: "Add at least 3 places before publishing" };
  const { error } = await supabase
    .from("lists")
    .update(isPublic ? { is_public: true } : { is_public: false, publish_when_ready: false })
    .eq("id", listId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return {};
}

/** Lists made as Public go live once they reach 3 places. */
async function publishIfReady(listId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("lists").select("entry_count, is_public, publish_when_ready").eq("id", listId).single();
  if (data && data.publish_when_ready && !data.is_public && data.entry_count >= 3) {
    await supabase.from("lists").update({ is_public: true, publish_when_ready: false }).eq("id", listId);
    revalidatePath("/", "layout");
  }
}

/**
 * Add or remove a place on the member's built-in Favorites / Want to Go list.
 * Returns whether the place is on the list afterwards.
 */
export async function toggleDefaultList(placeId: string, kind: "favorites" | "want_to_go"): Promise<ActionResult & { on?: boolean }> {
  const viewer = await requireViewer();
  if (!isUuid(placeId) || (kind !== "favorites" && kind !== "want_to_go")) return { error: "Invalid request" };
  const supabase = await createClient();
  const { data: list } = await supabase.from("lists").select("id, entry_count").eq("owner_id", viewer.id).eq("kind", kind).maybeSingle();
  if (!list) return { error: "That list is missing. Try again in a moment." };
  const { data: existing } = await supabase.from("list_entries").select("id").eq("list_id", list.id).eq("place_id", placeId).maybeSingle();
  if (existing) {
    const { error } = await supabase.from("list_entries").delete().eq("id", existing.id);
    if (error) return { error: error.message };
    revalidateList(list.id);
    revalidatePath("/me");
    return { on: false };
  }
  if (list.entry_count >= 100) return { error: "That list is full (100 places)" };
  const { error } = await supabase.from("list_entries").insert({ list_id: list.id, place_id: placeId, position: await nextPosition(list.id) });
  if (error) return { error: error.message };
  revalidateList(list.id);
  revalidatePath("/me");
  return { on: true };
}

export async function deleteList(listId: string, stay = false): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!isUuid(listId)) return { error: "Invalid list" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("lists").delete().eq("id", listId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "That list can't be deleted" };
  revalidatePath("/", "layout");
  if (stay) return {};
  redirect(`/u/${viewer.profile.username}`);
}

// ---------------------------------------------------------------------------
// Places and entries
// ---------------------------------------------------------------------------

/** Owner chose Public: publish now if it has enough places, or once it does. */
async function markPublic(listId: string) {
  const supabase = await createClient();
  await supabase.from("lists").update({ publish_when_ready: true }).eq("id", listId);
  await publishIfReady(listId);
}

function formCategory(form: FormData) {
  const c = form.get("category");
  return isCategory(c) ? c : "mixed";
}

/** The city a list's places belong to: none for the "Many cities" bucket. */
async function placeCityId(cityId: string): Promise<string | null> {
  const city = await getCityById(cityId);
  return city && !city.is_multi ? city.id : null;
}

/** Store (or refresh) a Google place and return our place id. Service role: places are server-written only. */
async function upsertGooglePlace(d: PlaceDetails, cityId: string | null): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("places")
    .upsert(
      {
        source: "google",
        google_place_id: d.google_place_id,
        // A "Many cities" list doesn't say which city a place is in; keep what we know.
        ...(cityId ? { city_id: cityId } : {}),
        name: d.name,
        address: d.address,
        neighborhood: d.neighborhood,
        primary_type: d.primary_type,
        price_level: d.price_level,
        maps_uri: d.maps_uri,
        location: d.lat != null && d.lng != null ? `SRID=4326;POINT(${d.lng} ${d.lat})` : null,
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "google_place_id" },
    )
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

async function nextPosition(listId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("list_entries").select("position").eq("list_id", listId).order("position", { ascending: false }).limit(1);
  return (data?.[0]?.position ?? 0) + 1;
}

export async function addEntry(
  listId: string,
  suggestion: { id: string; source: "google" | "local" },
  sessionToken: string,
  note = "",
): Promise<ActionResult & { entryId?: string }> {
  await requireViewer();
  const supabase = await createClient();
  const { data: list } = await supabase
    .from("lists")
    .select("id, city_id, entry_count, is_public, publish_when_ready")
    .eq("id", listId)
    .single();
  if (!list) return { error: "List not found" };
  if (list.entry_count >= 100) return { error: "Lists max out at 100 places" };
  try {
    let placeId = suggestion.id;
    if (suggestion.source === "google") {
      if (!placesEnabled()) return { error: "Google Places isn't configured" };
      const details = await placeDetails(suggestion.id, sessionToken);
      placeId = await upsertGooglePlace(details, await placeCityId(list.city_id));
    }
    const { data: entry, error } = await supabase
      .from("list_entries")
      .insert({
        list_id: listId,
        place_id: placeId,
        position: await nextPosition(listId),
        note: note.replace(/[\r\n]+/g, " ").trim().slice(0, 280) || null,
      })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") return { error: "That place is already on this list" };
      return { error: error.message };
    }
    await publishIfReady(listId);
    revalidateList(listId);
    return { entryId: entry.id as string };
  } catch (e) {
    return { error: msg(e) };
  }
}

/** Owner drops a pin anywhere on the map and names it: a custom spot that isn't a Google place. */
export async function addCustomSpot(listId: string, spot: { name: string; lat: number; lng: number }): Promise<ActionResult & { entryId?: string }> {
  const viewer = await requireViewer();
  if (!isUuid(listId)) return { error: "Invalid list" };
  const name = spot.name.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!name) return { error: "Give the spot a name" };
  const { lat, lng } = spot;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { error: "That spot isn't on the map" };
  const supabase = await createClient();
  const { data: list } = await supabase.from("lists").select("id, owner_id, city_id, entry_count").eq("id", listId).single();
  if (!list || list.owner_id !== viewer.id) return { error: "Only the list's owner can add spots" };
  if (list.entry_count >= 100) return { error: "Lists max out at 100 places" };
  try {
    const listCity = await placeCityId(list.city_id);
    const cityId = listCity ?? cityForPoint({ lat, lng }, await getCities())?.id ?? null;
    const admin = createAdminClient();
    const { data: place, error: placeError } = await admin
      .from("places")
      .insert({
        source: "manual",
        city_id: cityId,
        name,
        primary_type: "Custom spot",
        location: `SRID=4326;POINT(${lng} ${lat})`,
        maps_uri: `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`,
      })
      .select("id")
      .single();
    if (placeError) return { error: placeError.message };
    const { data: entry, error } = await supabase
      .from("list_entries")
      .insert({ list_id: listId, place_id: place.id, position: await nextPosition(listId) })
      .select("id")
      .single();
    if (error) {
      await admin.from("places").delete().eq("id", place.id);
      return { error: error.message };
    }
    await publishIfReady(listId);
    revalidateList(listId);
    return { entryId: entry.id as string };
  } catch (e) {
    return { error: msg(e) };
  }
}

/** Owner's own name for a place on their list; empty goes back to the place's real name. */
export async function renameEntry(entryId: string, name: string): Promise<ActionResult> {
  await requireViewer();
  if (!isUuid(entryId)) return { error: "Invalid place" };
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 120);
  const supabase = await createClient();
  const { data, error } = await supabase.from("list_entries").update({ display_name: clean || null }).eq("id", entryId).select("list_id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Only the list's owner can rename places" };
  revalidateList(data[0].list_id as string);
  return {};
}

const ENTRY_PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const MAX_ENTRY_PHOTOS = 30;

/** Checks the viewer owns the list an entry is on. */
async function ownedEntry(entryId: string, viewerId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("list_entries")
    .select("id, list_id, list:lists!inner(owner_id)")
    .eq("id", entryId)
    .maybeSingle();
  const ownerId = (data?.list as unknown as { owner_id: string } | null)?.owner_id;
  return data && ownerId === viewerId ? { id: data.id as string, listId: data.list_id as string } : null;
}

/** Owner adds one photo to a place's gallery (the browser sends them one at a time). */
export async function addEntryPhoto(form: FormData): Promise<ActionResult & { photo?: { id: string; url: string } }> {
  const viewer = await requireViewer();
  const entryId = String(form.get("entryId") ?? "");
  const file = form.get("photo");
  if (!isUuid(entryId)) return { error: "Invalid place" };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo" };
  const ext = ENTRY_PHOTO_TYPES[file.type];
  if (!ext) return { error: "Use a JPEG, PNG or WebP photo" };
  if (file.size > 3 * 1024 * 1024) return { error: "That photo is too big (3 MB max)" };

  const entry = await ownedEntry(entryId, viewer.id);
  if (!entry) return { error: "Only the list's owner can add photos" };
  const admin = createAdminClient();
  const { count } = await admin.from("entry_photos").select("id", { count: "exact", head: true }).eq("entry_id", entryId);
  if ((count ?? 0) >= MAX_ENTRY_PHOTOS) return { error: `A place can have up to ${MAX_ENTRY_PHOTOS} photos` };

  const path = `${entry.listId}/${entryId}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const up = await admin.storage.from("entry-photos").upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) return { error: "Couldn't save the photo. Try again." };
  const { data, error } = await admin.from("entry_photos").insert({ entry_id: entryId, path }).select("id").single();
  if (error || !data) {
    await admin.storage.from("entry-photos").remove([path]);
    return { error: error?.message ?? "Couldn't save the photo" };
  }
  revalidateList(entry.listId);
  return { photo: { id: data.id as string, url: entryPhotoUrl(path)! } };
}

/** Owner deletes one photo from a place's gallery. */
export async function deleteEntryPhoto(photoId: string): Promise<ActionResult> {
  const viewer = await requireViewer();
  if (!isUuid(photoId)) return { error: "Invalid photo" };
  const admin = createAdminClient();
  const { data: photo } = await admin.from("entry_photos").select("id, entry_id, path").eq("id", photoId).maybeSingle();
  if (!photo) return {};
  const entry = await ownedEntry(photo.entry_id as string, viewer.id);
  if (!entry) return { error: "Only the list's owner can delete photos" };
  const { error } = await admin.from("entry_photos").delete().eq("id", photoId);
  if (error) return { error: error.message };
  await admin.storage.from("entry-photos").remove([photo.path as string]);
  revalidateList(entry.listId);
  return {};
}

export async function updateEntryNote(entryId: string, note: string): Promise<ActionResult> {
  await requireViewer();
  const clean = note.replace(/[\r\n]+/g, " ").trim().slice(0, 280);
  const supabase = await createClient();
  const { error } = await supabase.from("list_entries").update({ note: clean || null }).eq("id", entryId);
  return error ? { error: error.message } : {};
}

export async function removeEntry(entryId: string, listId: string): Promise<ActionResult> {
  await requireViewer();
  const supabase = await createClient();
  const { error } = await supabase.from("list_entries").delete().eq("id", entryId);
  if (error) return { error: error.message };
  revalidateList(listId);
  return {};
}

/** Save a full new order (ids top to bottom). */
export async function reorderEntries(listId: string, orderedIds: string[]): Promise<ActionResult> {
  await requireViewer();
  if (!isUuid(listId) || orderedIds.length > 100 || !orderedIds.every(isUuid)) return { error: "Invalid order" };
  const supabase = await createClient();
  const results = await Promise.all(
    orderedIds.map((id, i) => supabase.from("list_entries").update({ position: i + 1 }).eq("id", id).eq("list_id", listId)),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) return { error: failed.error.message };
  revalidateList(listId);
  return {};
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------
const ProfileFields = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,24}$/, "Usernames are 3 to 24 letters, numbers or underscores"),
  display_name: z.string().trim().min(1, "Add a display name").max(60),
  bio: z.string().trim().max(280).optional().default(""),
  home_city_id: z.string().optional().default(""),
});

export async function updateProfile(_prev: ActionResult & { ok?: boolean }, form: FormData): Promise<ActionResult & { ok?: boolean }> {
  const viewer = await requireViewer();
  const parsed = ProfileFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      username: parsed.data.username,
      display_name: parsed.data.display_name,
      bio: parsed.data.bio || null,
      home_city_id: parsed.data.home_city_id || null,
    })
    .eq("id", viewer.id);
  if (error) return { error: error.code === "23505" ? "That username is taken" : error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// ---------------------------------------------------------------------------
// Google Maps import (browser add-on, shared link or Takeout CSV)
// ---------------------------------------------------------------------------
const MAX_PLACES = 100;

export type ImportResult = ActionResult & {
  listId?: string;
  listTitle?: string;
  listPath?: string;
  matched?: number;
  unmatched?: string[];
  /** Places left out because a list holds MAX_PLACES. */
  leftOut?: number;
  cityName?: string;
};

async function matchRow(
  row: { title: string; lat: number | null; lng: number | null; address?: string | null },
  city: City,
  strictName = false,
): Promise<string | null> {
  const supabase = await createClient();
  // 1. A place we already know by name in this city.
  const { data: local } = await supabase.rpc("search_places", { p_query: row.title, p_city: city.is_multi ? null : city.id, p_limit: 1 });
  const hit = (local as { id: string; name: string }[] | null)?.[0];
  if (hit && !city.is_multi && hit.name.toLowerCase() === row.title.toLowerCase()) return hit.id;
  // 2. Google text search, biased to the pin (if we have one) or the city.
  if (placesEnabled()) {
    const near = row.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng, radius_m: 500 } : city;
    const d = await searchText(row.address ? `${row.title}, ${row.address}` : row.title, near);
    if (d && (!strictName || namesMatch(row.title, d.name))) {
      let placeCity: string | null = city.id;
      if (city.is_multi) {
        placeCity = d.lat != null && d.lng != null ? (cityForPoint({ lat: d.lat, lng: d.lng }, await getCities())?.id ?? null) : null;
      }
      return upsertGooglePlace(d, placeCity);
    }
    if (strictName) return null;
  }
  return hit?.id ?? null;
}

type ImportRow = {
  title: string;
  note: string;
  lat: number | null;
  lng: number | null;
  address?: string;
  /** Google's own id for the place, when the source has one. */
  googlePlaceId?: string | null;
};

/** A place Google Maps already identified: no guessing by name, and free if we've stored it before. */
async function placeByGoogleId(googlePlaceId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data: known } = await supabase.from("places").select("id").eq("google_place_id", googlePlaceId).maybeSingle();
  if (known) return known.id as string;
  if (!placesEnabled()) return null;
  const d = await placeDetails(googlePlaceId);
  const city = d.lat != null && d.lng != null ? cityForPoint({ lat: d.lat, lng: d.lng }, await getCities()) : null;
  return upsertGooglePlace(d, city?.id ?? null);
}

/** How far a name match may be from the saved pin and still be the same place. */
const SAME_PLACE_M = 1000;

async function matchImportRow(row: ImportRow, city: City): Promise<string | null> {
  if (!row.googlePlaceId) return matchRow(row, city);
  const exact = await placeByGoogleId(row.googlePlaceId).catch(() => null);
  if (exact || row.lat == null || row.lng == null) return exact;
  // Google retires ids now and then. Search by name, but only accept a result at the saved pin.
  const pin = { lat: row.lat, lng: row.lng };
  if (!placesEnabled()) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("search_places", { p_query: row.title, p_city: null, p_limit: 5 });
    const near = ((data ?? []) as { id: string; name: string; lat: number | null; lng: number | null }[]).find(
      (h) => h.lat != null && h.lng != null && namesMatch(row.title, h.name) && distanceM(pin, { lat: h.lat, lng: h.lng }) <= SAME_PLACE_M,
    );
    return near?.id ?? null;
  }
  const d = await searchText(row.address ? `${row.title}, ${row.address}` : row.title, { ...pin, radius_m: 500 });
  if (!d || d.lat == null || d.lng == null || distanceM(pin, { lat: d.lat, lng: d.lng }) > SAME_PLACE_M) return null;
  return upsertGooglePlace(d, cityForPoint({ lat: d.lat, lng: d.lng }, await getCities())?.id ?? null);
}

export async function importTakeout(_prev: ImportResult, form: FormData): Promise<ImportResult> {
  await requireViewer();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file from your Takeout export" };
  if (file.size > 1_000_000) return { error: "That file is over 1 MB. Saved lists are usually much smaller." };
  let rows;
  try {
    rows = parseTakeoutCsv(await file.text());
  } catch (e) {
    return { error: msg(e) };
  }
  if (rows.length === 0) return { error: "No places found in that file" };
  return importRows(listNameFromFilename(file.name), rows, form);
}

/** Reads a Google Maps list its owner shared by link, for the import page to show before importing. */
export async function readSharedMapsList(url: string): Promise<{ list?: MapsList; error?: string }> {
  await requireViewer();
  try {
    return { list: await fetchSharedList(String(url).slice(0, 2000)) };
  } catch (e) {
    return { error: e instanceof SharedListError ? e.message : "We couldn't reach Google Maps. Try again in a few minutes." };
  }
}

const MapsPlaces = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(200),
      note: z.string().max(280),
      address: z.string().max(300),
      lat: z.number().min(-90).max(90).nullable(),
      lng: z.number().min(-180).max(180).nullable(),
      googlePlaceId: z.string().regex(/^[\w-]{10,200}$/).nullable(),
    }),
  )
  .min(1)
  .max(500);

/** One list read from Google Maps by the add-on or a shared link. */
export async function importMapsList(form: FormData): Promise<ImportResult> {
  await requireViewer();
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("places") ?? ""));
  } catch {
    raw = null;
  }
  const places = MapsPlaces.safeParse(raw);
  if (!places.success) return { error: "We couldn't read the places on that list." };
  const name = String(form.get("name") || "").trim().slice(0, 120) || "Imported list";
  return importRows(name, places.data.map(({ name: title, ...p }) => ({ title, ...p })), form);
}

/** Adds rows to a new list or a built-in one, whichever the form asks for. */
async function importRows(name: string, allRows: ImportRow[], form: FormData): Promise<ImportResult> {
  const viewer = await requireViewer();
  const cityId = String(form.get("city_id") ?? "");
  const target = form.get("target");
  const builtIn = target === "favorites" || target === "want_to_go";
  let city = cityId === "auto" ? await guessCity(name, allRows) : await getCityById(cityId);
  // Favorites and Want to Go span cities anyway; without a clear city, match places anywhere.
  if (!city && builtIn) city = (await getCities()).find((c) => c.is_multi) ?? null;
  if (!city) {
    return { error: cityId === "auto" ? "We couldn't tell which city this list is for. Pick one and try again." : "Pick a city" };
  }

  const supabase = await createClient();
  let list: { id: string; slug: string; title: string };
  let position = 0;
  const seen = new Set<string>();
  if (builtIn) {
    // Add to the member's built-in list, after what's already there.
    const { data } = await supabase.from("lists").select("id, slug, title").eq("owner_id", viewer.id).eq("kind", target).maybeSingle();
    if (!data) return { error: "Your built-in list is missing. Try again in a moment." };
    list = data;
    const { data: existing } = await supabase.from("list_entries").select("place_id, position").eq("list_id", list.id);
    for (const e of existing ?? []) {
      seen.add(e.place_id as string);
      position = Math.max(position, e.position as number);
    }
    if (seen.size >= MAX_PLACES) return { error: `Your ${list.title} list is full (${MAX_PLACES} places). Import this as a new list instead.` };
  } else {
    const title = String(form.get("title") || "").trim() || name;
    const { data, error } = await supabase
      .from("lists")
      .insert({
        slug: listSlug(title),
        owner_id: viewer.id,
        city_id: city.id,
        title: title.length >= 3 ? title.slice(0, 120) : `${title} list`,
        tags: [],
        category: formCategory(form),
        is_public: false,
      })
      .select("id, slug, title")
      .single();
    if (error) return { error: error.message };
    list = data;
  }

  const unmatched: string[] = [];
  let added = 0;
  let i = 0;
  // Small batches keep us polite to the Places API. Stop once the list is full, so
  // we never pay to look up places that won't fit.
  while (i < allRows.length && seen.size < MAX_PLACES) {
    const batch = allRows.slice(i, i + Math.min(5, MAX_PLACES - seen.size));
    i += batch.length;
    const ids = await Promise.all(batch.map((r) => matchImportRow(r, city).catch(() => null)));
    for (let j = 0; j < batch.length; j++) {
      const placeId = ids[j];
      if (!placeId || seen.has(placeId)) {
        if (!placeId) unmatched.push(batch[j].title);
        continue;
      }
      const { error } = await supabase
        .from("list_entries")
        .insert({ list_id: list.id, place_id: placeId, position: position + 1, note: batch[j].note || null });
      if (error) {
        unmatched.push(batch[j].title);
        continue;
      }
      seen.add(placeId);
      position += 1;
      added += 1;
    }
  }
  if (!builtIn && form.get("visibility") === "public") await markPublic(list.id);
  revalidatePath(`/u/${viewer.profile.username}`);
  revalidatePath("/me");
  revalidateList(list.id);
  return {
    listId: list.id,
    listTitle: list.title,
    listPath: `/${city.is_multi || builtIn ? "many" : city.slug}/${list.slug}`,
    matched: added,
    unmatched,
    leftOut: allRows.length - i,
    cityName: city.name,
  };
}

/**
 * Work out an imported list's city: a city named in its name, else where
 * its places are (pins in the URLs, or up to 3 Google lookups).
 */
async function guessCity(name: string, rows: { title: string; lat: number | null; lng: number | null }[]): Promise<City | null> {
  const cities = await getCities();
  const named = cityFromName(name, cities);
  if (named) return named;
  const points = rows.filter((r) => r.lat != null && r.lng != null).map((r) => ({ lat: r.lat!, lng: r.lng! }));
  if (points.length < 3 && placesEnabled()) {
    const sample = rows.filter((r) => r.lat == null && r.title).slice(0, 3 - points.length);
    const found = await Promise.all(sample.map((r) => searchText(r.title, { lat: 0, lng: 0, radius_m: 0, is_multi: true }).catch(() => null)));
    for (const d of found) if (d?.lat != null && d.lng != null) points.push({ lat: d.lat, lng: d.lng });
  }
  return cityForPoints(points, cities);
}

/**
 * Import a list from a web page (an Eater map, a blog's "best of" post…).
 * Only the place names (and address/pin for matching) are used; the draft
 * links back to the source page, and none of its text or photos are copied.
 */
export async function importFromUrl(_prev: ImportResult, form: FormData): Promise<ImportResult> {
  const viewer = await requireViewer();
  const city = await getCityById(String(form.get("city_id") ?? ""));
  if (!city) return { error: "Pick a city" };

  let page;
  try {
    page = await fetchPublicPage(String(form.get("url") ?? ""));
  } catch (e) {
    return { error: e instanceof PageFetchError ? e.message : "We couldn't open that page. Check the link and try again." };
  }
  if (/(^|\.)google\.[a-z.]+$/.test(page.url.hostname) && page.url.pathname.startsWith("/maps")) {
    return {
      error:
        "That's a Google Maps link. Paste it on the Import from Google Maps page instead.",
    };
  }
  const found = extractWebList(page.html);
  if (found.places.length === 0) {
    return { error: "We couldn't find a list of places on that page. Try the page for the list itself, not a home page." };
  }

  const typed = String(form.get("title") || "").trim();
  const sourceName = (found.siteName ?? page.url.hostname.replace(/^www\./, "")).slice(0, 200);
  // Credit the source in the default title: "The 38 Best Restaurants in Los Angeles - from Eater LA".
  const suffix = ` - from ${sourceName}`;
  const base = found.title || `Imported list`;
  const title = (typed || `${base.slice(0, Math.max(3, 120 - suffix.length))}${suffix}`).slice(0, 120);
  const supabase = await createClient();
  const { data: list, error } = await supabase
    .from("lists")
    .insert({
      slug: listSlug(title),
      owner_id: viewer.id,
      city_id: city.id,
      title: title.length >= 3 ? title : `${title} list`,
      tags: [],
      category: formCategory(form),
      is_public: false,
      source_url: page.url.toString().slice(0, 2000),
      source_name: sourceName,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };

  // Headings are only guesses, so those need Google to agree on the name.
  const strict = found.source !== "itemlist";
  const unmatched: string[] = [];
  const seen = new Set<string>();
  let position = 0;
  for (let i = 0; i < found.places.length; i += 5) {
    const batch = found.places.slice(i, i + 5);
    const ids = await Promise.all(
      batch.map((p) => matchRow({ title: p.name, lat: p.lat, lng: p.lng, address: p.address }, city, strict).catch(() => null)),
    );
    for (let j = 0; j < batch.length; j++) {
      const placeId = ids[j];
      if (!placeId) {
        if (found.source !== "headings") unmatched.push(batch[j].name);
        continue;
      }
      if (seen.has(placeId)) continue;
      seen.add(placeId);
      position += 1;
      await supabase.from("list_entries").insert({ list_id: list.id, place_id: placeId, position });
    }
  }
  if (position === 0) {
    await supabase.from("lists").delete().eq("id", list.id);
    return { error: "We found names on that page but couldn't match any of them to real places in " + city.name + "." };
  }
  if (form.get("visibility") === "public") await markPublic(list.id);
  revalidatePath(`/u/${viewer.profile.username}`);
  return { listId: list.id, matched: position, unmatched };
}
