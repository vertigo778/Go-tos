import Link from "next/link";
import { getCities, getViewer } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { PlusIcon, SearchIcon } from "@/components/icons";

export async function Header() {
  const [viewer, cities] = await Promise.all([getViewer(), getCities()]);
  const home = cities.find((c) => c.id === viewer?.profile.home_city_id) ?? cities.find((c) => c.is_launched) ?? cities[0];
  return (
    <header className="border-b border-line">
      <nav className="mx-auto max-w-[1200px] px-6 py-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/" className="font-display font-bold text-2xl tracking-tight">
          Go-Tos<span className="text-accent">.</span>
        </Link>
        <div className="flex gap-5 text-[15px] font-medium flex-1">
          {home && <Link href={`/${home.slug}`}>{home.name}</Link>}
          <Link href="/cities" className="text-muted">Explore cities</Link>
          {viewer && <Link href="/saved" className="text-muted">Saved</Link>}
        </div>
        <form action="/search" className="flex items-center gap-2 border border-line-2 rounded-full px-3.5 py-2 text-sm text-muted min-w-[220px]">
          <SearchIcon />
          <input
            type="search"
            name="q"
            placeholder="Search lists, places, people"
            aria-label="Search"
            className="border-0 outline-none bg-transparent text-ink w-full"
          />
        </form>
        {viewer ? (
          <div className="flex items-center gap-3">
            <Link
              href="/lists/new"
              className="h-10 px-4 rounded-full bg-ink text-white hover:text-white text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <PlusIcon /> New list
            </Link>
            <Link href={`/u/${viewer.profile.username}`} aria-label="Your profile">
              <Avatar name={viewer.profile.display_name} url={viewer.profile.avatar_url} seed={viewer.id} />
            </Link>
          </div>
        ) : (
          <Link href="/login" className="h-10 px-4 rounded-full border border-line-2 text-sm font-semibold inline-flex items-center">
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}
