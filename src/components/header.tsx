import Link from "next/link";
import { getCities, getViewer } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { NavLinks } from "@/components/nav-links";

export function Logo({ className = "text-[26px]" }: { className?: string }) {
  return (
    <span className={`font-display font-extrabold tracking-tight ${className}`}>
      Go-Tos<span className="text-accent">.</span>
    </span>
  );
}

export async function Header() {
  const [viewer, cities] = await Promise.all([getViewer(), getCities()]);
  const home = cities.find((c) => c.id === viewer?.profile.home_city_id) ?? cities.find((c) => c.is_launched) ?? cities[0];
  const links = [
    ...(home ? [{ href: `/${home.slug}`, label: home.name }] : []),
    { href: "/cities", label: "Explore" },
    ...(viewer ? [{ href: "/me", label: "My Go-Tos" }] : []),
  ];
  return (
    <header className="border-b border-line bg-paper">
      <nav className="mx-auto max-w-[1200px] px-6 py-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Link href="/" className="hover:text-ink">
          <Logo />
        </Link>
        <NavLinks links={links} />
        <form action="/search" className="flex items-center gap-2 bg-sand rounded-full px-3.5 py-2 text-sm text-muted min-w-[220px]">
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
              className="h-10 px-4 rounded-full bg-accent text-white hover:text-white hover:bg-accent-ink text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <PlusIcon /> New list
            </Link>
            <Link href="/me" aria-label="My Go-Tos dashboard" className="flex items-center gap-2 hover:text-ink">
              <Avatar name={viewer.profile.display_name} url={viewer.profile.avatar_url} seed={viewer.id} />
              <span className="hidden md:inline text-sm font-semibold">{viewer.profile.display_name.split(" ")[0]}</span>
            </Link>
          </div>
        ) : (
          <Link
            href="/login"
            className="h-10 px-4 rounded-full bg-accent text-white hover:text-white text-sm font-semibold inline-flex items-center"
          >
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}
