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
      <div className="flex items-center gap-2 text-[12px] mb-3">
        <Link href={`/${city.slug}`} className="font-semibold text-muted whitespace-nowrap">
          &larr; {city.is_multi ? "Lists across cities" : `${city.name} lists`}
        </Link>
        <span className="hidden sm:inline text-faint">/</span>
        <span className="hidden sm:inline font-bold tracking-[0.1em] uppercase text-muted truncate">{eyebrow}</span>
        {list.is_anchor && (
          <span className="ml-auto shrink-0 whitespace-nowrap h-6 px-2.5 rounded-full bg-gold-soft text-gold text-[10.5px] font-bold tracking-[0.1em] uppercase inline-flex items-center">
            The canon
          </span>
        )}
      </div>
      {!list.is_public && (
        <div className="mb-3 rounded-lg bg-accent-wash border border-accent-line px-3 py-2 text-[13px] flex flex-wrap items-center gap-3">
          <span className="flex-1">Only you can see this list until you publish it.</span>
          {isOwner && <PublishControls listId={list.id} isPublic={false} entryCount={entries.length} compact />}
        </div>
      )}
      <div className="flex gap-4 items-start">
        <CoverPhoto
          place={cover ? { name: cover.name, neighborhood: cover.neighborhood, googlePlaceId: cover.google_place_id, photoUrl: null } : undefined}
          color={swatch(list.title)}
          className="hidden sm:block shrink-0 w-[84px] h-[84px] rounded-xl"
        />
        <div className="min-w-0 flex-1">
          {isOwner ? (
            <>
              <h1 className="sr-only">{list.title}</h1>
              <InlineListText listId={list.id} field="title" initial={list.title} className="font-display text-[28px] md:text-[32px] leading-[1.08] tracking-tight font-bold" />
              <InlineListText listId={list.id} field="description" initial={list.description ?? ""} className="font-display italic text-[16px] leading-snug text-ink-2" />
            </>
          ) : (
            <>
              <h1 className="font-display text-[28px] md:text-[32px] leading-[1.08] tracking-tight font-bold mb-1">{list.title}</h1>
              {list.description && <p className="font-display italic text-[16px] leading-snug text-ink-2">{list.description}</p>}
            </>
          )}
        </div>
      </div>
      {(d.copiedFrom || list.source_url) && (
        <p className="text-[12.5px] text-muted mt-2">
          {d.copiedFrom && (
            <>
              Remixed from <Link href={`/${d.copiedFrom.city_slug}/${d.copiedFrom.slug}`} className="underline">{d.copiedFrom.title}</Link>.{" "}
            </>
          )}
          {list.source_url && (
            <>
              Based on{" "}
              <a href={list.source_url} target="_blank" rel="noopener nofollow ugc" className="underline font-semibold text-ink-2">
                {list.source_name ?? new URL(list.source_url).hostname}
              </a>
              . Visit the original for their write-ups.
            </>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-3 text-[13px] text-muted">
        <Link href={`/u/${owner.username}`} className="flex items-center gap-2 min-w-0 hover:text-ink">
          <Avatar name={owner.display_name} url={owner.avatar_url} seed={owner.id} size={24} />
          <span className="font-semibold text-ink truncate">{owner.display_name}</span>
        </Link>
        <span>
          · {stats.follower_count.toLocaleString("en-US")} {stats.follower_count === 1 ? "follower" : "followers"} · {entries.length}{" "}
          {entries.length === 1 ? "place" : "places"} · {list.save_count.toLocaleString("en-US")} {list.save_count === 1 ? "save" : "saves"} · Updated{" "}
          {timeAgo(list.updated_at)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <VoteControl kind="list" id={list.id} score={list.score} initial={vs.listVote} />
        <SaveButton listId={list.id} initial={vs.saved} cityName={city.name} />
        <CopyButton listId={list.id} signedIn={!!viewer} />
        {!isOwner && <FollowButton profileId={owner.id} initial={vs.followsOwner} />}
        {isOwner && (
          <Link href={`/lists/${list.id}/edit`} className="inline-flex items-center h-9 px-3.5 rounded-full border border-line-2 bg-paper text-[13px] font-semibold">
            Tags &amp; settings
          </Link>
        )}
      </div>
      {list.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {list.tags.map((t) => (
            <Link key={t} href={`/${city.slug}?tag=${encodeURIComponent(t)}`} className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-sand text-ink-2">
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
        <div className="mt-6 mx-2 p-4 rounded-xl border border-line bg-paper">
          <div className="font-display text-[22px] font-bold text-accent">{survival}% picks survive</div>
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
