import { NextRequest, NextResponse } from "next/server";
import { AdzunaSearchSchema, searchAdzuna } from "@/lib/adzuna";
import { ProfileSchema } from "@/lib/schemas";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Background scheduler is not configured." }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getSupabase();
  if (!db) return NextResponse.json({ error: "Server-side Supabase is not configured." }, { status: 503 });
  const { data: preferences, error } = await db
    .from("job_search_preferences")
    .select("user_id, profile, role, location, country, schedule, opportunity")
    .eq("enabled", true)
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .limit(20);
  if (error) {
    console.error("background search preferences query failed", error.code);
    return NextResponse.json({ error: "Could not load background search preferences." }, { status: 500 });
  }

  let processed = 0;
  let failed = 0;
  let saved = 0;
  for (const preference of preferences ?? []) {
    const profile = ProfileSchema.safeParse(preference.profile);
    const search = AdzunaSearchSchema.safeParse({
      role: preference.role,
      location: preference.location,
      country: preference.country,
      schedule: preference.schedule,
      opportunity: preference.opportunity,
    });
    const checkedAt = new Date().toISOString();
    if (!profile.success || !search.success) {
      failed++;
      await db.from("job_search_preferences").update({
        last_checked_at: checkedAt,
        last_error: "Saved profile or search settings are invalid.",
      }).eq("user_id", preference.user_id);
      continue;
    }

    try {
      const { jobs } = await searchAdzuna(search.data);
      if (jobs.length > 0) {
        const rows = jobs.map((job) => ({
          user_id: preference.user_id,
          source: "adzuna",
          external_id: job.id,
          title: job.title,
          company: job.company,
          location: job.location,
          description: job.description,
          job_url: job.url,
          listing_created_at: Number.isFinite(Date.parse(job.created)) ? new Date(job.created).toISOString() : null,
          contract_time: job.contractTime || null,
          contract_type: job.contractType || null,
          salary_min: job.salaryMin,
          salary_max: job.salaryMax,
        }));
        const { error: saveError } = await db.from("background_job_matches")
          .upsert(rows, { onConflict: "user_id,source,external_id", ignoreDuplicates: true });
        if (saveError) throw new Error("Could not save matching listings.");
        saved += rows.length;
      }
      const { error: updateError } = await db.from("job_search_preferences").update({
        last_checked_at: checkedAt,
        last_error: null,
      }).eq("user_id", preference.user_id);
      if (updateError) throw new Error("Could not update search status.");
      processed++;
    } catch (jobError) {
      failed++;
      const message = jobError instanceof Error ? jobError.message : "Background search failed.";
      console.error("background search failed for user", preference.user_id, message);
      await db.from("job_search_preferences").update({
        last_checked_at: checkedAt,
        last_error: message.slice(0, 200),
      }).eq("user_id", preference.user_id);
    }
  }

  return NextResponse.json({ processed, failed, saved });
}
