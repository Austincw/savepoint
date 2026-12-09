"use server";

import { redirect } from "next/navigation";
import { signOut } from "@/lib/auth";

// Sign out, then go home on the CURRENT host.
//
// Don't use signOut({ redirectTo: "/" }): Auth.js turns that into an absolute URL
// using AUTH_URL / NEXTAUTH_URL when set, so a preview deployment whose env points
// at the production domain would send the user to production after signing out.
export async function signOutAction(): Promise<void> {
  await signOut({ redirect: false });
  redirect("/");
}
