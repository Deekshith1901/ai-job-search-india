import { NextRequest, NextResponse } from "next/server";
import { AdzunaError, AdzunaSearchSchema, searchAdzuna } from "@/lib/adzuna";
import { checkAccess } from "@/lib/guard";
import { getRequestUserId } from "@/lib/request-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

export async function GET(req: NextRequest) {
  if (!(await getRequestUserId(req))) {
    return NextResponse.json({ error: "Sign in to search jobs" }, { status: 401 });
  }
  const access = checkAccess(req, { allowPublicMode: true });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  const parsed = AdzunaSearchSchema.safeParse({
    role: req.nextUrl.searchParams.get("role"),
    location: req.nextUrl.searchParams.get("location") ?? "",
    schedule: req.nextUrl.searchParams.get("schedule"),
    opportunity: req.nextUrl.searchParams.get("opportunity"),
    country: req.nextUrl.searchParams.get("country"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a role, location, and valid job filters." }, { status: 400 });
  }

  try {
    const result = await searchAdzuna(parsed.data);
    return NextResponse.json({ ...result, checkedAt: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof AdzunaError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("job search route failed", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Could not reach Adzuna. Please try again shortly." }, { status: 502 });
  }
}
