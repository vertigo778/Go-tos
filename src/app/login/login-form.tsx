"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ next, googleEnabled }: { next: string; googleEnabled: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  return (
    <div className="flex flex-col gap-4">
      {state === "sent" ? (
        <div className="rounded-xl bg-accent-wash border border-accent-line p-4">
          Check <strong>{email}</strong> for a sign-in link. It works once and expires in an hour.
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setState("sending");
            const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
            if (error) {
              setError(error.message);
              setState("error");
            } else setState("sent");
          }}
        >
          <label className="text-sm font-semibold" htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 px-4 rounded-xl border border-line-2 outline-none focus:border-ink"
            placeholder="you@example.com"
          />
          <button disabled={state === "sending"} className="h-12 rounded-full bg-accent text-on-accent font-semibold">
            {state === "sending" ? "Sending…" : "Email me a sign-in link"}
          </button>
          {state === "error" && <p role="alert" className="text-accent text-sm">{error}</p>}
        </form>
      )}
      {googleEnabled && (
        <>
          <div className="text-center text-sm text-muted">or</div>
          <button
            className="h-12 rounded-full border border-line-2 font-semibold"
            onClick={() => createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } })}
          >
            Continue with Google
          </button>
        </>
      )}
    </div>
  );
}
