import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — Savepoint",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-6 py-16">
        {/* Header */}
        <div className="mb-10">
          <Link href="/" className="text-sm text-muted-foreground hover:text-primary transition-colors">
            ← Back to Savepoint
          </Link>
          <h1 className="mt-6 text-4xl font-bold tracking-tight">Terms of Service</h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: March 1, 2026</p>
        </div>

        <div className="prose prose-sm prose-invert max-w-none space-y-8 text-foreground/90 leading-relaxed">

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">1. Acceptance of Terms</h2>
            <p>
              By creating an account or using Savepoint, you agree to these Terms of Service. If you do not
              agree, please do not use the service. We may update these terms from time to time — continued
              use after changes constitutes acceptance.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">2. What Savepoint Is</h2>
            <p>
              Savepoint is a game tracking platform that lets you log, rate, and review video games; follow
              other players; and build lists of games. It is provided for personal, non-commercial use.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">3. Your Account</h2>
            <p>
              You are responsible for keeping your account credentials secure. You must be at least 13 years
              old to use Savepoint. You may not create accounts on behalf of others or use automated means to
              create accounts.
            </p>
            <p>
              You may delete your account at any time from Settings → Profile. Deletion permanently removes
              your profile and all associated data.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">4. User Content</h2>
            <p>
              You retain ownership of content you create (reviews, lists, etc.). By posting content you grant
              Savepoint a non-exclusive, royalty-free license to display and distribute that content within
              the platform. You are solely responsible for content you post.
            </p>
            <p>You agree not to post content that is:</p>
            <ul className="list-disc list-inside space-y-1 text-foreground/80 ml-2">
              <li>Illegal, harmful, or threatening</li>
              <li>Harassing, abusive, or discriminatory</li>
              <li>Spam, malware, or phishing attempts</li>
              <li>In violation of any third-party intellectual property rights</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">5. Prohibited Uses</h2>
            <p>You may not use Savepoint to:</p>
            <ul className="list-disc list-inside space-y-1 text-foreground/80 ml-2">
              <li>Scrape, crawl, or systematically download content</li>
              <li>Reverse engineer or attempt to gain unauthorized access to any part of the service</li>
              <li>Interfere with or disrupt the platform or its servers</li>
              <li>Impersonate other users or misrepresent your identity</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">6. Third-Party Services</h2>
            <p>
              Savepoint integrates with third-party services including IGDB (Twitch), Steam, PlayStation
              Network, Xbox, Discord, and Google for game data and authentication. Your use of those services
              is subject to their respective terms and privacy policies.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">7. Disclaimers</h2>
            <p>
              Savepoint is provided &quot;as is&quot; without warranties of any kind. We do not guarantee
              uninterrupted availability or that the service will be error-free. Game data is sourced from
              third-party APIs and may occasionally be inaccurate or incomplete.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">8. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by law, Savepoint and its operators shall not be liable for
              any indirect, incidental, or consequential damages arising from your use of the service.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">9. Termination</h2>
            <p>
              We reserve the right to suspend or terminate accounts that violate these terms or that we
              determine, in our sole discretion, are harmful to the platform or its users.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">10. Contact</h2>
            <p>
              Questions about these terms? Reach out via the contact information on our website.
            </p>
          </section>

        </div>

        <div className="mt-12 pt-8 border-t border-border flex items-center justify-between text-sm text-muted-foreground">
          <Link href="/" className="hover:text-primary transition-colors">Savepoint</Link>
          <Link href="/privacy" className="hover:text-primary transition-colors">Privacy Policy →</Link>
        </div>
      </div>
    </div>
  );
}
