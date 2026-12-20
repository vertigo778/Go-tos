import "server-only";
import { parseSearch } from "@/lib/search-query";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { hotRank } from "@/lib/rank";
import { SUPABASE_URL } from "@/lib/env";
import type { City, Comment, Entry, EntryPhoto, ListCard, ListRow, Place, Profile } from "@/lib/types";

const LIST_CARD_SELECT = `
  *,
  owner:profiles!lists_owner_id_fkey(username, display_name, avatar_url),
  city:cities!lists_city_id_fkey(slug, name),
  list_entries(position, display_name, entry_photos(path, created_at), place:places(name, neighborhood, google_place_id, place_media(photo_path)))
`;

type RawCard = ListRow & {
  owner: ListCard["owner"];
  city: ListCard["city"];
  list_entries: {
    position: number;
    display_name: string | null;
    entry_photos: { path: string; created_at: string }[] | null;
    place: { name: string; neighborhood: string | null; google_place_id: string | null; place_media: { photo_path: string | null } | null } | null;
  }[];
};

const photoUrl = (path: string | null | undefined) =>
  path ? `${SUPABASE_URL}/storage/v1/object/public/place-photos/${path}` : null;
const firstPhoto = (ps: { path: string; created_at: string }[] | null | undefined) =>
  ps?.length ? [...ps].sort((a, b) => a.created_at.localeCompare(b.created_at))[0].path : null;
/** Public URL of an owner's own photo for a list entry. */
export const entryPhotoUrl = (path: string | null | undefined) =>
  path ? `${SUPABASE_URL}/storage/v1/object/public/entry-photos/${path}` : null;

function toCard(r: RawCard): ListCard {
  const { list_entries, ...rest } = r;
  return {
    ...rest,
    preview: [...(list_entries ?? [])]
      .sort((a, b) => a.position - b.position)
      .slice(0, 3)
      .map((e) => ({
        name: e.display_name ?? e.place?.name ?? "",
        neighborhood: e.place?.neighborhood ?? null,
        googlePlaceId: e.place?.google_place_id ?? null,
        photoUrl: entryPhotoUrl(firstPhoto(e.entry_photos)) ?? photoUrl(e.place?.place_media?.photo_path),
      })),
  };
}


export type Viewer = { id: string; profile: Profile };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", id).single();
  return profile ? { id, profile: profile as Profile } : null;
});

export const getCities = cache(async (): Promise<City[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("cities_view")
    .select("*")
    .order("is_multi", { ascending: true })
    .order("is_launched", { ascending: false })
    .order("name");
  return (data ?? []) as City[];
});

export const getCity = cache(async (slug: string): Promise<City | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("cities_view").select("*").eq("slug", slug).maybeSingle();
  return (data as City) ?? null;
});

/** Public list count per city id (cities with none are left out). */
export const getCityListCounts = cache(async (): Promise<Map<string, number>> => {
  const supabase = await createClient();
  const { data } = await supabase.from("lists").select("city_id").eq("is_public", true).limit(10000);
  const counts = new Map<string, number>();
  for (const r of data ?? []) counts.set(r.city_id as string, (counts.get(r.city_id as string) ?? 0) + 1);
  return counts;
});

export async function getCityById(id: string): Promise<City | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("cities_view").select("*").eq("id", id).maybeSingle();
  return (data as City) ?? null;
}

type ListQuery = {
  cityId?: string;
  ownerId?: string;
  ownerIds?: string[];
  ids?: string[];
  tag?: string;
  category?: string;
  order?: "top" | "new" | "hot" | "updated";
  limit?: number;
  includePrivate?: boolean;
};

export async function getListCards(q: ListQuery = {}): Promise<ListCard[]> {
  const supabase = await createClient();
  const limit = q.limit ?? 24;
  let query = supabase.from("lists").select(LIST_CARD_SELECT);
  if (!q.includePrivate) query = query.eq("is_public", true);
  if (q.cityId) query = query.eq("city_id", q.cityId);
  if (q.ownerId) query = query.eq("owner_id", q.ownerId);
  if (q.ownerIds) query = query.in("owner_id", q.ownerIds.length ? q.ownerIds : ["00000000-0000-0000-0000-000000000000"]);
  if (q.ids) query = query.in("id", q.ids.length ? q.ids : ["00000000-0000-0000-0000-000000000000"]);
  if (q.tag) query = query.contains("tags", [q.tag]);
  if (q.category) query = query.eq("category", q.category);

  switch (q.order ?? "top") {
    case "top":
      query = query.order("score", { ascending: false }).order("published_at", { ascending: false });
      break;
    case "new":
      query = query.order("published_at", { ascending: false, nullsFirst: false });
      break;
    case "updated":
      query = query.order("updated_at", { ascending: false });
      break;
    case "hot":
      // Rank a recent window in memory; plenty for v1 volumes.
      query = query.order("published_at", { ascending: false, nullsFirst: false });
      break;
  }
  const { data, error } = await query.limit(q.order === "hot" ? Math.max(limit * 5, 100) : limit);
  if (error) throw error;
  let cards = ((data ?? []) as unknown as RawCard[]).map(toCard);
  if (q.order === "hot") {
    const now = Date.now();
    cards = cards.sort((a, b) => hotRank(b.score, b.published_at, now) - hotRank(a.score, a.published_at, now)).slice(0, limit);
  }
  return cards;
}

