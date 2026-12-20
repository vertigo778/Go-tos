import Link from "next/link";
import { getCities, getFollowingIds, getListCards, getViewer } from "@/lib/data";
import { ListGrid } from "@/components/list-card";
import { CoverPhoto } from "@/components/preview-tile";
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

  const cover = hotInCity.flatMap((l) => l.preview).find((p) => p.photoUrl) ?? hotInCity[0]?.preview[0];

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <section aria-labelledby="about-gotos" className="relative -mx-6 -mt-10 mb-14">
        <CoverPhoto place={cover} color="var(--color-bg)" className="h-[300px] sm:h-[400px]">
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/55 to-bg/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-bg via-transparent to-bg" />
        </CoverPhoto>
        <div className="relative -mt-28 sm:-mt-36 px-6 text-center">
          <h1 id="about-gotos" className="font-display text-[28px] sm:text-[40px] font-semibold leading-[1.25] tracking-tight text-ink">
            Keep the places you love.
            <br />
            Save the ones you want to go.
            <br />
            Tell your friends what&apos;s good in every city.
          </h1>
          <div className="mt-7 flex flex-col items-center gap-3">
            <Link
              href={viewer ? "/lists/new" : "/login"}
              className="h-11 px-7 rounded-md bg-accent text-on-accent hover:text-on-accent text-[15px] font-semibold tracking-wide inline-flex items-center"
            >
              {viewer ? "Make a list" : "Get started, it’s free!"}
            </Link>
            <p className="text-sm text-muted">Your social travel diary. Remember where you&apos;ve been, discover where to go next.</p>
          </div>
        </div>

        <div className="px-6 mt-12">
          <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-muted mb-3">Go-Tos lets you&hellip;</div>
          <ul className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["♡", "Keep your own Favorites and Want to Go lists, private until you share them."],
              ["▲", "Vote on every list, and on every pick inside it, so the best places rise."],
              ["☰", "Make lists of your go-to places, or import them from Google Maps or a link."],
              ["★", "Browse each city’s top lists by topic: food, things to do, nightlife and more."],
              ["✎", "Leave a note on each pick and talk it over with other Keepers."],
              ["◎", "Follow Keepers whose taste you trust and save the lists you want to keep."],
            ].map(([icon, body]) => (
              <li key={body} className="flex items-start gap-3 rounded-md bg-paper/80 px-4 py-3.5 text-[13px] leading-relaxed text-ink-2">
                <span aria-hidden className="text-accent w-4 text-center shrink-0">{icon}</span>
                <span>{body}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-faint mt-3">Lists only. No star ratings, no paid placement. A pick can never be bought.</p>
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
