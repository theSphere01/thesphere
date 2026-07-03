import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { AuthError } from "./guards";

export function handleRouteError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (typeof error === "object" && error !== null && "status" in error) {
    const status = Number((error as { status?: unknown }).status);
    const message = error instanceof Error ? error.message : "Request failed";
    if (status >= 400 && status < 500) {
      return NextResponse.json({ error: message }, { status });
    }
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Invalid request body", details: error.flatten() },
      { status: 400 },
    );
  }

  console.error("[route error]", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
