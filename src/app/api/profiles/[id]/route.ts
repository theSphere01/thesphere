import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/guards";
import { handleRouteError } from "@/lib/auth/handle-error";
import { hasProfileAccess } from "@/lib/auth/profile-access";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = createAdminClient();
    const verifiedProfileAccess = hasProfileAccess(req, id);

    const [profileRes, badgesRes, leaderboardRes] = await Promise.all([
      // Public profile page is addressable by UUID — never return parent PII here.
      supabase
        .from("profiles")
        .select("id, name, age, avatar_url, total_points, season_points, visit_count, current_streak, lands_visited, last_visit_date, created_at")
        .eq("id", id)
        .single(),
      supabase
        .from("profile_badges")
        .select("*, badge:badge_definitions(*)")
        .eq("profile_id", id)
        .order("earned_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("id, total_points")
        .order("total_points", { ascending: false })
        .limit(200),
    ]);

    if (profileRes.error) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const allProfiles = leaderboardRes.data ?? [];
    const rankIndex = allProfiles.findIndex((p) => p.id === id);
    const rank = rankIndex >= 0 ? rankIndex + 1 : undefined;
    let discountCodes: unknown[] = [];
    let wristbandQr: string | null = null;

    if (verifiedProfileAccess) {
      const [codesRes, wristbandRes] = await Promise.all([
        supabase
          .from("discount_codes")
          .select("*")
          .eq("profile_id", id)
          .eq("is_used", false)
          .gte("valid_until", new Date().toISOString()),
        supabase
          .from("wristbands")
          .select("qr_code")
          .eq("profile_id", id)
          .eq("is_active", true)
          .limit(1)
          .maybeSingle(),
      ]);
      discountCodes = codesRes.data ?? [];
      wristbandQr = wristbandRes.data?.qr_code ?? null;
    }

    return NextResponse.json({
      data: {
        profile:       profileRes.data,
        badges:        badgesRes.data ?? [],
        discount_codes: discountCodes,
        wristband_qr:  wristbandQr,
        rank,
      },
    });
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;
    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from("profiles")
      .delete()
      .eq("id", id)
      .select("id, name")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    return NextResponse.json({ data: { deleted: true, profile: data } });
  } catch (err) {
    return handleRouteError(err);
  }
}