export async function getCityTags(cityId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("lists").select("tags").eq("city_id", cityId).eq("is_public", true).limit(500);
  const counts = new Map<string, number>();
  for (const row of data ?? []) for (const t of row.tags as string[]) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
}

export async function getCityStats(cityId: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("city_stats", { p_city: cityId }).single();
  return (data as { list_count: number; place_count: number; maker_count: number }) ?? { list_count: 0, place_count: 0, maker_count: 0 };
}

export type MakerCard = {
  profile_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  list_count: number;
  upvotes: number;
};

export async function getCityMakers(cityId: string, limit = 8): Promise<MakerCard[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("city_top_makers", { p_city: cityId, p_limit: limit });
  return (data ?? []) as MakerCard[];
}

export async function getPlaces(ids: string[]): Promise<Map<string, Place>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("places_view").select("*").in("id", ids);
  return new Map(((data ?? []) as Place[]).map((p) => [p.id, p]));
}

export type ListDetail = {
  list: ListRow;
  owner: Profile;
  city: City;
  entries: Entry[];
  comments: Comment[];
  copiedFrom: { slug: string; title: string; city_slug: string } | null;
  viewer: {
    listVote: -1 | 0 | 1;
    entryVotes: Record<string, -1 | 1>;
    saved: boolean;
    followsOwner: boolean;
    /** Place ids on the viewer's built-in Favorites / Want to Go lists. */
    myPlaces: { favorites: string[]; want_to_go: string[] };
  };
};

export const getListBySlug = cache(async (slug: string): Promise<ListDetail | null> => {
  const supabase = await createClient();
  const { data: list } = await supabase.from("lists").select("*").eq("slug", slug).maybeSingle();
  if (!list) return null;
  return loadListDetail(list as ListRow);
});

export async function getListById(id: string): Promise<ListDetail | null> {
  const supabase = await createClient();
  const { data: list } = await supabase.from("lists").select("*").eq("id", id).maybeSingle();
  if (!list) return null;
  return loadListDetail(list as ListRow);
}

async function loadListDetail(list: ListRow): Promise<ListDetail | null> {
  const supabase = await createClient();
  const viewer = await getViewer();

  const [ownerRes, city, entriesRes, commentsRes, copiedRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", list.owner_id).single(),
    getCityById(list.city_id),
    supabase.from("list_entries").select("*").eq("list_id", list.id).order("position"),
    supabase
      .from("comments")
      .select("id, body, created_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)")
      .eq("list_id", list.id)
      .order("created_at", { ascending: true })
      .limit(200),
    list.copied_from
      ? supabase.from("lists").select("slug, title, city:cities!lists_city_id_fkey(slug)").eq("id", list.copied_from).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!ownerRes.data || !city) return null;

  const rawEntries = (entriesRes.data ?? []) as Omit<Entry, "place">[] & { place_id: string }[];
  const places = await getPlaces(rawEntries.map((e) => (e as unknown as { place_id: string }).place_id));
  const photosByEntry = new Map<string, EntryPhoto[]>();
  if (rawEntries.length) {
    const { data: photoRows } = await supabase
      .from("entry_photos")
      .select("id, entry_id, path, credit_text, credit_url, license, license_url")
      .in("entry_id", rawEntries.map((e) => e.id))
      .order("created_at");
    for (const r of photoRows ?? []) {
      const list = photosByEntry.get(r.entry_id as string) ?? [];
      const credit =
        r.credit_text || r.license
          ? { text: r.credit_text as string | null, url: r.credit_url as string | null, license: r.license as string | null, licenseUrl: r.license_url as string | null }
          : null;
      list.push({ id: r.id as string, url: entryPhotoUrl(r.path as string)!, credit });
      photosByEntry.set(r.entry_id as string, list);
    }
  }
  const entries: Entry[] = rawEntries
    .map((e) => {
      const place = places.get((e as unknown as { place_id: string }).place_id)!;
      const own = (e as unknown as { display_name: string | null }).display_name;
      const photos = photosByEntry.get(e.id) ?? [];
      return {
        ...e,
        original_name: place?.name ?? "",
        photos,
        photo_url: photos[0]?.url ?? null,
        place: place && own ? { ...place, name: own } : place,
      };
    })
    .filter((e) => !!e.place);

  let listVote: -1 | 0 | 1 = 0;
  const entryVotes: Record<string, -1 | 1> = {};
  let saved = false;
  let followsOwner = false;
  const myPlaces: { favorites: string[]; want_to_go: string[] } = { favorites: [], want_to_go: [] };
  if (viewer) {
    const [lv, ev, sv, fv, mp] = await Promise.all([
      supabase.from("list_votes").select("value").eq("list_id", list.id).eq("user_id", viewer.id).maybeSingle(),
      entries.length
        ? supabase.from("entry_votes").select("entry_id, value").eq("user_id", viewer.id).in("entry_id", entries.map((e) => e.id))
        : Promise.resolve({ data: [] as { entry_id: string; value: number }[] }),
      supabase.from("saves").select("list_id").eq("list_id", list.id).eq("user_id", viewer.id).maybeSingle(),
      supabase.from("follows").select("followee_id").eq("follower_id", viewer.id).eq("followee_id", list.owner_id).maybeSingle(),
      entries.length
        ? supabase
            .from("list_entries")
            .select("place_id, list:lists!inner(kind, owner_id)")
            .eq("list.owner_id", viewer.id)
            .not("list.kind", "is", null)
            .in("place_id", entries.map((e) => e.place.id))
        : Promise.resolve({ data: [] }),
    ]);
    for (const row of (mp.data ?? []) as unknown as { place_id: string; list: { kind: "favorites" | "want_to_go" } }[]) {
      myPlaces[row.list.kind]?.push(row.place_id);
    }
    listVote = (lv.data?.value ?? 0) as -1 | 0 | 1;
    for (const v of ev.data ?? []) entryVotes[v.entry_id] = v.value as -1 | 1;
    saved = !!sv.data;
    followsOwner = !!fv.data;
  }

  const cp = copiedRes.data as { slug: string; title: string; city: { slug: string } | null } | null;
  return {
    list,
    owner: ownerRes.data as Profile,
    city,
    entries,
    comments: (commentsRes.data ?? []) as unknown as Comment[],
    copiedFrom: cp ? { slug: cp.slug, title: cp.title, city_slug: cp.city?.slug ?? "" } : null,
    viewer: { listVote, entryVotes, saved, followsOwner, myPlaces },
  };
}

