import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy · Go-Tos",
  description: "What Go-Tos collects, why, and how to get it deleted.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        Go-Tos is a place to make and share lists of places in cities. This policy explains what we
        collect when you use go-tos.vercel.app, why, and what you can do about it. We keep it short
        because we collect very little.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details.</strong> Your email address. If you sign in with Google, we also
          receive your name and profile photo from Google. We only request the basic
          &ldquo;email&rdquo; and &ldquo;profile&rdquo; scopes, and never get access to your Gmail,
          Drive or contacts, and signing in never gives us your saved Google Maps places.
        </li>
        <li>
          <strong>What you post.</strong> Your username, bio, lists, the places and notes on them,
          comments, votes, follows and saves.
        </li>
        <li>
          <strong>Google Takeout imports.</strong> If you upload a saved-places CSV, we read it to
          build a draft list. We keep the places you import, not the file.
        </li>
        <li>
          <strong>Google Maps imports.</strong> If you install our browser add-on and click import, it opens
          Google Maps in your browser, reads your saved lists and shows them to you on the import page. Only
          the lists you choose to import are sent to us. The add-on does nothing at other times, and never sees
          or sends your Google password or cookies. If you paste a link to a shared list instead, we read that
          list from Google.
        </li>
        <li>
          <strong>Technical data.</strong> Our hosting provider records standard request logs (such
          as IP address, browser and time) to run and protect the service.
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To sign you in and keep you signed in.</li>
        <li>To show your public lists, profile, comments and votes to other people.</li>
        <li>To rank lists and build city pages.</li>
        <li>To prevent spam and abuse.</li>
      </ul>
      <p>We don&apos;t sell your data, show ads, or use it to train AI models.</p>

      <h2>What is public</h2>
      <p>
        Your username, display name, photo, bio, public lists, comments and follow counts can be seen by
        anyone. Lists you mark private are visible only to you. Votes are counted publicly but not
        shown next to your name.
      </p>

      <h2>Cookies</h2>
      <p>
        We use only the cookies needed to keep you signed in. We don&apos;t use advertising or
        tracking cookies.
      </p>

      <h2>Who we share it with</h2>
      <p>We rely on a few service providers, who process data only to run Go-Tos:</p>
      <ul>
        <li>Supabase: database and sign-in.</li>
        <li>Vercel: hosting.</li>
        <li>
          Google: sign-in (if you choose it), and place search and maps. Place searches you type
          are sent to Google Maps Platform, under{" "}
          <a href="https://policies.google.com/privacy" className="underline">Google&apos;s Privacy Policy</a>.
        </li>
      </ul>
      <p>We may also disclose data if the law requires it.</p>

      <h2>Google user data</h2>
      <p>
        Go-Tos&apos;s use of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" className="underline">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. We use your Google name, email and photo only to
        create and show your Go-Tos account.
      </p>

      <h2>Keeping and deleting data</h2>
      <p>
        We keep your data while your account exists. You can edit or delete your lists and comments at
        any time. To delete your whole account and everything in it, email us at the support address
        shown on Go-Tos&apos;s Google sign-in screen and we&apos;ll do it within 30 days.
      </p>

      <h2>Children</h2>
      <p>Go-Tos isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we&apos;ll update the date above. For bigger changes we&apos;ll tell
        signed-in users on the site.
      </p>

      <p className="pt-6">
        See also our <Link href="/terms" className="underline">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
