import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getListBySlug, getProfileStats, getViewer } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { Comments } from "@/components/comments";
import { InlineListText } from "@/components/inline-list-text";
import { ListBody } from "@/components/list-body";
import { swatch } from "@/components/list-card";
import { CoverPhoto } from "@/components/preview-tile";
import { PublishControls } from "@/components/publish-controls";
import { CopyButton, FollowButton, SaveButton, VoteControl } from "@/components/social-buttons";
import { survivalRate, timeAgo } from "@/lib/format";
import { SITE_URL } from "@/lib/env";
import { categoryLabel } from "@/lib/types";

export async function generateMetadata(props: PageProps<"/[city]/[list]">): Promise<Metadata> {
  const { list: slug } = await props.params;
  const d = await getListBySlug(slug);
  if (!d) return {};
  const desc =
    d.list.description ??
    `${d.entries.length} places in ${d.city.name}, picked by ${d.owner.display_name}: ${d.entries
      .slice(0, 5)
      .map((e) => e.place.name)
      .join(", ")}.`;
  const url = `/${d.city.slug}/${d.list.slug}`;
  return {
    title: `${d.list.title} (${d.city.name})`,
    description: desc.slice(0, 160),
    alternates: { canonical: url },
    openGraph: { title: d.list.title, description: desc.slice(0, 200), url, type: "article" },
    robots: d.list.is_public ? undefined : { index: false, follow: false },
  };
}

