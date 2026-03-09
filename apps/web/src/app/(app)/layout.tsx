import { Suspense } from "react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";

// Navbar is async (fetches session + DB). Wrapping in Suspense gives React
// a stable placeholder during SSR streaming, preventing hydration mismatches.
function NavbarFallback() {
  return (
    <div className="sticky top-0 z-50 w-full h-14 bg-card/80 backdrop-blur-md border-b border-border" />
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <Suspense fallback={<NavbarFallback />}>
        <Navbar />
      </Suspense>
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
