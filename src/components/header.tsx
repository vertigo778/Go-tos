import Link from "next/link";
import { getCities, getViewer } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { NavLinks } from "@/components/nav-links";
import { defaultCity } from "@/lib/city-guess";

export function Logo({ className = "text-[26px]" }: { className?: string }) {
  return (
    <span className={`font-display font-extrabold tracking-tight ${className}`}>
      Go-Tos<span className="text-accent">.</span>
    </span>
  );
}

export async function Header() {
  const [viewer, cities] = await Promise.all([getViewer(), getCities()]);
  const home = defaultCity(cities, viewer?.profile.home_city_id);
  const links = [
    ...(home ? [{ href: `/${home.slug}`, label: home.name, wideOnly: true }] : []),
    { href: "/cities", label: "Explore" },
    ...(viewer ? [{ href: "/me", label: "My Go-Tos" }] : []),
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85">
      <nav className="mx-auto max-w-[1200px] px-4 sm:px-6 py-3 flex items-center gap-x-3 sm:gap-x-5">
        <Link href="/" className="hover:text-ink shrink-0">
          <Logo className="text-[22px] sm:text-[26px]" />
        </Link>
        <NavLinks links={links} />
        <Link href="/search" aria-label="Search" className="md:hidden w-10 h-10 rounded-full bg-sand flex items-center justify-center text-muted shrink-0">
          <SearchIcon />
        </Link>
        <form action="/search" className="hidden md:flex items-center gap-2 bg-sand rounded-full px-3.5 py-2 text-sm text-muted min-w-[220px]">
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
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/lists/new"
              aria-label="New list"
              className="h-10 px-3 sm:px-4 rounded-full bg-accent text-on-accent hover:text-on-accent hover:bg-accent-ink text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <PlusIcon /> <span className="hidden sm:inline">New list</span>
            </Link>
            <Link href="/me" aria-label="My Go-Tos dashboard" className="flex items-center gap-2 hover:text-ink">
              <Avatar name={viewer.profile.display_name} url={viewer.profile.avatar_url} seed={viewer.id} />
              <span className="hidden md:inline text-sm font-semibold">{viewer.profile.display_name.split(" ")[0]}</span>
            </Link>
          </div>
        ) : (
          <Link
            href="/login"
            className="h-10 px-4 rounded-full bg-accent text-on-accent hover:text-on-accent text-sm font-semibold inline-flex items-center"
          >
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}
