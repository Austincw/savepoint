import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SessionProvider } from "@/components/session-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Savepoint",
    template: "%s | Savepoint",
  },
  description:
    "Track the games you've played, discover what to play next, and share your gaming journey with friends.",
  keywords: ["video games", "game tracking", "gaming journal", "game reviews", "backlog"],
  openGraph: {
    type: "website",
    siteName: "Savepoint",
    title: "Savepoint — Track your gaming journey",
    description: "The social platform for video game discovery, logging, and reviews.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Savepoint",
    description: "Track your gaming journey.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0E1A",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased overflow-x-clip`}
        suppressHydrationWarning
      >
        <SessionProvider>
          {children}
        </SessionProvider>
        <Toaster position="bottom-right" richColors theme="dark" />
      </body>
    </html>
  );
}
