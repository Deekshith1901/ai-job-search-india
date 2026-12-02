"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import example from "@/data/profile.example.json";
import { ProfileSchema, type Analysis, type Profile, type Review, type Tailored } from "@/lib/schemas";

type Stage = "parse-profile" | "analyze" | "tailor" | "review" | "revise";
interface AppConfig {
  publicMode: boolean;
  authConfigured: boolean;
  jobSearchConfigured: boolean;
  backgroundSearchConfigured: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
}
interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
  created: string;
  contractTime: string;
  contractType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  source: string;
}
interface BackgroundMatch {
  id: string;
  listing: JobListing;
  foundAt: string;
}
interface Result {
  analysis: Analysis;
  review: Review;
  tailored: Tailored;
  warnings: string[];
}

const SEARCH_SOURCES = [
  { label: "LinkedIn", query: "site:linkedin.com/jobs/" },
  { label: "Naukri", query: "site:naukri.com/job-listings" },
  { label: "Unstop", query: "site:unstop.com/jobs" },
  { label: "Glassdoor", query: "site:glassdoor.com/Job" },
  { label: "Indeed", query: "site:indeed.com/jobs OR site:indeed.com/viewjob" },
  { label: "Internshala", query: "site:internshala.com/internships OR site:internshala.com/job" },
  { label: "Wellfound", query: "site:wellfound.com/jobs" },
  { label: "Company career sites", query: "site:jobs.lever.co OR site:boards.greenhouse.io OR site:jobs.ashbyhq.com OR inurl:careers" },
];

