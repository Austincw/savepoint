import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

// Root route — redirect to feed (auth'd) or games discovery (guests)
export default async function RootPage() {
  const session = await auth();
  if (session?.user?.id) {
    redirect("/feed");
  }
  redirect("/games");
}
