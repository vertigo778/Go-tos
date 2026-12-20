export type City = {
  id: string;
  slug: string;
  name: string;
  region: string | null;
  country: string;
  tagline: string | null;
  radius_m: number;
  is_launched: boolean;
  /** The "Many cities" bucket for lists that span cities. */
  is_multi: boolean;
  lat: number;
  lng: number;
};

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  home_city_id: string | null;
};

export type Place = {
  id: string;
  source: "google" | "overture" | "manual";
  google_place_id: string | null;
  name: string;
  address: string | null;
  neighborhood: string | null;
  primary_type: string | null;
  price_level: number | null;
  maps_uri: string | null;
  lat: number | null;
  lng: number | null;
};

export type ListRow = {
  id: string;
  slug: string;
  owner_id: string;
  city_id: string;
  title: string;
  description: string | null;
  tags: string[];
  category: Category;
  /** Built-in per-member lists. */
  kind: "favorites" | "want_to_go" | null;
  /** Owner chose Public when making it; it goes live at 3 places. */
  publish_when_ready: boolean;
  is_public: boolean;
  is_anchor: boolean;
  copied_from: string | null;
  source_url: string | null;
  source_name: string | null;
  upvotes: number;
  downvotes: number;
  score: number;
  entry_count: number;
  comment_count: number;
  save_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ListCard = ListRow & {
  owner: Pick<Profile, "username" | "display_name" | "avatar_url">;
  city: Pick<City, "slug" | "name">;
  preview: PreviewPlace[];
};

/** First places on a list, for card thumbnails. photoUrl is our stored copy, if any. */
export type PreviewPlace = { name: string; neighborhood: string | null; googlePlaceId: string | null; photoUrl: string | null };

export type EntryPhoto = {
  id: string;
  url: string;
  /** Attribution, when the photo's license asks for one (e.g. Wikimedia Commons). */
  credit?: { text: string | null; url: string | null; license: string | null; licenseUrl: string | null } | null;
};

export type Entry = {
  id: string;
  list_id: string;
  position: number;
  note: string | null;
  /** Owner's own name for the place; place.name already reflects it. */
  display_name: string | null;
  /** The place's real name, before any rename. */
  original_name: string;
  /** Owner's own photos for this place on this list (oldest first); the first is the cover, shown instead of Google's. */
  photos: EntryPhoto[];
  photo_url: string | null;
  upvotes: number;
  downvotes: number;
  score: number;
  is_flagged: boolean;
  place: Place;
};

export type Comment = {
  id: string;
  body: string;
  created_at: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
};

/** A place suggestion from the picker, before it is stored. */
export type PlaceSuggestion = {
  /** Google place id (source google) or our own place id (source local). */
  id: string;
  source: "google" | "local";
  name: string;
  secondary: string;
};

export const CATEGORIES = [
  ["food", "Food & drink"],
  ["lodging", "Lodging"],
  ["things_to_do", "Things to do"],
  ["nightlife", "Nightlife"],
  ["shopping", "Shopping"],
  ["mixed", "Mixed"],
] as const;
export type Category = (typeof CATEGORIES)[number][0];
export function categoryLabel(c: string): string {
  return CATEGORIES.find(([k]) => k === c)?.[1] ?? "Mixed";
}
export function isCategory(c: unknown): c is Category {
  return CATEGORIES.some(([k]) => k === c);
}
