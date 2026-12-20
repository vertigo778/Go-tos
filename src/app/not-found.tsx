import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-[640px] px-6 pt-20 pb-16 text-center">
      <h1 className="font-display text-5xl font-bold mb-4">Not on any list</h1>
      <p className="text-ink-2 mb-8">We couldn&apos;t find that page. It may be private or deleted.</p>
      <Link href="/" className="h-12 px-6 rounded-full bg-accent text-on-accent hover:text-on-accent font-semibold inline-flex items-center">Back home</Link>
    </main>
  );
}
