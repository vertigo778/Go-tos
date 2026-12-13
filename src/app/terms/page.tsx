import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service · Go-Tos",
  description: "The rules for using Go-Tos.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms cover your use of Go-Tos (go-tos.vercel.app). By using Go-Tos you agree to them. If
        you don&apos;t agree, please don&apos;t use the service.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be at least 13 years old.</li>
        <li>Keep your sign-in secure. You&apos;re responsible for what happens on your account.</li>
        <li>One person per account, and no impersonating anyone else.</li>
      </ul>

      <h2>Your content</h2>
      <p>
        You own the lists, notes and comments you post. By posting public content you give Go-Tos a
        worldwide, free licence to host, show, rank and share it on Go-Tos, and to let other users view
        it and copy public lists into their own accounts. This licence ends when you delete the
        content, except for copies other users already made.
      </p>

      <h2>Community rules</h2>
      <p>Don&apos;t post content that:</p>
      <ul>
        <li>is illegal, hateful, harassing or threatening;</li>
        <li>is spam, paid placement you don&apos;t disclose, or fake reviews;</li>
        <li>shares someone else&apos;s private information;</li>
        <li>infringes someone else&apos;s copyright or other rights.</li>
      </ul>
      <p>
        Don&apos;t try to manipulate votes or rankings, scrape the service at scale, or break or
        overload it. We may hide content, including through community downvotes, and suspend accounts
        that break these rules.
      </p>

      <h2>Place information</h2>
      <p>
        Place names, addresses and maps come from Google Maps Platform and are subject to the{" "}
        <a href="https://maps.google.com/help/terms_maps/" className="underline">Google Maps Terms of Service</a>.
        Places close and details change, so check before you go. Lists are opinions of their authors,
        not Go-Tos.
      </p>

      <h2>No warranty</h2>
      <p>
        Go-Tos is provided &ldquo;as is&rdquo;, without warranties of any kind. To the extent the law
        allows, Go-Tos isn&apos;t liable for indirect or consequential losses arising from your use of
        the service, or for anything that happens at a place you found on it.
      </p>

      <h2>Ending things</h2>
      <p>
        You can stop using Go-Tos at any time and ask us to delete your account (see the{" "}
        <Link href="/privacy" className="underline">Privacy Policy</Link>). We may change or shut down
        the service, or close accounts that break these terms.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. We&apos;ll change the date above, and for bigger changes we&apos;ll
        tell signed-in users on the site. Continuing to use Go-Tos means you accept the new terms.
      </p>
    </LegalPage>
  );
}
