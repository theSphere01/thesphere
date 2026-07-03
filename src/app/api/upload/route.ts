import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/guards";
import { handleRouteError } from "@/lib/auth/handle-error";
import { createImageStoragePath, validateImageUpload } from "@/lib/uploads/images";

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const folder = (formData.get("folder") as string | null) ?? "general";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const supabase = createAdminClient();
    const image = validateImageUpload(file, { label: "Upload" });
    if (!image.ok) {
      return NextResponse.json({ error: image.error }, { status: image.status });
    }

    const path = createImageStoragePath(folder, image.extension);
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("sphere-media")
      .upload(path, buffer, { contentType: image.contentType, upsert: false });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from("sphere-media").getPublicUrl(path);

    return NextResponse.json({ data: { url: data.publicUrl, path } });
  } catch (err) {
    return handleRouteError(err);
  }
}