async function call<T>(
  stage: Stage,
  token: string,
  credential: string,
  publicMode: boolean,
  body: Record<string, unknown>,
): Promise<T> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    authorization: `Bearer ${token}`,
  };
  if (publicMode) headers["x-gemini-api-key"] = credential;
  else headers["x-access-key"] = credential;
  const res = await fetch("/api/pipeline", {
    method: "POST",
    headers,
    body: JSON.stringify({ stage, ...body }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json as T;
}

function localKey(userId: string, key: string) {
  return `jobforge.${userId}.${key}`;
}

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

const PASSWORD_SYMBOLS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

function getPasswordPolicyError(password: string): string | null {
  const missing: string[] = [];
  if (!/[a-z]/.test(password)) missing.push("a lowercase letter");
  if (!/[A-Z]/.test(password)) missing.push("an uppercase letter");
  if (!/[0-9]/.test(password)) missing.push("a number");
  if (![...PASSWORD_SYMBOLS].some((symbol) => password.includes(symbol))) missing.push("a special character");
  return missing.length ? `Add ${missing.join(", ")} to your password.` : null;
}

export default function Home() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [authClient, setAuthClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<"sign-in" | "sign-up" | "verify">("sign-in");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [geminiKey, setGeminiKey] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [location, setLocation] = useState("");
  const [country, setCountry] = useState("in");
  const [schedule, setSchedule] = useState<"full_time" | "part_time">("full_time");
  const [opportunity, setOpportunity] = useState<"job" | "internship">("job");
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [backgroundReady, setBackgroundReady] = useState(false);
  const [backgroundSaving, setBackgroundSaving] = useState(false);
  const [backgroundMatches, setBackgroundMatches] = useState<BackgroundMatch[]>([]);
  const [backgroundLastChecked, setBackgroundLastChecked] = useState("");
  const [backgroundLastError, setBackgroundLastError] = useState("");
  const [backgroundMessage, setBackgroundMessage] = useState("");
  const [jd, setJd] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [stage, setStage] = useState<Stage | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [saveMsg, setSaveMsg] = useState("");

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    fetch("/api/config")
      .then(async (res) => {
        if (!res.ok) throw new Error(`Configuration request failed (${res.status})`);
        return (await res.json()) as AppConfig;
      })
      .then(async (nextConfig) => {
        if (!active) return;
        setConfig(nextConfig);
        if (!nextConfig.authConfigured) {
          setAuthReady(true);
          return;
        }
        const client = createClient(nextConfig.supabaseUrl, nextConfig.supabaseAnonKey);
        setAuthClient(client);
        const { data } = await client.auth.getSession();
        if (!active) return;
        setSession(data.session);
        setAuthReady(true);
        const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
          setSession(nextSession);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
      })
      .catch((e: unknown) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Could not load configuration");
          setAuthReady(true);
        }
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setProfile(null);
      setResumeText("");
      setAnalysis(null);
      setResult(null);
      setJobs([]);
      setBackgroundEnabled(false);
      setBackgroundMatches([]);
      setBackgroundReady(false);
      setGeminiKey("");
      setAccessKey("");
      return;
    }
    try {
      const savedProfile = localStorage.getItem(localKey(session.user.id, "profile"));
      const savedResume = localStorage.getItem(localKey(session.user.id, "resume"));
      const parsed = savedProfile ? ProfileSchema.safeParse(JSON.parse(savedProfile)) : null;
      setProfile(parsed?.success ? parsed.data : null);
      setResumeText(savedResume ?? (parsed?.success ? JSON.stringify(parsed.data, null, 2) : ""));
      if (parsed?.success) {
        const role = parsed.data.experience[0]?.role ?? "";
        setTargetRole(role);
        if (/\b(?:intern|internship)\b/i.test(role)) setOpportunity("internship");
      }
      setGeminiKey(localStorage.getItem(localKey(session.user.id, "geminiKey")) ?? "");
      setAccessKey(localStorage.getItem(localKey(session.user.id, "accessKey")) ?? "");
    } catch {
      setProfile(null);
      setResumeText("");
    }
  }, [session]);

  useEffect(() => {
    if (!session || !config?.backgroundSearchConfigured) {
      setBackgroundReady(true);
      return;
    }
    let active = true;
    setBackgroundReady(false);
    fetch("/api/background", {
      headers: { authorization: `Bearer ${session.access_token}`, "x-access-key": accessKey },
      cache: "no-store",
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? `Could not load background search (${response.status})`);
        if (!active) return;
        setBackgroundEnabled(Boolean(data.preferences?.enabled));
        setBackgroundMatches(data.matches ?? []);
        setBackgroundLastChecked(data.preferences?.lastCheckedAt ?? "");
        setBackgroundLastError(data.preferences?.lastError ?? "");
      })
      .catch((e: unknown) => {
        if (active) setBackgroundMessage(e instanceof Error ? e.message : "Could not load background search");
      })
      .finally(() => {
        if (active) setBackgroundReady(true);
      });
    return () => { active = false; };
  }, [session, config?.backgroundSearchConfigured, accessKey]);

  function saveResumeText(value: string) {
    setResumeText(value);
    if (session) {
      try {
        localStorage.setItem(localKey(session.user.id, "resume"), value);
      } catch {
        setNotice("Browser storage is unavailable; resume text will not be saved after this visit.");
      }
    }
  }

  function saveCredential(kind: "geminiKey" | "accessKey", value: string) {
    if (kind === "geminiKey") setGeminiKey(value);
    else setAccessKey(value);
    if (session) {
      try {
        localStorage.setItem(localKey(session.user.id, kind), value);
      } catch {
        setNotice("Browser storage is unavailable; this key will not be saved after this visit.");
      }
    }
  }

  async function searchJobs() {
    if (!session || !targetRole.trim()) {
      setError("Enter a target role before searching.");
      return;
    }
    setError("");
    setNotice("");
    setJobs([]);
    setJobsLoading(true);
    try {
      const params = new URLSearchParams({
        role: targetRole.trim(),
        location: location.trim(),
        country,
        schedule,
        opportunity,
      });
      const response = await fetch(`/api/jobs?${params}`, {
        headers: { authorization: `Bearer ${session.access_token}`, "x-access-key": accessKey },
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? `Job search failed (${response.status})`);
      setJobs(data.jobs as JobListing[]);
      if (data.freshnessDays > 7 && data.jobs.length > 0) {
        setNotice("No matching listings were found in the last 7 days, so results were expanded to postings up to 30 days old. Confirm each listing is still open.");
      }
      if (data.jobs.length === 0) setNotice("No matching recent listings found. Try a broader role or location.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not search live jobs");
    } finally {
      setJobsLoading(false);
    }
  }

  function useListing(job: JobListing) {
    setJobUrl(job.url);
    setJd(job.description);
    setAnalysis(null);
    setResult(null);
    setNotice("Listing summary copied below. Open the source listing and paste its full job description before analyzing.");
    document.getElementById("job-description")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function saveBackgroundSearch(enabled: boolean) {
    if (!session || !profile || !config) return;
    if (enabled && !backgroundEnabled && !window.confirm(
      "Enable daily background search? JobForge will save your parsed profile and these search filters in Supabase, then add matching Adzuna listings to a review queue. It will not submit applications.",
    )) return;
    setBackgroundMessage("");
    setBackgroundSaving(true);
    try {
      const response = await fetch("/api/background", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${session.access_token}`,
          "x-access-key": accessKey,
        },
        body: JSON.stringify({
          enabled,
          profile,
          search: { role: targetRole, location, country, schedule, opportunity },
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? `Could not save background search (${response.status})`);
      setBackgroundEnabled(enabled);
      setBackgroundMessage(enabled ? "Daily background search is enabled." : "Daily background search is paused.");
    } catch (e) {
      setBackgroundMessage(e instanceof Error ? e.message : "Could not save background search");
    } finally {
      setBackgroundSaving(false);
    }
  }

  async function deleteBackgroundData() {
    if (!session || !window.confirm("Delete the Supabase copy of your parsed profile, preferences, and background job queue? This does not delete your browser-local resume.")) return;
    setBackgroundMessage("");
    setBackgroundSaving(true);
    try {
      const response = await fetch("/api/background", {
        method: "DELETE",
        headers: { authorization: `Bearer ${session.access_token}`, "x-access-key": accessKey },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? `Could not delete background data (${response.status})`);
      setBackgroundEnabled(false);
      setBackgroundMatches([]);
      setBackgroundLastChecked("");
      setBackgroundLastError("");
      setBackgroundMessage("Saved profile copy and background queue deleted.");
    } catch (e) {
      setBackgroundMessage(e instanceof Error ? e.message : "Could not delete background data");
    } finally {
      setBackgroundSaving(false);
    }
  }

  async function signIn(provider: "google" | "github") {
    if (!authClient) return;
    setError("");
    try {
      const { error: signInError } = await authClient.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin },
      });
      if (signInError) setError(signInError.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not start ${provider} sign-in`);
    }
  }

  async function submitEmailAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authClient) return;
    setError("");
    setAuthMessage("");
    const email = authEmail.trim();
    setAuthBusy(true);
    try {
      if (authMode === "sign-up") {
        const passwordPolicyError = getPasswordPolicyError(authPassword);
        if (passwordPolicyError) {
          setError(passwordPolicyError);
          return;
        }
        if (authPassword !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        const { data, error: signUpError } = await authClient.auth.signUp({
          email,
          password: authPassword,
          options: { emailRedirectTo: window.location.origin },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          setAuthMessage("Account created. Email confirmation is disabled in Supabase; enable Confirm email to require a verification code for new accounts.");
          return;
        }
        setAuthMode("verify");
        setVerificationCode("");
        setAuthMessage("We sent a verification code. Check your inbox or resend it below.");
        return;
      }

      const { error: signInError } = await authClient.auth.signInWithPassword({ email, password: authPassword });
      if (signInError) throw signInError;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Email sign-in failed");
    } finally {
      setAuthBusy(false);
    }
  }

  async function verifyEmailCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authClient) return;
    setError("");
    setAuthMessage("");
    setAuthBusy(true);
    try {
      const { error: verifyError } = await authClient.auth.verifyOtp({
        email: authEmail.trim(),
        token: verificationCode.trim(),
        type: "email",
      });
      if (verifyError) throw verifyError;
      setAuthMessage("Email verified successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not verify this code");
    } finally {
      setAuthBusy(false);
    }
  }

  async function resendVerificationCode() {
    if (!authClient) return;
    setError("");
    setAuthMessage("");
    setAuthBusy(true);
    try {
      const { error: resendError } = await authClient.auth.resend({
        type: "signup",
        email: authEmail.trim(),
      });
      if (resendError) throw resendError;
      setAuthMessage(`A new verification code was sent to ${authEmail.trim()}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not resend the verification code");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    if (!authClient) return;
    const { error: signOutError } = await authClient.auth.signOut();
    if (signOutError) setError(signOutError.message);
  }

  async function extractPdf(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("PDF must be 10 MB or smaller.");
      return;
    }
    setStage("parse-profile");
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
      const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      if (document.numPages > 100) throw new Error("PDFs must contain 100 pages or fewer.");
      const pages: string[] = [];
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
      }
      const text = pages.join("\n").trim();
      if (text.length < 40) throw new Error("No readable text found. This may be a scanned PDF; use a text-based PDF or type your details.");
      saveResumeText(text.slice(0, 45000));
      setNotice("PDF text extracted in your browser. Review it, then create your profile.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this PDF");
    } finally {
      setStage(null);
    }
  }

  async function parseProfile() {
    if (!session || !config) return;
    setError("");
    setNotice("");
    if (resumeText.trim().length < 40) {
      setError("Enter resume or work-history details first.");
      return;
    }
    const credential = config.publicMode ? geminiKey.trim() : accessKey;
    if (config.publicMode && !credential) {
      setError("Enter your Gemini API key to process your resume.");
      return;
    }
    setStage("parse-profile");
    try {
      const { profile: parsed } = await call<{ profile: Profile }>(
        "parse-profile",
        session.access_token,
        credential,
        config.publicMode,
        { resumeText: resumeText.slice(0, 45000) },
      );
      setProfile(parsed);
      const role = parsed.experience[0]?.role ?? "";
      setTargetRole(role);
      if (/\b(?:intern|internship)\b/i.test(role)) setOpportunity("internship");
      try {
        localStorage.setItem(localKey(session.user.id, "profile"), JSON.stringify(parsed));
      } catch {
        setNotice("Profile created, but browser storage is unavailable.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create your profile");
    } finally {
      setStage(null);
    }
  }

  async function analyzeJob() {
    if (!session || !config || !profile) return;
    setError("");
    setNotice("");
    setAnalysis(null);
    setResult(null);
    if (jd.trim().length < 40) {
      setError("Paste at least 40 characters of the job description.");
      return;
    }
    const credential = config.publicMode ? geminiKey.trim() : accessKey;
    if (config.publicMode && !credential) {
      setError("Enter your Gemini API key to continue.");
      return;
    }
    setStage("analyze");
    try {
      const response = await call<{ analysis: Analysis }>(
        "analyze",
        session.access_token,
        credential,
        config.publicMode,
        { jobDescription: jd, profile },
      );
      setAnalysis(response.analysis);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not analyze this job");
    } finally {
      setStage(null);
    }
  }

  async function approveAndTailor() {
    if (!session || !config || !profile || !analysis) return;
    const approved = window.confirm(
      `Approve tailoring your resume for ${analysis.title || "this role"}${analysis.company ? ` at ${analysis.company}` : ""}?`,
    );
    if (!approved) return;
    setError("");
    setResult(null);
    const credential = config.publicMode ? geminiKey.trim() : accessKey;
    try {
      setStage("tailor");
      const draft = await call<{ tailored: Tailored; warnings: string[] }>(
        "tailor", session.access_token, credential, config.publicMode, { profile, analysis },
      );
      setStage("review");
      const { review } = await call<{ review: Review }>(
        "review", session.access_token, credential, config.publicMode,
        { profile, analysis, tailored: draft.tailored },
      );
      setStage("revise");
      const final = await call<{ tailored: Tailored; warnings: string[] }>(
        "revise", session.access_token, credential, config.publicMode,
        { profile, analysis, tailored: draft.tailored, review },
      );
      setResult({
        analysis,
        review,
        tailored: final.tailored,
        warnings: [...new Set([...draft.warnings, ...final.warnings])],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not tailor this application");
    } finally {
      setStage(null);
    }
  }

  async function saveToTracker() {
    if (!result || !session || !config || config.publicMode) return;
    setSaveMsg("Saving…");
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${session.access_token}`,
          "x-access-key": accessKey,
        },
        body: JSON.stringify({
          company: result.analysis.company,
          title: result.analysis.title,
          fitScore: result.analysis.fit.score,
          jobUrl: jobUrl || undefined,
          result,
        }),
      });
      const json = await res.json().catch(() => ({}));
      setSaveMsg(res.ok ? "Saved to your tracker." : json.error ?? "Save failed");
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "Save failed");
    }
  }

  const busy = stage !== null;
  const safeJobUrl = safeHttpUrl(jobUrl.trim());
  const roleFilterMismatch = opportunity === "job" && /\b(?:intern|internship)\b/i.test(targetRole);
  const externalSearchTerms = [
    targetRole.trim(),
    location.trim(),
    schedule === "full_time" ? "full-time" : "part-time",
    opportunity,
  ].filter(Boolean).join(" ");
  const externalSearchLinks = externalSearchTerms
    ? SEARCH_SOURCES.map((source) => ({
      ...source,
      href: `https://www.google.com/search?q=${encodeURIComponent(`${externalSearchTerms} ${source.query}`)}`,
    }))
    : [];

  if (authReady && !config?.authConfigured) {
    return (
      <main>
        <h1>JobForge</h1>
        <div className="card">
          <strong>Sign-in is not configured.</strong>
          <p>Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, then enable Google sign-in in Supabase Auth.</p>
        </div>
      </main>
    );
  }
  if (!session) {
    return (
      <main className="signin-page">
        <div className="signin-brand">
          <span className="brand-mark" aria-hidden="true">J</span>
          <h1>JobForge</h1>
          <p className="sub">A thoughtful workspace for your next career move.</p>
        </div>
        <div className="card auth-card">
          <h2>{authMode === "verify" ? "Verify your email" : authMode === "sign-up" ? "Create your account" : "Welcome back"}</h2>
          <p className="sub">
            {authMode === "verify"
              ? `Enter the 6-digit code sent to ${authEmail}.`
              : authMode === "sign-up"
                ? "Create an account to keep your resume and applications organized."
                : "Sign in to keep your resume and applications organized."}
          </p>
          {authMode === "verify" ? (
            <form className="email-auth-form" onSubmit={(event) => void verifyEmailCode(event)}>
              <label htmlFor="verification-code">Email verification code</label>
              <input
                id="verification-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                required
              />
              <button type="submit" disabled={!authClient || authBusy || verificationCode.length !== 6}>
                {authBusy ? "Verifying…" : "Verify email"}
              </button>
              <div className="auth-actions">
                <button type="button" className="auth-text-button" onClick={() => void resendVerificationCode()} disabled={!authClient || authBusy}>
                  Resend code
                </button>
                <button type="button" className="auth-text-button" onClick={() => { setAuthMode("sign-up"); setError(""); setAuthMessage(""); }} disabled={authBusy}>
                  Change email
                </button>
              </div>
            </form>
          ) : (
            <form className="email-auth-form" onSubmit={(event) => void submitEmailAuth(event)}>
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                autoComplete={authMode === "sign-up" ? "new-password" : "current-password"}
                minLength={6}
                aria-describedby={authMode === "sign-up" ? "password-requirements" : undefined}
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
                required
              />
              {authMode === "sign-up" && (
                <>
                  <p id="password-requirements" className="auth-hint">
                    Use at least one lowercase letter, uppercase letter, number, and special character.
                  </p>
                  <label htmlFor="confirm-password">Confirm password</label>
                  <input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                </>
              )}
              <button type="submit" disabled={!authClient || authBusy}>
                {authBusy ? "Please wait…" : authMode === "sign-up" ? "Create account" : "Sign in"}
              </button>
              <p className="auth-switch">
                {authMode === "sign-up" ? "Already have an account?" : "New to JobForge?"}{" "}
                <button
                  type="button"
                  className="auth-text-button"
                  onClick={() => {
                    setAuthMode(authMode === "sign-up" ? "sign-in" : "sign-up");
                    setError("");
                    setAuthMessage("");
                  }}
                  disabled={authBusy}
                >
                  {authMode === "sign-up" ? "Sign in" : "Create account"}
                </button>
              </p>
            </form>
          )}
          {authMessage && <p className="notice auth-message" role="status">{authMessage}</p>}
          {error && <p className="err" role="alert">{error}</p>}
          {authMode !== "verify" && (
            <>
              <div className="auth-divider"><span>or continue with</span></div>
              <div className="oauth-buttons">
                <button className="oauth-button" onClick={() => void signIn("google")} disabled={!authClient || authBusy}>
                  <span className="oauth-logo" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.1 5.1 0 0 1-2.2 3.34v2.77h3.57c2.08-1.92 3.27-4.75 3.27-8.12Z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.63l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.85 0-5.27-1.92-6.13-4.5H2.18v2.84A11 11 0 0 0 12 23Z"/>
                      <path fill="#FBBC05" d="M5.87 14.16a6.6 6.6 0 0 1 0-4.32V7H2.18a11 11 0 0 0 0 10Z"/>
                      <path fill="#EA4335" d="M12 4.37c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 1.07 14.97 0 12 0A11 11 0 0 0 2.18 7l3.69 2.84c.86-2.58 3.28-4.5 6.13-4.5Z"/>
                    </svg>
                  </span>
                  <span>Continue with Google</span>
                </button>
                <button className="oauth-button" onClick={() => void signIn("github")} disabled={!authClient || authBusy}>
                  <span className="oauth-logo" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 .8a11.2 11.2 0 0 0-3.54 21.83c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.71 2.62 1.22 3.26.93.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.57 0-1.23.44-2.23 1.16-3.02-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.08 1.15a10.7 10.7 0 0 1 5.6 0c2.13-1.45 3.08-1.15 3.08-1.15.61 1.55.23 2.69.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.33-2.64 5.29-5.15 5.57.4.35.76 1.03.76 2.08v3.1c0 .3.2.65.78.54A11.2 11.2 0 0 0 12 .8Z"/>
                    </svg>
                  </span>
                  <span>Continue with GitHub</span>
                </button>
              </div>
            </>
          )}
          <p className="oauth-note">Email verification is required only when you create an account.</p>
        </div>
        <p className="signin-footnote">Your resume stays in this browser unless you enable background search.</p>
        <section className="landing-copy" aria-labelledby="landing-heading">
          <h2 id="landing-heading">A practical AI job search assistant</h2>
          <p>
            JobForge helps you organize your job search, find relevant openings, compare a role with your experience,
            and prepare a tailored resume. Use it as an AI job assistant while keeping control of each application.
          </p>
          <div className="landing-features">
            <div>
              <h3>Find relevant job openings</h3>
              <p>Search by role, location, work schedule, and job or internship type. Current live listings are provided by Adzuna.</p>
            </div>
            <div>
              <h3>Review fit before applying</h3>
              <p>Compare a job description with your skills and experience, then decide whether you want to continue.</p>
            </div>
            <div>
              <h3>Prepare a tailored resume</h3>
              <p>Approve resume tailoring for a specific role, review the result, and complete the application on the employer’s site.</p>
            </div>
          </div>
          <p className="landing-note">
            JobForge is a job search assistant, not an automated application bot. Verify each listing and submit applications yourself.
          </p>
        </section>
      </main>
    );
  }
  if (!config) return <main><p>Loading your workspace…</p></main>;

  return (
    <main>
      <div className="topbar">
        <div>
          <div className="brand-lockup">
            <span className="brand-mark small" aria-hidden="true">J</span>
            <h1>JobForge</h1>
          </div>
          <p className="sub">Find promising roles, review fit, approve tailoring, then apply on the employer’s site.</p>
        </div>
        <div className="account-menu">
          <details>
            <summary aria-label="Open account menu" title="Account">
              <span aria-hidden="true">{session.user.email?.trim().charAt(0).toUpperCase() || "U"}</span>
            </summary>
            <div className="account-dropdown">
              <span className="account-email">{session.user.email}</span>
              <button className="secondary" onClick={() => void signOut()}>Sign out</button>
            </div>
          </details>
        </div>
      </div>

      <div className="card privacy-note">
        Resume text and Gemini keys stay in this browser by default. Enabling daily background search stores your parsed profile and search preferences in Supabase; the original resume text remains browser-local. AI requests send relevant text to Gemini only when you request processing.
      </div>

      <section className="card section">
        <h2>1. Your resume and details</h2>
        <p className="sub">Type your background or select a text-based PDF. PDF extraction happens locally in your browser.</p>
        <div className="row file-row">
          <label className="file-label" htmlFor="resume-pdf">Choose resume PDF</label>
          <input id="resume-pdf" type="file" accept="application/pdf,.pdf" onChange={(e) => void extractPdf(e.target.files?.[0])} />
          {stage === "parse-profile" && <span className="sub">Working…</span>}
        </div>
        <label htmlFor="resume-text">Resume text or work-history details</label>
        <textarea id="resume-text" maxLength={45000} value={resumeText} onChange={(e) => saveResumeText(e.target.value)} placeholder="Paste your resume or describe your experience, skills, education, and achievements…" />
        {profile && (
          <p className="sub profile-ready">
            Profile ready for <strong>{profile.name}</strong> · {profile.skills.length} skills · {profile.experience.length} roles
          </p>
        )}
        {config.publicMode ? (
          <div className="key-entry">
            <label htmlFor="gemini-key">Your Gemini API key</label>
            <input id="gemini-key" type="password" autoComplete="off" value={geminiKey} onChange={(e) => saveCredential("geminiKey", e.target.value)} />
            <p className="sub">Saved only in this browser. Get a free key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>.</p>
          </div>
        ) : (
          <div className="key-entry">
            <label htmlFor="access-key">App access key</label>
            <input id="access-key" type="password" value={accessKey} onChange={(e) => saveCredential("accessKey", e.target.value)} />
          </div>
        )}
        <button onClick={() => void parseProfile()} disabled={busy || resumeText.trim().length < 40}>
          {stage === "parse-profile" ? "Creating profile…" : profile ? "Update profile from details" : "Create profile"}
        </button>
      </section>

      {profile && (
        <>
          <section className="card section">
            <h2>2. Search for jobs</h2>
            <p className="sub">Search current Adzuna listings. Select the work schedule and opportunity type before choosing a location.</p>
            <div className="grid search-inputs">
              <div>
                <label htmlFor="target-role">Target role</label>
                <input id="target-role" value={targetRole} onChange={(e) => {
                  const role = e.target.value;
                  setTargetRole(role);
                  if (/\b(?:intern|internship)\b/i.test(role)) setOpportunity("internship");
                }} placeholder="e.g. Product designer" maxLength={100} />
              </div>
              <div>
                <label htmlFor="schedule">Work schedule</label>
                <select id="schedule" value={schedule} onChange={(e) => setSchedule(e.target.value as "full_time" | "part_time")}>
                  <option value="full_time">Full-time</option>
                  <option value="part_time">Part-time</option>
                </select>
              </div>
              <div>
                <label htmlFor="opportunity">Opportunity type</label>
                <select id="opportunity" value={opportunity} onChange={(e) => setOpportunity(e.target.value as "job" | "internship")}>
                  <option value="job">Job</option>
                  <option value="internship">Internship</option>
                </select>
              </div>
              <div>
                <label htmlFor="location">Location (optional)</label>
                <input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Bengaluru or remote" maxLength={100} />
              </div>
              <div>
                <label htmlFor="country">Country</label>
                <select id="country" value={country} onChange={(e) => setCountry(e.target.value)}>
                  <option value="in">India</option>
                  <option value="us">United States</option>
                  <option value="gb">United Kingdom</option>
                  <option value="au">Australia</option>
                  <option value="ca">Canada</option>
                  <option value="de">Germany</option>
                  <option value="fr">France</option>
                  <option value="nl">Netherlands</option>
                  <option value="nz">New Zealand</option>
                  <option value="sg">Singapore</option>
                  <option value="za">South Africa</option>
                  <option value="br">Brazil</option>
                  <option value="at">Austria</option>
                  <option value="be">Belgium</option>
                  <option value="ch">Switzerland</option>
                  <option value="es">Spain</option>
                  <option value="it">Italy</option>
                  <option value="pl">Poland</option>
                  <option value="ru">Russia</option>
                </select>
              </div>
            </div>
            {!config?.jobSearchConfigured && (
              <p className="err">Live search is not configured. Add server-side <code>ADZUNA_APP_ID</code> and <code>ADZUNA_APP_KEY</code> environment variables to enable it.</p>
            )}
            {roleFilterMismatch && (
              <p className="sub">Your target role includes “intern”; choose Internship or remove that word to search jobs.</p>
            )}
            <button onClick={() => void searchJobs()} disabled={jobsLoading || !targetRole.trim() || !config?.jobSearchConfigured || roleFilterMismatch}>
              {jobsLoading ? "Searching Adzuna…" : "Search live listings"}
            </button>
            <p className="sub search-disclaimer">Listings are from Adzuna; if no results were indexed in the last seven days, JobForge expands the search to 30 days. Older listings may be closed—confirm availability on the source page. Internship matching uses search terms and may not perfectly classify every listing.</p>
            <div className="external-search-panel">
              <h3>Search other job sites</h3>
              <p className="sub">These open Google searches limited to pages from each site. Results are not fetched or verified by JobForge; check the listing on the original site.</p>
              {externalSearchLinks.length > 0 ? (
                <div className="source-list">
                  {externalSearchLinks.map((source) => (
                    <a key={source.label} href={source.href} target="_blank" rel="noreferrer" className="source-link">
                      Search {source.label} ↗
                    </a>
                  ))}
                </div>
              ) : (
                <p className="sub">Enter a target role to create site-specific searches.</p>
              )}
            </div>
            {jobs.length > 0 && (
              <div className="job-results" aria-live="polite">
                <h3>{jobs.length} recent listing{jobs.length === 1 ? "" : "s"}</h3>
                {jobs.map((job) => (
                  <article className="job-card" key={`${job.source}-${job.id}`}>
                    <div className="job-card-head">
                      <div>
                        <h4>{job.title}</h4>
                        <p className="job-meta">{job.company} · {job.location}</p>
                      </div>
                      <span className="pill">{opportunity === "internship" ? "Internship" : "Job"} · {schedule === "full_time" ? "Full-time" : "Part-time"}</span>
                    </div>
                    {job.created && Number.isFinite(Date.parse(job.created)) && <p className="job-meta">Posted {new Date(job.created).toLocaleDateString()}</p>}
                    <p className="job-description-preview">{job.description.slice(0, 360)}{job.description.length > 360 ? "…" : ""}</p>
                    <div className="row">
                      <a className="source-link" href={job.url} target="_blank" rel="noreferrer">Open Adzuna listing ↗</a>
                      <button className="secondary" onClick={() => useListing(job)}>Use this listing</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <p className="sub">Open a listing to confirm it is active and copy the full job description into the review step.</p>
            <div className="background-panel">
              <h3>Daily background search</h3>
              <p className="sub">When enabled, JobForge saves your parsed profile and these filters in Supabase, then adds Adzuna matches to a queue. It does not apply or submit forms.</p>
              {!config?.backgroundSearchConfigured && (
                <p className="err">To enable this, run the updated <code>supabase/schema.sql</code> and configure server-only <code>SUPABASE_URL</code>, <code>SUPABASE_SERVICE_ROLE_KEY</code>, and <code>CRON_SECRET</code> plus the Adzuna credentials. Deploy to Vercel for its daily cron.</p>
              )}
              <div className="row">
                <button onClick={() => void saveBackgroundSearch(true)} disabled={!config?.backgroundSearchConfigured || backgroundSaving || !profile || !targetRole.trim() || roleFilterMismatch}>
                  {backgroundSaving ? "Saving…" : backgroundEnabled ? "Update daily search" : "Enable daily search"}
                </button>
                {backgroundEnabled && (
                  <button className="secondary" onClick={() => void saveBackgroundSearch(false)} disabled={backgroundSaving}>
                    Pause daily search
                  </button>
                )}
                {config?.backgroundSearchConfigured && (
                  <button className="secondary" onClick={() => void deleteBackgroundData()} disabled={backgroundSaving}>
                    Delete saved profile copy and queue
                  </button>
                )}
              </div>
              {backgroundMessage && <p className="notice">{backgroundMessage}</p>}
              {backgroundLastChecked && <p className="job-meta">Last checked: {new Date(backgroundLastChecked).toLocaleString()}</p>}
              {backgroundLastError && <p className="err">Last background search issue: {backgroundLastError}</p>}
              {backgroundEnabled && backgroundReady && backgroundMatches.length === 0 && (
                <p className="sub">No background matches are queued yet. The next scheduled search runs daily on Vercel.</p>
              )}
              {backgroundMatches.length > 0 && (
                <div className="job-results" aria-live="polite">
                  <h3>Background review queue ({backgroundMatches.length})</h3>
                  {backgroundMatches.map((match) => (
                    <article className="job-card" key={match.id}>
                      <div className="job-card-head">
                        <div>
                          <h4>{match.listing.title}</h4>
                          <p className="job-meta">{match.listing.company} · {match.listing.location}</p>
                        </div>
                      </div>
                      {match.listing.created && Number.isFinite(Date.parse(match.listing.created)) && (
                        <p className="job-meta">Posted {new Date(match.listing.created).toLocaleDateString()}</p>
                      )}
                      <p className="job-description-preview">{match.listing.description.slice(0, 360)}{match.listing.description.length > 360 ? "…" : ""}</p>
                      <div className="row">
                        <a className="source-link" href={match.listing.url} target="_blank" rel="noreferrer">Open Adzuna listing ↗</a>
                        <button className="secondary" onClick={() => useListing(match.listing)}>Review this listing</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="card section">
            <h2>3. Review a job</h2>
            <label htmlFor="job-url">Job posting URL</label>
            <input id="job-url" type="url" value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} placeholder="https://…" />
            <label htmlFor="job-description" className="field-spaced">Job description</label>
            <textarea id="job-description" maxLength={15000} value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the full job description…" />
            <button onClick={() => void analyzeJob()} disabled={busy || jd.trim().length < 40}>
              {stage === "analyze" ? "Checking fit…" : "Analyze fit"}
            </button>
            {analysis && (
              <div className="analysis-box">
                <div className="row analysis-header">
                  <h3>{analysis.title || "Role"}{analysis.company ? ` · ${analysis.company}` : ""}</h3>
                  <div className="score">{Math.round(analysis.fit.score)}<span>/100 fit</span></div>
                </div>
                <p><strong>Matched:</strong> {analysis.fit.matched.join(", ") || "No strong matches identified"}</p>
                <p><strong>Gaps:</strong> {analysis.fit.gaps.join(", ") || "No major gaps identified"}</p>
                <button onClick={() => void approveAndTailor()} disabled={busy}>
                  {busy ? `${stage}…` : "Approve and tailor my resume"}
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {error && <p className="err">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {result && profile && (
        <>
          <section className="card section">
            <h2>Tailored application · {result.analysis.title || "Role"}</h2>
            {result.warnings.length > 0 && <ul className="warn">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
            {result.review.issues.length > 0 && (
              <details><summary>Reviewer notes ({result.review.issues.length})</summary><ul>{result.review.issues.map((i) => <li key={i}>{i}</li>)}</ul></details>
            )}
            <div className="row">
              <button onClick={() => window.print()}>Print / Save tailored resume as PDF</button>
              <button className="secondary" onClick={() => void saveToTracker()}>Save to my tracker</button>
              {safeJobUrl && <a className="source-link" href={safeJobUrl} target="_blank" rel="noreferrer">Open job posting / application page ↗</a>}
              {saveMsg && <span className="sub">{saveMsg}</span>}
            </div>
            <p className="sub apply-note">Review the tailored materials, then complete and submit the application on the employer’s site. JobForge will not submit applications or store job-board passwords.</p>
          </section>
          <ResumeView profile={profile} t={result.tailored} />
        </>
      )}
    </main>
  );
}

function ResumeView({ profile, t }: { profile: Profile; t: Tailored }) {
  const contact = [profile.email, profile.phone, profile.location, ...profile.links.map((l) => l.url)].filter(Boolean);
  return (
    <>
      <article className="resume">
        <h2>{profile.name}</h2>
        {t.headline && <div>{t.headline}</div>}
        <div className="meta">{contact.join("  ·  ")}</div>
        {t.summary && (<><h3>Summary</h3><p style={{ margin: 0 }}>{t.summary}</p></>)}
        {t.skills.length > 0 && (<><h3>Skills</h3><p style={{ margin: 0 }}>{t.skills.join(", ")}</p></>)}
        {t.experience.length > 0 && <h3>Experience</h3>}
        {t.experience.map((e) => (
          <div key={`${e.company}-${e.dates}`}>
            <div className="item-head"><span>{e.role}, {e.company}</span><span className="meta">{e.dates}</span></div>
            <ul>{e.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        ))}
        {t.projects.length > 0 && <h3>Projects</h3>}
        {t.projects.map((p) => (
          <div key={p.name}>
            <div className="item-head"><span>{p.name}</span><span className="meta">{p.tech}</span></div>
            <ul>{p.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        ))}
        {profile.education.length > 0 && <h3>Education</h3>}
        {profile.education.map((ed) => (
          <div key={ed.school} className="item-head">
            <span>{ed.degree}, {ed.school}{ed.details ? ` — ${ed.details}` : ""}</span><span className="meta">{ed.dates}</span>
          </div>
        ))}
        {profile.achievements.length > 0 && (<><h3>Achievements</h3><ul>{profile.achievements.map((a) => <li key={a}>{a}</li>)}</ul></>)}
        {profile.certifications.length > 0 && (<><h3>Certifications</h3><ul>{profile.certifications.map((c) => <li key={c}>{c}</li>)}</ul></>)}
      </article>
      {t.coverLetter && (
        <article className="resume page-break">
          <h3 style={{ marginTop: 0 }}>Cover letter</h3>
          <div className="letter">{t.coverLetter}</div>
        </article>
      )}
    </>
  );
}
