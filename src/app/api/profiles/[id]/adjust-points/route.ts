import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { handleRouteError } from "@/lib/auth/handle-error";
import { createAdminClient } from "@/lib/supabase/admin";

const adjustmentSchema = z.object({
  delta: z.number().int().min(-100_000).max(100_000).refine((value) => value !== 0),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();

    const { id } = await params;
    const parsed = adjustmentSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "A non-zero whole-number delta is required." }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: current, error: lookupError } = await supabase
      .from("profiles")
      .select("id, total_points, season_points")
      .eq("id", id)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!current) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }

    const currentTotal = Number(current.total_points ?? 0);
    const currentSeason = Number(current.season_points ?? 0);
    const totalPoints = Math.max(0, currentTotal + parsed.data.delta);
    const seasonPoints = Math.max(0, currentSeason + parsed.data.delta);
    const appliedDelta = totalPoints - currentTotal;

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({ total_points: totalPoints, season_points: seasonPoints })
      .eq("id", id)
      .eq("total_points", currentTotal)
      .eq("season_points", currentSeason)
      .select("id, total_points, season_points")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updated) {
      return NextResponse.json(
        { error: "Points changed in another request. Refresh and try again." },
        { status: 409 },
      );
    }

    if (appliedDelta !== 0) {
      const { error: logError } = await supabase.from("points_log").insert({
        profile_id: id,
        rule_type: "manual_adjustment",
        points_awarded: appliedDelta,
        notes: "Manual admin adjustment",
      });
      if (logError) throw logError;
    }

    return NextResponse.json({ data: updated, applied_delta: appliedDelta });
  } catch (error) {
    return handleRouteError(error);
  }
}
