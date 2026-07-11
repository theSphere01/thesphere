import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth/guards";
import { handleRouteError } from "@/lib/auth/handle-error";
import { LANDS } from "@/lib/constants";
import { getEgyptDateString } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    await requireAdmin();

    const supabase = createAdminClient();
    const today = getEgyptDateString();
    const recentCutoff = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString();
    const [sessionsResult, pointsResult, scheduleResult] = await Promise.all([
      supabase
        .from("sessions")
        .select("id", { count: "exact", head: true })
        .eq("status", "active"),
      supabase
        .from("points_log")
        .select("points_awarded, created_at")
        .gte("created_at", recentCutoff)
        .limit(5000),
      supabase
        .from("daily_land_schedule")
        .select("land_id, is_open")
        .eq("schedule_date", today),
    ]);

    if (sessionsResult.error) throw sessionsResult.error;
    if (pointsResult.error) throw pointsResult.error;
    if (scheduleResult.error) throw scheduleResult.error;

    const pointsToday = (pointsResult.data ?? [])
      .filter((entry) => getEgyptDateString(new Date(entry.created_at)) === today)
      .reduce((sum, entry) => sum + Number(entry.points_awarded ?? 0), 0);
    const scheduleByLand = new Map(
      (scheduleResult.data ?? []).map((entry) => [entry.land_id, entry.is_open]),
    );
    const landsOpen = LANDS.filter((land) => scheduleByLand.get(land.id) ?? true).length;

    return NextResponse.json({
      active: sessionsResult.count ?? 0,
      points_today: pointsToday,
      lands_open: landsOpen,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
