"use client";

import { useEffect } from "react";

/**
 * Scrolls to the element matching window.location.hash after the page mounts.
 * Needed because Next.js App Router can navigate to the page before the server
 * component finishes streaming, so the element isn't in the DOM when the
 * browser's native anchor scroll fires.
 */
export function ScrollToHash() {
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  return null;
}
