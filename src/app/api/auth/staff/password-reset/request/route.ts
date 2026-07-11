import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { handleRouteError } from "@/lib/auth/handle-error";
import {
  createStaffPasswordResetToken,
  STAFF_PASSWORD_RESET_TTL_MINUTES,
} from "@/lib/auth/staff-password-reset";
import { sendStaffPasswordResetEmail } from "@/lib/email/brevo-email";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

const genericResponse = {
  message: "If this email belongs to a staff account, a password reset link has been sent.",
};

export async function POST(request: NextRequest) {
  try {
    const ipLimit = checkRateLimit(request, "staff-password-reset-ip", {
      limit: 8,
      windowMs: 60 * 60 * 1000,
    });
    if (ipLimit.limited) return rateLimitResponse(ipLimit);

    const { email } = schema.parse(await request.json().catch(() => ({})));
    const emailLimit = checkRateLimit(request, "staff-password-reset-email", {
      limit: 3,
      windowMs: 60 * 60 * 1000,
      key: email,
    });
    if (emailLimit.limited) return rateLimitResponse(emailLimit);

    const supabase = createAdminClient();
    const { data: usersResult, error: usersError } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (usersError) throw usersError;

    const user = usersResult.users.find(
      (candidate) => candidate.email?.trim().toLowerCase() === email,
    );
    if (!user) return NextResponse.json(genericResponse);

    const { data: staffUser, error: staffError } = await supabase
      .from("staff_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (staffError) throw staffError;
    if (!staffUser) return NextResponse.json(genericResponse);

    const now = new Date();
    await supabase
      .from("staff_password_resets")
      .delete()
      .lt("expires_at", now.toISOString());
    await supabase
      .from("staff_password_resets")
      .update({ consumed_at: now.toISOString() })
      .eq("user_id", user.id)
      .is("consumed_at", null);

    const { token, tokenHash } = createStaffPasswordResetToken();
    const expiresAt = new Date(
      now.getTime() + STAFF_PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
    ).toISOString();
    const { data: resetRow, error: insertError } = await supabase
      .from("staff_password_resets")
      .insert({ user_id: user.id, token_hash: tokenHash, expires_at: expiresAt })
      .select("id")
      .single();
    if (insertError) throw insertError;

    const resetUrl = new URL("/staff/reset-password", request.nextUrl.origin);
    resetUrl.searchParams.set("token", token);

    try {
      await sendStaffPasswordResetEmail({
        to: email,
        resetUrl: resetUrl.toString(),
        expiresMinutes: STAFF_PASSWORD_RESET_TTL_MINUTES,
      });
    } catch (emailError) {
      await supabase.from("staff_password_resets").delete().eq("id", resetRow.id);
      console.error("[staff password reset email]", emailError);
      return NextResponse.json(
        { error: "Password reset email service is unavailable. Please try again shortly." },
        { status: 502 },
      );
    }

    return NextResponse.json(genericResponse);
  } catch (error) {
    return handleRouteError(error);
  }
}
