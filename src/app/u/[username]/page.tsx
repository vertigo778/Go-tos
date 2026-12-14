import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getListCards, getProfileByUsername, getProfileStats, getViewer, isFollowing } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { ListGrid } from "@/components/list-card";
import { FollowButton } from "@/components/social-buttons";
import { compact, survivalRate } from "@/lib/format";
import { signOut } from "@/app/actions";

export async function generateMetadata(props: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await props.params;
  const p = await getProfileByUsername(username);
  if (!p) return {};
  return {
    title: `${p.display_name} (@${p.username})`,
    description: p.bio ?? `City lists by ${p.display_name} on Go-Tos.`,
    alternates: { canonical: `/u/${p.username}` },
  };
}

export default async function ProfilePage(props: PageProps<"/u/[username]">) {
  const { username } = await props.params;
  const [profile, viewer] = await Promise.all([getProfileByUsername(username), getViewer()]);
  if (!profile) notFound();
  const isMe = viewer?.id === profile.id;
  const [stats, lists, following] = await Promise.all([
    getProfileStats(profile.id),
    getListCards({ ownerId: profile.id, order: "top", limit: 60, includePrivate: isMe }),
    viewer && !isMe ? isFollowing(viewer.id, profile.id) : Promise.resolve(false),
  ]);
  const survival = survivalRate(stats.surviving_count, stats.entry_count);
  const drafts = lists.filter((l) => !l.is_public);
  const published = lists.filter((l) => l.is_public);

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <section className="flex flex-wrap gap-6 items-center mb-10">
        <Avatar name={profile.display_name} url={profile.avatar_url} size={96} seed={profile.id} />
        <div className="flex-1 min-w-[240px]">
          <h1 className="font-display text-4xl font-bold tracking-tight">{profile.display_name}</h1>
          <div className="text-muted mb-2">@{profile.username}</div>
          {profile.bio && <p className="text-ink-2 max-w-[560px] leading-normal">{profile.bio}</p>}
        </div>
        <div className="flex gap-3">
          {isMe ? (
            <>
              <Link href="/settings" className="h-11 px-4 rounded-full border border-line-2 text-sm font-semibold inline-flex items-center">
                Edit profile
              </Link>
              <form action={signOut}>
                <button className="h-11 px-4 rounded-full border border-line-2 text-sm font-semibold">Sign out</button>
              </form>
            </>
          ) : (
            <FollowButton profileId={profile.id} initial={following} />
          )}
        </div>
      </section>

      <section className="grid gap-4 mb-12" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
        {[
          ["Lists", compact(stats.list_count)],
          ["Upvotes", compact(stats.total_upvotes)],
          ["Picks survive", survival == null ? "–" : `${survival}%`],
          ["Followers", compact(stats.follower_count)],
          ["Following", compact(stats.following_count)],
        ].map(([label, value]) => (
          <div key={label} className="p-5 rounded-[var(--radius-card)] border border-line bg-paper">
            <div className="text-[13px] text-muted mb-1">{label}</div>
            <div className="font-display text-[32px] font-semibold">{value}</div>
          </div>
        ))}
      </section>

      {isMe && drafts.length > 0 && (
        <section className="mb-12">
          <h2 className="font-display text-[32px] font-semibold mb-5">Your drafts</h2>
          <ListGrid lists={drafts} showCity />
        </section>
      )}
      <section>
        <h2 className="font-display text-[32px] font-semibold mb-5">{isMe ? "Your published lists" : "Lists"}</h2>
        <ListGrid
          lists={published}
          showCity
          empty={isMe ? <>Nothing published yet. <Link href="/lists/new" className="text-accent font-semibold">Start a list</Link> or <Link href="/import" className="text-accent font-semibold">import one from Google Maps</Link>.</> : "No public lists yet."}
        />
      </section>
    </main>
  );
}
