import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import Link from "next/link";
import { Header } from "@/components/header";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Go-Tos: the best of every city, by the people who know it", template: "%s · Go-Tos" },
  description:
    "Public lists of the best restaurants, hotels and things to do in every city. Voted on by the community, list by list and pick by pick.",
  openGraph: { siteName: "Go-Tos", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Header />
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-[1200px] px-6 py-8 text-sm text-muted flex flex-wrap gap-x-6 gap-y-2">
            <span className="font-display font-bold text-ink">
              Go-Tos<span className="text-accent">.</span>
            </span>
            <span>Ranked by the community, never by ads.</span>
            <Link href="/cities">Cities</Link>
            <Link href="/import">Import from Google Maps</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