export type ProfileStats = {
  list_count: number;
  total_upvotes: number;
  follower_count: number;
  following_count: number;
  entry_count: number;
  surviving_count: number;
};

export async function getProfileStats(profileId: string): Promise<ProfileStats> {
  const supabase = await createClient();
  const { data } = await supabase.from("profile_stats").select("*").eq("profile_id", profileId).single();
  return (data as ProfileStats) ?? {
    list_count: 0, total_upvotes: 0, follower_count: 0, following_count: 0, entry_count: 0, surviving_count: 0,
  };
}

export const getProfileByUsername = cache(async (username: string): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").ilike("username", username.replace(/[%_]/g, "\\$&")).maybeSingle();
  return (data as Profile) ?? null;
});

export async function isFollowing(followerId: string, followeeId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("follows").select("followee_id").eq("follower_id", followerId).eq("followee_id", followeeId).maybeSingle();
  return !!data;
}

export async function getFollowingIds(userId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("follows").select("followee_id").eq("follower_id", userId);
  return (data ?? []).map((r) => r.followee_id as string);
}

export async function getSavedListIds(userId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("saves").select("list_id").eq("user_id", userId).order("created_at", { ascending: false });
  return (data ?? []).map((r) => r.list_id as string);
}

export async function searchAll(q: string) {
  const supabase = await createClient();
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const { city, words } = parseSearch(q, await getCities());
  const placeQuery = words.join(" ") || q;
  const [found, people, placesRes] = await Promise.all([
    supabase.rpc("search_lists", { p_words: words, p_city: city?.id ?? null, p_limit: 30 }),
    supabase.from("profiles").select("*").or(`username.ilike.${like},display_name.ilike.${like}`).limit(12),
    words.length ? supabase.rpc("search_places", { p_query: placeQuery, p_limit: 12 }) : Promise.resolve({ data: [] }),
  ]);
  const ids = ((found.data ?? []) as { id: string }[]).map((r) => r.id);
  const cards = ids.length ? await getListCards({ ids, limit: ids.length }) : [];
  const order = new Map(ids.map((id, i) => [id, i]));
  const lists = cards.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  const places = ((placesRes.data ?? []) as (Place & { city_id: string | null })[]).filter((p) => !city || p.city_id === city.id);
  // Lists that contain the matching places.
  let placeLists: ListCard[] = [];
  if (places.length) {
    const { data } = await supabase.from("list_entries").select("list_id").in("place_id", places.map((p) => p.id)).limit(50);
    const pids = [...new Set((data ?? []).map((r) => r.list_id as string))].filter((id) => !order.has(id));
    if (pids.length) placeLists = await getListCards({ ids: pids, limit: 20 });
  }
  return { lists, people: (people.data ?? []) as Profile[], places, placeLists, city };
}
