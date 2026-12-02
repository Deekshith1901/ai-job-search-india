# JobForge

Sign in with Google, add a resume or work history, search for relevant jobs, review fit,
then approve resume tailoring before applying on the employer's website.

## How it works
Resume PDFs are parsed locally in the browser. The app searches Adzuna listings by role, location,
full-time/part-time schedule, and job/internship type. Searches start with the last seven days and
expand to 30 days when no recent match exists. It also provides Google-indexed searches scoped to
LinkedIn, Naukri, Unstop, Glassdoor, Indeed, Internshala, Wellfound, and company career pages; these
open outside JobForge and are not verified or fetched by the app. Each selected Adzuna job is analyzed before you approve tailoring.
The app prepares a fact-checked resume and cover letter, then opens the application link for you to review and submit.

Adzuna API credentials are required for live search and must remain server-side. Results depend on Adzuna's
country coverage and feed freshness; confirm the role is still open on its application page. The app does not
scrape job boards, use their credentials, or submit applications on your behalf. Resume text and Gemini keys are stored in browser local storage
per signed-in user by default. If you explicitly enable daily background search, the parsed profile and
search preferences are stored in Supabase and matching listings are queued for your review. The Adzuna
API does not submit applications. Resume text is sent to Gemini only when you request profile extraction,
fit analysis, or tailoring; review Gemini's data-use terms before using it.

## Run locally
```bash
npm install
cp .env.example .env.local
npm run dev
```
Configure Google sign-in in Supabase before running the app; see below.

## Google sign-in setup
1. In Supabase, enable the Google provider under **Authentication → Providers** and configure its OAuth credentials. Add Supabase's displayed callback URL (usually `https://<project-ref>.supabase.co/auth/v1/callback`) as an authorized redirect URI in Google Cloud.
2. Add your local and deployed app URLs under **Authentication → URL Configuration** (for example `http://localhost:3000`).
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` and in your deployment environment.
   The anon key is intended for browser use; never expose `SUPABASE_SERVICE_ROLE_KEY`.

## Public deployment (BYOK)
Set `PUBLIC_MODE=true` to let each visitor enter their own Gemini API key. The key is kept in that visitor's browser
and sent only for AI requests. Public mode retains the per-IP rate limit. Leave `PUBLIC_MODE` unset or set it to
`false` for private deployment, which uses the server's `GEMINI_API_KEY` and optional `APP_ACCESS_KEY`.
The default model is `gemini-3.5-flash-lite`; use a currently available Gemini API model ID in `GEMINI_MODEL`.

## Live job search setup
Register for an Adzuna API app at [developer.adzuna.com](https://developer.adzuna.com/) to obtain an app ID and key.
Set `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` in `.env.local` for local use and in the server-side Vercel environment
for deployment. Do not prefix either value with `NEXT_PUBLIC_`. Check Adzuna's current quotas and terms.

## Tracker (optional)
Create a Supabase project, run `supabase/schema.sql` in the SQL editor, then set `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY`. Tracker records are scoped to the signed-in user. RLS is on with no policies,
so only the server can access the table.

## Daily background search (optional)
Run the updated `supabase/schema.sql`, then set the server-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
and `CRON_SECRET` alongside the Adzuna credentials. Generate a long random `CRON_SECRET`; never expose the
service-role key or cron secret to the browser. Deploy to Vercel to run the daily cron in `vercel.json`.
When signed in, explicitly enable daily search to save your parsed profile and filters in Supabase.
Disable it to stop future searches, or delete the saved profile and queued listings from the app.
The queue contains Adzuna listings for you to review; it does not apply or submit forms. Local development
does not run Vercel Cron automatically.

## Deploy (Vercel)
Import the GitHub repo, add the env vars from `.env.example`, configure Google OAuth redirect URLs, and set
`PUBLIC_MODE=true` for public BYOK deployment.
Set `NEXT_PUBLIC_SITE_URL` to the canonical public URL (for example, `https://your-domain.com`) so page metadata,
`robots.txt`, and `sitemap.xml` use the correct host. Only public values such as the site URL and Supabase URL/anon
key should use the `NEXT_PUBLIC_` prefix; never expose Gemini or service-role secrets.
After deployment, verify the domain in Google Search Console and submit `/sitemap.xml`. Search engines choose
rankings independently; metadata and useful public content help discovery but cannot guarantee a first-place result.
Check Gemini's current free-tier limits and data-use terms,
and Vercel's current Hobby function limits, before relying on them.

## Notes
- In private mode, `APP_ACCESS_KEY` is an additional API gate. The in-memory rate limiter is best-effort per serverless instance.
- Do not paste sensitive data you do not want sent to Gemini when you request AI processing.
