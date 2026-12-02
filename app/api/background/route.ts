import { NextRequest, NextResponse } from "next/server";
import { AdzunaSearchSchema } from "@/lib/adzuna";
import { checkAccess } from "@/lib/guard";
import { ProfileSchema } from "@/lib/schemas";
import { getRequestUserId } from "@/lib/request-auth";
import { getSupabase } from "@/lib/supabase";
import { z } from "zod";

const SaveSchema = z.object({
  enabled: z.boolean(),
  profile: ProfileSchema,
  search: AdzunaSearchSchema,
});

export const dynamic = "force-dynamic";

async function authorize(req: NextRequest) {
  const userId = await getRequestUserId(req);
  if (!userId) return { response: NextResponse.json({ error: "Sign in to continue" }, { status: 401 }) };
  const access = checkAccess(req, { allowPublicMode: true });
  if (!access.ok) return { response: NextResponse.json({ error: access.error }, { status: access.status }) };
  const db = getSupabase();
  if (!db) return { response: NextResponse.json({ error: "Background search needs server-side Supabase configuration." }, { status: 501 }) };
  return { userId, db };
}

export async function GET(req: NextRequest) {
  const auth = await authorize(req);
  if ("response" in auth) return auth.response;

  const [preferences, matches] = await Promise.all([
    auth.db.from("job_search_preferences")
      .select("enabled, role, location, country, schedule, opportunity, last_checked_at, last_error")
      .eq("user_id", auth.userId)
      .maybeSingle(),
    auth.db.from("background_job_matches")
      .select("id, external_id, title, company, location, description, job_url, listing_created_at, contract_time, contract_type, salary_min, salary_max, created_at")
      .eq("user_id", auth.userId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (preferences.error || matches.error) {
    console.error("background search read failed", preferences.error?.code ?? matches.error?.code ?? "unknown");
    return NextResponse.json({ error: "Could not load background search data. Check the Supabase schema setup." }, { status: 500 });
  }

  return NextResponse.json({
    preferences: preferences.data ? {
      enabled: preferences.data.enabled,
      role: preferences.data.role,
      location: preferences.data.location,
      country: preferences.data.country,
      schedule: preferences.data.schedule,
      opportunity: preferences.data.opportunity,
      lastCheckedAt: preferences.data.last_checked_at,
      lastError: preferences.data.last_error,
    } : null,
    matches: (matches.data ?? []).map((job) => ({
      id: job.id,
      listing: {
        id: job.external_id,
        title: job.title,
        company: job.company,
        location: job.location,
        description: job.description,
        url: job.job_url,
        created: job.listing_created_at ?? "",
        contractTime: job.contract_time ?? "",
        contractType: job.contract_type ?? "",
        salaryMin: job.salary_min,
        salaryMax: job.salary_max,
        source: "Adzuna",
      },
      foundAt: job.created_at,
    })),
  }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req);
  if ("response" in auth) return auth.response;
  const parsed = SaveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid background search settings." }, { status: 400 });

  const { profile, search, enabled } = parsed.data;
  const { error } = await auth.db.from("job_search_preferences").upsert({
    user_id: auth.userId,
    profile,
    role: search.role,
    location: search.location,
    country: search.country,
    schedule: search.schedule,
    opportunity: search.opportunity,
    enabled,
    updated_at: new Date().toISOString(),
    last_error: null,
  }, { onConflict: "user_id" });
  if (error) {
    console.error("background search save failed", error.code);
    return NextResponse.json({ error: "Could not save background search settings. Check the Supabase schema setup." }, { status: 500 });
  }
  return NextResponse.json({ enabled });
}

export async function DELETE(req: NextRequest) {
  const auth = await authorize(req);
  if ("response" in auth) return auth.response;

  const matches = await auth.db.from("background_job_matches").delete().eq("user_id", auth.userId);
  if (matches.error) {
    console.error("background match deletion failed", matches.error.code);
    return NextResponse.json({ error: "Could not delete the saved matches." }, { status: 500 });
  }
  const preferences = await auth.db.from("job_search_preferences").delete().eq("user_id", auth.userId);
  if (preferences.error) {
    console.error("background preference deletion failed", preferences.error.code);
    return NextResponse.json({ error: "Matches were deleted, but the saved profile copy could not be deleted." }, { status: 500 });
  }
  return NextResponse.json({ deleted: true });
}
