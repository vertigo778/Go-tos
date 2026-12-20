import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCities, getViewer } from "@/lib/data";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/settings");
  const cities = await getCities();
  return (
    <main className="mx-auto max-w-[520px] px-6 pt-10 pb-16">
      <h1 className="font-display text-4xl font-bold tracking-tight mb-8">Your profile</h1>
      <ProfileForm profile={viewer.profile} cities={cities} />
    </main>
  );
}
