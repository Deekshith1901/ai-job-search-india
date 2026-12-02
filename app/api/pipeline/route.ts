import { NextRequest, NextResponse } from "next/server";
import { generateJSON, LLMError } from "@/lib/gemini";
import { enforceGrounding } from "@/lib/grounding";
import { checkAccess } from "@/lib/guard";
import { getRequestUserId } from "@/lib/request-auth";
import { analyzePrompt, parseProfilePrompt, reviewPrompt, revisePrompt, SYSTEM, tailorPrompt } from "@/lib/prompts";
import { AnalysisSchema, ProfileSchema, RequestSchema, ReviewSchema, TailoredSchema } from "@/lib/schemas";

// Check Vercel's current Hobby function limit; each stage is one Gemini call so it stays short.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!(await getRequestUserId(req))) {
    return NextResponse.json({ error: "Sign in to continue" }, { status: 401 });
  }
  const publicMode = process.env.PUBLIC_MODE === "true";
  const access = checkAccess(req, { allowPublicMode: true });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const apiKey = publicMode ? req.headers.get("x-gemini-api-key")?.trim() : undefined;
  if (publicMode && (!apiKey || apiKey.length > 512)) {
    return NextResponse.json({ error: "Enter a valid Gemini API key" }, { status: 400 });
  }

  let parsed;
  try {
    parsed = RequestSchema.safeParse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", details: parsed.error.flatten() }, { status: 400 });
  }
  const body = parsed.data;

  try {
    switch (body.stage) {
      case "parse-profile": {
        const profile = await generateJSON({
          system: SYSTEM,
          prompt: parseProfilePrompt(body.resumeText),
          schema: ProfileSchema,
          apiKey,
        });
        return NextResponse.json({ profile });
      }
      case "analyze": {
        const analysis = await generateJSON({
          system: SYSTEM,
          prompt: analyzePrompt(body.jobDescription, body.profile),
          schema: AnalysisSchema,
          apiKey,
        });
        return NextResponse.json({ analysis });
      }
      case "tailor": {
        const draft = await generateJSON({
          system: SYSTEM,
          prompt: tailorPrompt(body.profile, body.analysis),
          schema: TailoredSchema,
          apiKey,
        });
        return NextResponse.json(enforceGrounding(body.profile, draft));
      }
      case "review": {
        const review = await generateJSON({
          system: SYSTEM,
          prompt: reviewPrompt(body.profile, body.analysis, body.tailored),
          schema: ReviewSchema,
          apiKey,
        });
        return NextResponse.json({ review });
      }
      case "revise": {
        const revised = await generateJSON({
          system: SYSTEM,
          prompt: revisePrompt(body.profile, body.analysis, body.tailored, body.review),
          schema: TailoredSchema,
          apiKey,
        });
        return NextResponse.json(enforceGrounding(body.profile, revised));
      }
    }
  } catch (err) {
    if (err instanceof LLMError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("pipeline error", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
