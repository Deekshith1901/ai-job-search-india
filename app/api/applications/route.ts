import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkAccess } from "@/lib/guard";
import { getRequestUserId } from "@/lib/request-auth";
import { getSupabase } from "@/lib/supabase";

const SaveSchema = z.object({
  company: z.string().max(200),
  title: z.string().max(200),
  fitScore: z.number().min(0).max(100).nullable(),
  jobUrl: z.string().max(500).optional(),
  result: z.unknown(),
});

export async function GET(req: NextRequest) {
  if (process.env.PUBLIC_MODE === "true") {
    return NextResponse.json({ error: "Tracker is disabled in public mode" }, { status: 404 });
  }
  const userId = await getRequestUserId(req);
  if (!userId) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 });
  const access = checkAccess(req);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const db = getSupabase();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 501 });

  const { data, error } = await db
    .from("applications")
    .select("id, created_at, company, title, fit_score, status, job_url, result")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ applications: data });
}

export async function POST(req: NextRequest) {
  if (process.env.PUBLIC_MODE === "true") {
    return NextResponse.json({ error: "Tracker is disabled in public mode" }, { status: 404 });
  }
  const userId = await getRequestUserId(req);
  if (!userId) return NextResponse.json({ error: "Sign in to continue" }, { status: 401 });
  const access = checkAccess(req);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const db = getSupabase();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 501 });

  const parsed = SaveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { company, title, fitScore, jobUrl, result } = parsed.data;

  const { data, error } = await db
    .from("applications")
    .insert({ user_id: userId, company, title, fit_score: fitScore, job_url: jobUrl ?? null, result })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ id: data.id });
}
