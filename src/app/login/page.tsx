import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/data";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const nextRaw = typeof sp.next === "string" ? sp.next : "/";
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";
  if (await getViewer()) redirect(next);
  return (
    <main className="mx-auto max-w-[420px] px-6 pt-16 pb-16">
      <h1 className="font-display text-4xl font-bold tracking-tight mb-2">Sign in to Go-Tos</h1>
      <p className="text-ink-2 mb-8">Make lists, vote, follow Keepers and save lists for your trips. New here? The same link creates your account.</p>
      {sp.error && <p role="alert" className="mb-4 text-accent text-sm">That link didn&apos;t work or has expired. Try again.</p>}
      <LoginForm next={next} googleEnabled={process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true"} />
    </main>
  );
}
