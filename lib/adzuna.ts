import { z } from "zod";

export const AdzunaSearchSchema = z.object({
  role: z.string().trim().min(2).max(100),
  location: z.string().trim().max(100).default(""),
  schedule: z.enum(["full_time", "part_time"]),
  opportunity: z.enum(["job", "internship"]),
  country: z.enum(["in", "us", "gb", "au", "ca", "de", "fr", "nl", "nz", "sg", "za", "br", "at", "be", "ch", "es", "it", "pl", "ru"]),
});

export type AdzunaSearch = z.infer<typeof AdzunaSearchSchema>;

const AdzunaResponseSchema = z.object({
  count: z.number().optional(),
  results: z.array(z.object({
    id: z.union([z.string(), z.number()]),
    title: z.string(),
    description: z.string().nullish(),
    redirect_url: z.string().url(),
    created: z.string().nullish(),
    contract_time: z.string().nullish(),
    contract_type: z.string().nullish(),
    salary_min: z.number().nullish(),
    salary_max: z.number().nullish(),
    company: z.object({ display_name: z.string().nullish() }).nullish(),
    location: z.object({ display_name: z.string().nullish() }).nullish(),
  }).passthrough()).default([]),
}).passthrough();

export class AdzunaError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

function plainText(value: string) {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function isHttpUrl(value: string) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

export async function searchAdzuna(search: AdzunaSearch) {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) {
    throw new AdzunaError("Live job search is not configured on the server.", 503);
  }

  const containsIntern = /\b(?:intern|internship)\b/i.test(search.role);
  if (search.opportunity === "job" && containsIntern) {
    throw new AdzunaError("The target role includes “intern”. Choose Internship, or remove “intern” from the role to search jobs.", 400);
  }

  const queryRole = search.role.replace(/\b(?:intern|internship)\b/gi, " ").replace(/\s+/g, " ").trim();
  const params = new URLSearchParams({
    app_id: appId,
    app_key: appKey,
    results_per_page: "20",
    what: search.opportunity === "internship" ? `${queryRole || "internship"}${queryRole ? " internship" : ""}` : search.role,
    [search.schedule]: "1",
    max_days_old: "7",
    "content-type": "application/json",
  });
  if (search.location) params.set("where", search.location);
  if (search.opportunity === "job") params.set("what_exclude", "internship");

  async function fetchResults() {
    let response: Response;
    for (let attempt = 0; ; attempt++) {
      response = await fetch(`https://api.adzuna.com/v1/api/jobs/${search.country}/search/1?${params}`, {
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
      if (response.status !== 503 || attempt >= 1) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!response.ok) {
      const message = response.status === 503
        ? "Adzuna is temporarily unavailable (503), even after retrying. Please try again shortly."
        : `Adzuna job search failed (${response.status}). Please try again shortly.`;
      throw new AdzunaError(
        message,
        response.status === 429 ? 429 : 502,
      );
    }

    const parsed = AdzunaResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      console.error("Adzuna response shape mismatch", [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))]);
      throw new AdzunaError("Adzuna returned an unexpected response.");
    }
    return parsed.data;
  }

  try {
    let response = await fetchResults();
    let freshnessDays = 7;
    if (response.results.length === 0) {
      params.set("max_days_old", "30");
      response = await fetchResults();
      freshnessDays = 30;
    }
    const jobs = response.results.filter((job) => isHttpUrl(job.redirect_url)).map((job) => ({
      id: String(job.id),
      title: plainText(job.title),
      company: plainText(job.company?.display_name ?? "") || "Company not specified",
      location: plainText(job.location?.display_name ?? "") || search.location || "Location not specified",
      description: plainText(job.description ?? "").slice(0, 15_000),
      url: job.redirect_url,
      created: job.created ?? "",
      contractTime: job.contract_time ?? "",
      contractType: job.contract_type ?? "",
      salaryMin: job.salary_min ?? null,
      salaryMax: job.salary_max ?? null,
      source: "Adzuna",
    }));
    return { jobs, count: response.count ?? jobs.length, freshnessDays };
  } catch (error) {
    if (error instanceof AdzunaError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AdzunaError("Adzuna search timed out. Please try again.", 504);
    }
    console.error("Adzuna request failed", error instanceof Error ? error.name : "UnknownError");
    throw new AdzunaError("Could not reach Adzuna. Please try again shortly.", 502);
  }
}
