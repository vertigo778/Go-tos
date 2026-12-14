"use client";

import { useActionState } from "react";
import { updateProfile } from "@/app/actions";
import type { City, Profile } from "@/lib/types";

const input = "h-12 px-4 rounded-xl border border-line-2 outline-none focus:border-ink w-full";

export function ProfileForm({ profile, cities }: { profile: Profile; cities: City[] }) {
  const [state, action, pending] = useActionState(updateProfile, {});
  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Display name</span>
        <input name="display_name" defaultValue={profile.display_name} maxLength={60} required className={input} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Username</span>
        <input name="username" defaultValue={profile.username} pattern="[A-Za-z0-9_]{3,24}" required className={input} />
        <span className="text-xs text-muted">Your profile lives at /u/username.</span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Bio</span>
        <textarea name="bio" defaultValue={profile.bio ?? ""} maxLength={280} rows={3} className="px-4 py-3 rounded-xl border border-line-2 outline-none focus:border-ink" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Home city</span>
        <select name="home_city_id" defaultValue={profile.home_city_id ?? ""} className={input}>
          <option value="">None</option>
          {cities.filter((c) => !c.is_multi).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <span className="text-xs text-muted">Your home feed shows what&apos;s rising here.</span>
      </label>
      <button disabled={pending} className="h-12 rounded-full bg-accent text-on-accent font-semibold">{pending ? "Saving…" : "Save"}</button>
      {state.error && <p role="alert" className="text-accent text-sm">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-accent-ink">Saved.</p>}
    </form>
  );
}
