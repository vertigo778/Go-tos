import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFollowingIds, getListCards, getProfileStats, getSavedListIds, getViewer } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { PlusIcon } from "@/components/icons";
import { ListGrid, listHref } from "@/components/list-card";
import { compact, survivalRate } from "@/lib/format";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "My Go-Tos", robots: { index: false } };

const TABS = [
  ["lists", "My lists"],
  ["drafts", "Private"],
  ["saved", "Saved"],
  ["following", "Following"],
] as const;
type Tab = (typeof TABS)[number][0];

/** Personal dashboard: your published lists, drafts, saved lists and the people you follow. */
export default async function DashboardPage(props: PageProps<"/me">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/me");
  const sp = await props.searchParams;
  const tab: Tab = TABS.some(([t]) => t === sp.tab) ? (sp.tab as Tab) : "lists";

  const [mine, savedIds, followingIds, stats] = await Promise.all([
    getListCards({ ownerId: viewer.id, order: "updated", limit: 100, includePrivate: true }),
    getSavedListIds(viewer.id),
    getFollowingIds(viewer.id),
    getProfileStats(viewer.id),
  ]);
  const builtIn = (["favorites", "want_to_go"] as const)
    .map((k) => mine.find((l) => l.kind === k))
    .filter((l): l is NonNullable<typeof l> => !!l);
  const published = mine.filter((l) => l.is_public && !l.kind);
  const drafts = mine.filter((l) => !l.is_public && !l.kind);
  const counts: Record<Tab, number> = {
    lists: published.length,
    drafts: drafts.length,
    saved: savedIds.length,
    following: followingIds.length,
  };

  let saved: Awaited<ReturnType<typeof getListCards>> = [];
  let following: Pick<Profile, "id" | "username" | "display_name" | "avatar_url" | "bio">[] = [];
  if (tab === "saved" && savedIds.length) saved = await getListCards({ ids: savedIds, order: "updated", limit: 100 });
  if (tab === "following" && followingIds.length) {
    const supabase = await createClient();
    const { data } = await supabase.from("profiles").select("id, username, display_name, avatar_url, bio").in("id", followingIds);
    following = data ?? [];
  }
  const survival = survivalRate(stats.surviving_count, stats.entry_count);
  const first = viewer.profile.display_name.split(" ")[0];

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <section className="flex flex-wrap items-center gap-5 mb-8">
        <Avatar name={viewer.profile.display_name} url={viewer.profile.avatar_url} size={64} seed={viewer.id} />
        <div className="flex-1 min-w-[220px]">
          <h1 className="font-display text-[44px] leading-none font-extrabold tracking-tight">Hi, {first}</h1>
          <p className="font-display italic text-lg text-ink-2 mt-1">Everything you&apos;ve made and saved, in one place.</p>
          <div className="text-muted">
            <Link href={`/u/${viewer.profile.username}`} className="text-muted underline">Your public profile</Link>
            {" · "}
            <Link href="/settings" className="text-muted underline">Settings</Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/import/link" className="h-11 px-4 rounded-full border border-line-2 bg-paper text-sm font-semibold inline-flex items-center">
            Import from a link
          </Link>
          <Link href="/import/google-maps" className="h-11 px-4 rounded-full border border-line-2 bg-paper text-sm font-semibold inline-flex items-center">
            Import from Google Maps
          </Link>
          <Link href="/lists/new" className="h-11 px-4 rounded-full bg-accent text-on-accent hover:text-on-accent text-sm font-semibold inline-flex items-center gap-1.5">
            <PlusIcon /> New list
          </Link>
        </div>
      </section>

      <section className="grid gap-3 mb-8" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
        {[
          ["Places listed", compact(stats.entry_count)],
          ["Upvotes", compact(stats.total_upvotes)],
          ["Picks survive", survival == null ? "–" : `${survival}%`],
          ["Followers", compact(stats.follower_count)],
        ].map(([label, value]) => (
          <div key={label} className="p-4 rounded-[var(--radius-card)] border border-line bg-paper">
            <div className="text-[13px] text-muted mb-0.5">{label}</div>
            <div className="font-display text-[30px] font-extrabold text-accent leading-tight">{value}</div>
          </div>
        ))}
      </section>

      {builtIn.length > 0 && (
        <section aria-label="Your places" className="grid gap-3 mb-8" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
          {builtIn.map((l) => (
            <Link
              key={l.id}
              href={listHref(l)}
              className="flex items-center gap-4 p-4 rounded-[var(--radius-card)] border border-line bg-paper hover:shadow-[var(--shadow-card)] hover:text-ink"
            >
              <span className={`w-12 h-12 rounded-full flex items-center justify-center text-xl ${l.kind === "favorites" ? "bg-heat-soft text-heat" : "bg-accent-soft text-accent"}`} aria-hidden>
                {l.kind === "favorites" ? "♥" : "⚑"}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-display text-[22px] font-semibold leading-tight truncate">{l.title}</span>
                <span className="block text-sm text-muted">
                  {l.entry_count} {l.entry_count === 1 ? "place" : "places"} · {l.is_public ? "Public" : "Private"}
                </span>
              </span>
            </Link>
          ))}
        </section>
      )}

      <nav aria-label="Dashboard" className="flex gap-2 mb-6 overflow-x-auto">
        {TABS.map(([t, label]) => (
          <Link
            key={t}
            href={t === "lists" ? "/me" : `/me?tab=${t}`}
            aria-current={tab === t ? "page" : undefined}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold ${tab === t ? "bg-accent text-on-accent hover:text-on-accent" : "bg-paper border border-line text-ink"}`}
          >
            {label} <span className={tab === t ? "text-on-accent/70" : "text-muted"}>{counts[t]}</span>
          </Link>
        ))}
      </nav>

      {tab === "lists" && (
        <ListGrid
          lists={published}
          showCity
          deletable
          empty={<>Nothing published yet. {drafts.length > 0 ? <Link href="/me?tab=drafts" className="underline">Finish a draft</Link> : <Link href="/lists/new" className="underline">Start with the city you know best</Link>}.</>}
        />
      )}
      {tab === "drafts" && <ListGrid lists={drafts} showCity deletable empty="No private lists. Lists only you can see show up here." />}
      {tab === "saved" && <ListGrid lists={saved} showCity empty={<>No saved lists yet. Open any list and hit &ldquo;Save this list&rdquo;. It will wait for you here, ready for the trip.</>} />}
      {tab === "following" &&
        (following.length === 0 ? (
          <div className="text-muted py-8">You&apos;re not following anyone yet. Follow Keepers from their lists or profiles.</div>
        ) : (
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
            {following.map((p) => (
              <Link key={p.id} href={`/u/${p.username}`} className="flex items-center gap-3 p-4 rounded-[var(--radius-card)] border border-line bg-paper hover:border-line-2 hover:text-ink">
                <Avatar name={p.display_name} url={p.avatar_url} size={44} seed={p.id} />
                <span className="min-w-0">
                  <span className="block font-semibold truncate">{p.display_name}</span>
                  <span className="block text-sm text-muted truncate">{p.bio ?? `@${p.username}`}</span>
                </span>
              </Link>
            ))}
          </div>
        ))}
    </main>
  );
}
