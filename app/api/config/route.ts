import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";
  return NextResponse.json(
    {
      publicMode: process.env.PUBLIC_MODE === "true",
      authConfigured: Boolean(supabaseUrl && supabaseAnonKey),
      jobSearchConfigured: Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
      emailNotificationsConfigured: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL),
      trackerConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
      backgroundSearchConfigured: Boolean(
        process.env.SUPABASE_URL &&
        process.env.SUPABASE_SERVICE_ROLE_KEY &&
        process.env.ADZUNA_APP_ID &&
        process.env.ADZUNA_APP_KEY &&
        process.env.CRON_SECRET,
      ),
      supabaseUrl,
      supabaseAnonKey,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
