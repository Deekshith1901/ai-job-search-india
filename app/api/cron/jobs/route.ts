import { NextRequest, NextResponse } from "next/server";
import { AdzunaSearchSchema, searchAdzuna } from "@/lib/adzuna";
import { sendJobDigestEmail } from "@/lib/job-digest-email";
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
  let notificationsSent = 0;
  let notificationsPending = 0;
  const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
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
          email_notification_sent_at: null,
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

      const { data: pendingMatches, error: pendingError } = await db
        .from("background_job_matches")
        .select("id, title, company, location, job_url")
        .eq("user_id", preference.user_id)
        .is("email_notification_sent_at", null)
        .order("created_at", { ascending: true })
        .limit(20);
      if (pendingError) throw new Error("Could not load new matches for email alerts.");
      if (pendingMatches && pendingMatches.length > 0) {
        if (!emailConfigured) {
          notificationsPending += pendingMatches.length;
          throw new Error("New matches are saved, but email alerts are not configured.");
        }
        const { data: authUser, error: userError } = await db.auth.admin.getUserById(preference.user_id);
        const recipient = authUser.user?.email;
        if (userError || !recipient) throw new Error("Could not find an email address for this account.");

        await sendJobDigestEmail(
          recipient,
          search.data.role,
          pendingMatches.map((job) => ({
            title: job.title,
            company: job.company,
            location: job.location,
            jobUrl: job.job_url,
          })),
        );
        const { error: markError } = await db
          .from("background_job_matches")
          .update({ email_notification_sent_at: new Date().toISOString() })
          .in("id", pendingMatches.map((job) => job.id));
        if (markError) throw new Error("Email was sent, but its delivery status could not be saved.");
        notificationsSent += pendingMatches.length;
      }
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

  return NextResponse.json({ processed, failed, saved, notificationsSent, notificationsPending });
}
