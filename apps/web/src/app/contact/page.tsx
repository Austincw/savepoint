import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "./contact-form";
import { Footer } from "@/components/layout/footer";

export const metadata: Metadata = {
  title: "Contact — Savepoint",
};

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex-1 mx-auto w-full max-w-lg px-6 py-16">
        <div className="mb-10">
          <Link
            href="/"
            className="text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            ← Back to Savepoint
          </Link>
          <h1 className="mt-6 text-4xl font-bold tracking-tight">
            Get in touch
          </h1>
          <p className="mt-2 text-muted-foreground">
            Have a question, bug report, or feedback? Send a message and I&apos;ll
            get back to you.
          </p>
        </div>

        <ContactForm />
      </div>
      <Footer />
    </div>
  );
}
