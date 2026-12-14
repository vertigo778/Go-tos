import Link from "next/link";
import { getCities, getFollowingIds, getListCards, getViewer } from "@/lib/data";
import { ListGrid } from "@/components/list-card";

export default async function Home() {
  const [viewer, cities] = await Promise.all([getViewer(), getCities()]);
  const homeCity = cities.find((c) => c.id === viewer?.profile.home_city_id) ?? cities.find((c) => c.is_launched) ?? cities[0];
  const following = viewer ? await getFollowingIds(viewer.id) : [];

  const [fromFollowing, hotInCity, fresh] = await Promise.all([
    following.length ? getListCards({ ownerIds: following, order: "updated", limit: 9 }) : Promise.resolve([]),
    homeCity ? getListCards({ cityId: homeCity.id, order: "hot", limit: 9 }) : Promise.resolve([]),
    getListCards({ order: "new", limit: 6 }),
  ]);

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      {!viewer && (
        <section className="mb-12 max-w-[760px]">
          <h1 className="font-display text-5xl md:text-6xl font-bold tracking-tight leading-[1.05] mb-4">
            The best of every city, by the people who know it.
          </h1>
          <p className="text-lg text-ink-2 leading-relaxed mb-6">
            Public lists of the places people actually go. The community votes on every list, and on every pick inside it, so the good stuff rises.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="h-12 px-6 rounded-full bg-accent text-white hover:text-white font-semibold inline-flex items-center">
              Make your first list
            </Link>
            {homeCity && (
              <Link href={`/${homeCity.slug}`} className="h-12 px-6 rounded-full border border-line-2 font-semibold inline-flex items-center">
                Browse {homeCity.name}
              </Link>
            )}
          </div>
        </section>
      )}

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
