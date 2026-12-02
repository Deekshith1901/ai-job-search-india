import { NextRequest } from "next/server";

// In-memory limiter is best-effort per serverless instance; private mode also uses the access-key gate.
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const MAX_HITS = 30;

export function checkAccess(
  req: NextRequest,
  options: { allowPublicMode?: boolean } = {},
): { ok: true } | { ok: false; status: number; error: string } {
  const required = process.env.APP_ACCESS_KEY;
  const publicMode = options.allowPublicMode && process.env.PUBLIC_MODE === "true";
  if (!publicMode && required && req.headers.get("x-access-key") !== required) {
    return { ok: false, status: 401, error: "Invalid access key" };
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_HITS) return { ok: false, status: 429, error: "Too many requests. Try again later." };
  recent.push(now);
  hits.set(ip, recent);
  return { ok: true };
}
