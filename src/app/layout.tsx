import type { Metadata } from "next";
import { Archivo, Newsreader } from "next/font/google";
import Link from "next/link";
import { Header, Logo } from "@/components/header";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"] });
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: ["500", "600", "800"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Go-Tos: the best of every city, by the people who know it", template: "%s · Go-Tos" },
  description:
    "Public lists of the best restaurants, hotels and things to do in every city. Voted on by the community, list by list and pick by pick.",
  openGraph: { siteName: "Go-Tos", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${newsreader.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Header />
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line bg-paper">
          <div className="mx-auto max-w-[1200px] px-6 py-10 flex flex-wrap gap-8 justify-between">
            <div className="max-w-[420px]">
              <Logo className="text-2xl" />
              <p className="font-display italic text-lg text-ink-2 mt-2">The best of every city, decided by the people who know it.</p>
              <p className="text-sm text-muted mt-2">Lists only. No star ratings, no paid placement. A pick can never be bought.</p>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted content-start">
              <Link href="/cities">Explore cities</Link>
              <Link href="/import/link">Import from a link</Link>
              <Link href="/import/google-maps">Import from Google Maps</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
