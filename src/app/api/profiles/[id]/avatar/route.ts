import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireProfileAccess } from "@/lib/auth/profile-access";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { handleRouteError } from "@/lib/auth/handle-error";
import { validateImageUpload } from "@/lib/uploads/images";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    requireProfileAccess(req, id);
    const limit = checkRateLimit(req, "avatar-upload", {
      limit: 10,
      windowMs: 60 * 60 * 1000,
      key: id,
    });
    if (limit.limited) return rateLimitResponse(limit);

    const supabase = createAdminClient();

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    const image = validateImageUpload(file, { label: "Avatar image", maxBytes: MAX_AVATAR_BYTES });
    if (!image.ok) {
      return NextResponse.json({ error: image.error }, { status: image.status });
    }

    const path = `avatars/${id}/avatar.${image.extension}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("sphere-media")
      .upload(path, buffer, {
        contentType: image.contentType,
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage
      .from("sphere-media")
      .getPublicUrl(path);

    const avatarUrl = urlData.publicUrl;

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", id);

    if (updateError) throw updateError;

    return NextResponse.json({ data: { avatar_url: avatarUrl } });
  } catch (err) {
    return handleRouteError(err);
  }
}
