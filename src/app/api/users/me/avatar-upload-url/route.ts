import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { createServiceClient, STORAGE_BUCKETS } from "@/lib/supabase";
import { z } from "zod";

export const runtime = "nodejs";

const schema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  ext: z.enum(["jpg", "jpeg", "png", "webp", "gif"]),
});

// GET /api/users/me/avatar-upload-url?contentType=image/jpeg&ext=jpg
// Returns a Supabase Storage signed upload URL valid for 60 seconds.
// Mobile app uploads directly to Supabase, then PATCHes /api/users/me with avatarUrl.
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const contentType = req.nextUrl.searchParams.get("contentType") ?? "";
  const ext = req.nextUrl.searchParams.get("ext") ?? "";

  const parsed = schema.safeParse({ contentType, ext });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid contentType or ext." }, { status: 400 });
  }

  const path = `${user.id}/avatar.${parsed.data.ext}`;
  const supabase = createServiceClient();

  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKETS.avatars)
    .createSignedUploadUrl(path, { upsert: true });

  if (error || !data) {
    console.error("[avatar-upload-url]", error);
    return NextResponse.json({ error: "Failed to generate upload URL." }, { status: 500 });
  }

  // Compute the public URL for the avatar after upload
  const publicUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(STORAGE_BUCKETS.avatars)}/${path.split("/").map(encodeURIComponent).join("/")}`;

  return NextResponse.json({
    uploadUrl: data.signedUrl,
    token: data.token,
    path,
    publicUrl,
  });
}
