import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { handleRouteError } from "@/lib/auth/handle-error";
import { hashStaffPasswordResetToken } from "@/lib/auth/staff-password-reset";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  token: z.string().min(32).max(256),
  password: z.string().min(8).max(128),
});

export async function POST(request: NextRequest) {
  try {
    const limit = checkRateLimit(request, "staff-password-reset-confirm", {
      limit: 10,
      windowMs: 60 * 60 * 1000,
    });
    if (limit.limited) return rateLimitResponse(limit);

    const { token, password } = schema.parse(await request.json().catch(() => ({})));
    const supabase = createAdminClient();
    const { data: claimedRows, error: claimError } = await supabase.rpc(
      "consume_staff_password_reset",
      { p_token_hash: hashStaffPasswordResetToken(token) },
    );
    if (claimError) throw claimError;

    const claim = Array.isArray(claimedRows) ? claimedRows[0] : null;
    if (!claim?.reset_user_id) {
      return NextResponse.json(
        { error: "This password reset link is invalid or has expired." },
        { status: 400 },
      );
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(
      claim.reset_user_id,
      { password },
    );
    if (updateError) {
      await supabase
        .from("staff_password_resets")
        .update({ consumed_at: null })
        .eq("id", claim.reset_id);
      throw updateError;
    }

    return NextResponse.json({ message: "Password updated successfully." });
  } catch (error) {
    return handleRouteError(error);
  }
}
