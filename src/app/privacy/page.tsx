import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Savepoint",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-6 py-16">
        {/* Header */}
        <div className="mb-10">
          <Link href="/" className="text-sm text-muted-foreground hover:text-primary transition-colors">
            ← Back to Savepoint
          </Link>
          <h1 className="mt-6 text-4xl font-bold tracking-tight">Privacy Policy</h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: March 1, 2026</p>
        </div>

        <div className="prose prose-sm prose-invert max-w-none space-y-8 text-foreground/90 leading-relaxed">

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">1. Overview</h2>
            <p>
              Savepoint (&quot;we&quot;, &quot;us&quot;) is committed to protecting your privacy. This policy
              explains what data we collect, how we use it, and your rights. By using Savepoint you agree to
              the practices described here.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">2. Data We Collect</h2>

            <h3 className="text-base font-medium text-foreground/90">Account data</h3>
            <p>
              When you register we collect your email address and a hashed password (if using
              email/password sign-up). OAuth sign-ups (Google, Discord, Twitch) provide your name, email,
              and profile photo from the provider — we store only what is needed to create your account.
            </p>

            <h3 className="text-base font-medium text-foreground/90">Profile data</h3>
            <p>
              Display name, username, bio, location, website, and avatar image — all optional and set by
              you in Settings.
            </p>

            <h3 className="text-base font-medium text-foreground/90">Game activity</h3>
            <p>
              Game logs (play status, rating, playtime, dates), written reviews, lists, and follows you
              create on the platform.
            </p>

            <h3 className="text-base font-medium text-foreground/90">Platform account data</h3>
            <p>
              If you link a Steam, PlayStation, or Xbox account, we store your platform username, external
              ID, and OAuth tokens (encrypted at rest) to sync achievements and playtime. You can unlink
              any platform account at any time from Settings → Linked Accounts.
            </p>

            <h3 className="text-base font-medium text-foreground/90">Usage data</h3>
            <p>
              Standard server logs (IP address, browser, pages visited) for security and debugging.
              We do not use analytics trackers or sell this data.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">3. How We Use Your Data</h2>
            <ul className="list-disc list-inside space-y-1 text-foreground/80 ml-2">
              <li>To provide and improve the Savepoint service</li>
              <li>To display your public profile and activity to other users</li>
              <li>To sync game achievements from linked platform accounts</li>
              <li>To send notifications you have opted into</li>
              <li>To investigate abuse, fraud, or security incidents</li>
            </ul>
            <p>We do not sell your personal data to third parties.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">4. Data Sharing</h2>
            <p>We share data only with the services required to operate Savepoint:</p>
            <ul className="list-disc list-inside space-y-1 text-foreground/80 ml-2">
              <li><strong>Supabase</strong> — database and file storage hosting</li>
              <li><strong>Vercel</strong> — application hosting and deployment</li>
              <li><strong>Upstash</strong> — caching and rate-limiting (no personal data stored)</li>
              <li><strong>IGDB / Twitch</strong> — game metadata (no user data sent)</li>
              <li><strong>Steam, PlayStation, Xbox</strong> — only when you explicitly link an account</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">5. Public vs. Private Data</h2>
            <p>
              Your profile, game logs, reviews, and lists are public by default. You can mark individual
              logs as private from the log modal, and lists can be set to private when creating or editing
              them. Your email address and password hash are never exposed publicly.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">6. Data Retention & Deletion</h2>
            <p>
              You can permanently delete your account at any time from Settings → Profile → Danger zone.
              Deletion removes your profile, game logs, reviews, lists, linked accounts, and all other
              personal data. Cached or backed-up data may persist for up to 30 days after deletion.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">7. Cookies & Sessions</h2>
            <p>
              We use a single session cookie to keep you signed in. No advertising or tracking cookies are
              used. You can clear this cookie by signing out.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">8. Security</h2>
            <p>
              Passwords are hashed with bcrypt and never stored in plaintext. OAuth tokens for linked
              platform accounts are encrypted at rest using AES-256-GCM. All data is transmitted over
              HTTPS. Despite these measures, no system is 100% secure — please use a strong unique
              password.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">9. Children&apos;s Privacy</h2>
            <p>
              Savepoint is not directed at children under 13. We do not knowingly collect personal data
              from children under 13. If you believe a child has provided us personal data, please contact
              us and we will delete it promptly.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">10. Contact</h2>
            <p>
              Questions or concerns about this policy? Reach out via the contact information on our website.
            </p>
          </section>

        </div>

        <div className="mt-12 pt-8 border-t border-border flex items-center justify-between text-sm text-muted-foreground">
          <Link href="/" className="hover:text-primary transition-colors">Savepoint</Link>
          <Link href="/terms" className="hover:text-primary transition-colors">Terms of Service →</Link>
        </div>
      </div>
    </div>
  );
}
