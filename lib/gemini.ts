import { z } from "zod";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export class LLMError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

interface GenerateOptions<T> {
  system: string;
  prompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  maxAttempts?: number;
  apiKey?: string;
}

function extractJSON(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  return JSON.parse(cleaned);
}

async function callGemini(system: string, prompt: string, apiKey?: string): Promise<string> {
  const key = apiKey ?? process.env.GEMINI_API_KEY;
  if (!key) throw new LLMError("GEMINI_API_KEY is not configured", 500);
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const res = await fetch(`${BASE}/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
    }),
    signal: AbortSignal.timeout(50_000),
  });

  if (res.status === 429) throw new LLMError("Gemini free-tier rate limit hit. Wait a minute and retry.", 429);
  if (res.status === 503) {
    throw new LLMError("Gemini is temporarily unavailable (503). Wait a minute and retry; Adzuna credentials do not affect Gemini.", 503);
  }
  if (!res.ok) throw new LLMError(`Gemini request failed (${res.status})`, 502);

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!text) throw new LLMError("Gemini returned an empty response");
  return text;
}

/** Calls Gemini, parses JSON, validates with zod; retries with the validation error as feedback. */
export async function generateJSON<T>({ system, prompt, schema, maxAttempts = 2, apiKey }: GenerateOptions<T>): Promise<T> {
  let feedback = "";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const text = await callGemini(system, prompt + feedback, apiKey);
    try {
      return schema.parse(extractJSON(text));
    } catch (err) {
      if (attempt === maxAttempts) throw new LLMError("Model returned invalid JSON after retries");
      const reason = err instanceof Error ? err.message.slice(0, 500) : "invalid JSON";
      feedback = `\n\nYour previous output was invalid (${reason}). Return ONLY valid JSON matching the schema.`;
    }
  }
  throw new LLMError("Unreachable");
}