export default async function ListPage(props: PageProps<"/[city]/[list]">) {
  const { city: citySlug, list: slug } = await props.params;
  const [d, viewer] = await Promise.all([getListBySlug(slug), getViewer()]);
  if (!d) notFound();
  if (d.city.slug !== citySlug) permanentRedirect(`/${d.city.slug}/${d.list.slug}`);
  const { list, owner, city, entries, comments, viewer: vs } = d;
  const stats = await getProfileStats(owner.id);
  const survival = survivalRate(stats.surviving_count, stats.entry_count);
  const isOwner = viewer?.id === owner.id;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: list.title,
    description: list.description ?? undefined,
    url: `${SITE_URL}/${city.slug}/${list.slug}`,
    author: { "@type": "Person", name: owner.display_name, url: `${SITE_URL}/u/${owner.username}` },
    numberOfItems: entries.length,
    itemListElement: entries.map((e, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Place",
        name: e.place.name,
        address: e.place.address ?? undefined,
        ...(e.note ? { description: e.note } : {}),
      },
    })),
  };

  const cover = entries.find((e) => !e.is_flagged && e.place.google_place_id)?.place;
  const eyebrow = [categoryLabel(list.category), city.name].join(" · ");
  const header = (
    <>
      <Link href={`/${city.slug}`} className="inline-block text-sm font-semibold text-muted mb-4">
        &larr; {city.is_multi ? "Lists across cities" : `${city.name} lists`}
      </Link>
      <CoverPhoto
        place={cover ? { name: cover.name, neighborhood: cover.neighborhood, googlePlaceId: cover.google_place_id, photoUrl: null } : undefined}
        color={swatch(list.title)}
        className="h-40 sm:h-48 rounded-[var(--radius-card)] mb-5"
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        <span className="absolute left-4 bottom-4 h-7 px-3 rounded-full bg-paper/95 text-[11px] font-bold tracking-[0.12em] uppercase inline-flex items-center">
          {eyebrow}
        </span>
        {list.is_anchor && (
          <span className="absolute right-4 top-4 h-7 px-3 rounded-full bg-gold-soft text-gold text-[11px] font-bold tracking-[0.1em] uppercase inline-flex items-center">
            The canon
          </span>
        )}
      </CoverPhoto>
      {!list.is_public && (
        <div className="mb-4 rounded-xl bg-accent-wash border border-accent-line px-4 py-3 text-sm flex flex-wrap items-center gap-3">
          <span className="flex-1">Only you can see this list until you publish it.</span>
          {isOwner && <PublishControls listId={list.id} isPublic={false} entryCount={entries.length} compact />}
        </div>
      )}
      {isOwner ? (
        <>
          <h1 className="sr-only">{list.title}</h1>
          <InlineListText listId={list.id} field="title" initial={list.title} className="font-display text-[38px] md:text-[46px] leading-[1.02] tracking-tight font-extrabold" />
          <InlineListText listId={list.id} field="description" initial={list.description ?? ""} className="font-display italic text-[19px] leading-snug text-ink-2" />
        </>
      ) : (
        <>
          <h1 className="font-display text-[38px] md:text-[46px] leading-[1.02] tracking-tight font-extrabold mb-3">{list.title}</h1>
          {list.description && <p className="font-display italic text-[19px] leading-snug text-ink-2 mb-4">{list.description}</p>}
        </>
      )}
      {d.copiedFrom && (
        <p className="text-sm text-muted mb-4">
          Remixed from <Link href={`/${d.copiedFrom.city_slug}/${d.copiedFrom.slug}`} className="underline">{d.copiedFrom.title}</Link>
        </p>
      )}
      {list.source_url && (
        <p className="text-sm text-muted mb-4">
          Based on{" "}
          <a href={list.source_url} target="_blank" rel="noopener nofollow ugc" className="underline font-semibold text-ink-2">
            {list.source_name ?? new URL(list.source_url).hostname}
          </a>
          . Visit the original for their write-ups.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2.5 mt-2 mb-4">
        <VoteControl kind="list" id={list.id} score={list.score} initial={vs.listVote} />
        <SaveButton listId={list.id} initial={vs.saved} cityName={city.name} />
        <CopyButton listId={list.id} signedIn={!!viewer} />
        {isOwner && (
          <Link href={`/lists/${list.id}/edit`} className="inline-flex items-center h-11 px-4 rounded-full border border-line-2 bg-paper text-sm font-semibold">
            Tags &amp; settings
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 py-3 border-y border-line mb-3">
        <Link href={`/u/${owner.username}`} className="flex items-center gap-2.5 flex-1 min-w-0 hover:text-ink">
          <Avatar name={owner.display_name} url={owner.avatar_url} seed={owner.id} />
          <span className="flex flex-col min-w-0">
            <span className="font-semibold truncate">{owner.display_name}</span>
            <span className="text-[13px] text-muted">
              @{owner.username} · {stats.follower_count.toLocaleString("en-US")} {stats.follower_count === 1 ? "follower" : "followers"}
            </span>
          </span>
        </Link>
        {!isOwner && <FollowButton profileId={owner.id} initial={vs.followsOwner} />}
      </div>
      <p className="text-[13px] text-muted leading-relaxed">
        {entries.length} {entries.length === 1 ? "place" : "places"} · {list.save_count.toLocaleString("en-US")}{" "}
        {list.save_count === 1 ? "save" : "saves"} · Updated {timeAgo(list.updated_at)} · Ranked live by Keeper votes. Downvoted picks
        sink, and enough downvotes vote a place off entirely.
      </p>
      {list.tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          {list.tags.map((t) => (
            <Link key={t} href={`/${city.slug}?tag=${encodeURIComponent(t)}`} className="text-[13px] font-semibold px-3 py-1.5 rounded-full bg-sand">
              {t}
            </Link>
          ))}
        </div>
      )}
    </>
  );

  const footer = (
    <>
      {survival != null && (
        <div className="mt-8 p-5 rounded-[var(--radius-card)] border border-line bg-paper">
          <div className="font-display text-[30px] font-extrabold text-accent">{survival}% picks survive</div>
          <p className="mt-1 text-sm leading-normal text-ink-2">
            {owner.display_name.split(" ")[0]}&apos;s track record: of their picks across {stats.list_count}{" "}
            {stats.list_count === 1 ? "list" : "lists"}, this share has held up under Keeper votes.
          </p>
        </div>
      )}
      <Comments listId={list.id} listOwnerId={owner.id} comments={comments} viewer={viewer?.profile ?? null} />
    </>
  );

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ListBody
        entries={entries} entryVotes={vs.entryVotes} center={{ lat: city.lat, lng: city.lng }} header={header}
        footer={footer}
        owner={isOwner ? { listId: list.id, cityId: city.id, cityName: city.name } : undefined}
        myPlaces={viewer ? vs.myPlaces : null}
      />
    </main>
  );
}
