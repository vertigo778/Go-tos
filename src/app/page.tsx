import Link from "next/link";
import { getCities, getFollowingIds, getListCards, getViewer } from "@/lib/data";
import { ListGrid } from "@/components/list-card";
import { defaultCity } from "@/lib/city-guess";

export default async function Home() {
  const [viewer, cities] = await Promise.all([getViewer(), getCities()]);
  const homeCity = defaultCity(cities, viewer?.profile.home_city_id);
  const following = viewer ? await getFollowingIds(viewer.id) : [];

  const [fromFollowing, hotInCity, fresh] = await Promise.all([
    following.length ? getListCards({ ownerIds: following, order: "updated", limit: 9 }) : Promise.resolve([]),
    homeCity ? getListCards({ cityId: homeCity.id, order: "hot", limit: 9 }) : Promise.resolve([]),
    getListCards({ order: "new", limit: 6 }),
  ]);

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <section aria-labelledby="about-gotos" className="mb-14">
        <div className="text-[12px] font-bold tracking-[0.14em] uppercase text-accent mb-3">What Go-Tos is</div>
        <h1 id="about-gotos" className="font-display text-5xl md:text-6xl font-bold tracking-tight leading-[1.05] mb-4 max-w-[820px]">
          Your go-to places in every city, ranked by the people who know it.
        </h1>
        <p className="text-lg text-ink-2 leading-relaxed mb-8 max-w-[720px]">
          Go-Tos is a home for city lists: the tacos, coffee shops, hotels and sights that locals and travelers actually swear by.
          Anyone can make a list. The community votes on every list, and on every pick inside it, so the best places rise and the
          tired ones get voted off.
        </p>
        <ol className="grid gap-4 mb-8" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))" }}>
          {[
            ["Make a list", "Pick a city and add your go-tos. Import one from Google Maps or a link to start fast."],
            ["Vote on every pick", "Keepers vote lists up or down, and every place on them. Downvoted picks sink and can be voted off."],
            ["Find the canon", "Each city has an anchor list the community maintains together, plus the top lists by topic."],
            ["Keep your own", "Save lists you trust, follow Keepers, and track places in your private Favorites and Want to Go."],
          ].map(([title, body], i) => (
            <li key={title} className="rounded-[var(--radius-card)] border border-line bg-paper p-5">
              <div className="font-display text-2xl font-extrabold text-accent leading-none mb-2">{i + 1}</div>
              <div className="font-semibold mb-1">{title}</div>
              <p className="text-sm text-muted leading-relaxed">{body}</p>
            </li>
          ))}
        </ol>
        <p className="text-sm text-muted mb-6">Lists only. No star ratings, no paid placement. A pick can never be bought.</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href={viewer ? "/lists/new" : "/login"}
            className="h-12 px-6 rounded-full bg-accent text-on-accent hover:text-on-accent font-semibold inline-flex items-center"
          >
            {viewer ? "Make a list" : "Make your first list"}
          </Link>
          {homeCity && (
            <Link href={`/${homeCity.slug}`} className="h-12 px-6 rounded-full border border-line-2 font-semibold inline-flex items-center">
              Browse {homeCity.name}
            </Link>
          )}
          <Link href="/cities" className="h-12 px-4 font-semibold inline-flex items-center text-accent">
            All cities &rarr;
          </Link>
        </div>
      </section>

      {viewer && (
        <section className="mb-12">
          <h2 className="font-display text-[32px] font-semibold mb-5">From Keepers you follow</h2>
          <ListGrid
            lists={fromFollowing}
            showCity
            empty={
              <>
                You&apos;re not following anyone yet. Find Keepers on{" "}
                {homeCity ? <Link href={`/${homeCity.slug}`} className="text-accent font-semibold">{homeCity.name}&apos;s page</Link> : "a city page"}.
              </>
            }
          />
        </section>
      )}

      {homeCity && (
        <section className="mb-12">
          <div className="flex items-baseline gap-4 mb-5">
            <h2 className="font-display text-[32px] font-semibold flex-1">Rising in {homeCity.name}</h2>
            <Link href={`/${homeCity.slug}`} className="text-sm font-semibold text-accent">All {homeCity.name} lists</Link>
          </div>
          <ListGrid lists={hotInCity} />
        </section>
      )}

      <section>
        <h2 className="font-display text-[32px] font-semibold mb-5">Just published</h2>
        <ListGrid lists={fresh} showCity />
      </section>
    </main>
  );
}
