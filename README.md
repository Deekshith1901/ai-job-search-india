<p align="center">
  <img src="public/roleweave-logo.png" alt="RoleWeave" width="280">
</p>

<h1 align="center">RoleWeave</h1>

<p align="center">
  An AI-assisted job-search workspace to find relevant openings, review your fit,
  and prepare tailored application materials—with you in control of every application.
</p>

<p align="center">
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15-black?logo=next.js" alt="Next.js 15"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5-blue?logo=typescript" alt="TypeScript"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-28685c.svg" alt="MIT License"></a>
</p>

## What RoleWeave does

RoleWeave brings the main steps of a job search into one place:

1. Sign in with email and password, Google, or GitHub.
2. Add your work history or select a text-based PDF resume. PDF text extraction runs in your browser.
3. Search Adzuna by role, location, country, work schedule, and job or internship type.
4. Open optional searches scoped to LinkedIn, Naukri, Foundit, HireDoor, Unstop, Glassdoor, Indeed, Internshala, Wellfound, and company career pages.
5. Review a job description and fit analysis. Approve tailoring before RoleWeave prepares a resume and cover letter.
6. Review the materials and finish the application on the employer’s website.

RoleWeave estimates general ATS readiness when a resume is parsed and estimates job-keyword match after tailoring. These are transparent heuristics, not scores from a particular ATS or a guarantee of interview success.

RoleWeave does not scrape or sign in to job boards and does not submit applications. Search links to third-party sites open outside the app. Adzuna results can be stale; confirm every opening on its original application page.

## Quick start

### Requirements

- Node.js 20 or newer
- npm
- A Supabase project with email/password authentication configured
- An Adzuna API app for live listings
- A Gemini API key, either your own (BYOK) or a server key for private deployments

### Install and run

In PowerShell, from the project directory:

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Add your configuration to `.env.local` and restart the dev server after changing environment variables.

## Configuration

Set values in `.env.local` for local work and in your hosting provider’s server environment for deployment. Never commit `.env.local`.

| Variable | Required for | Exposure |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Sign-in and authenticated requests | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser Supabase client | Public |
| `PUBLIC_MODE` | Selects BYOK or private server-key mode | Public setting |
| `GEMINI_API_KEY` | Private mode (`PUBLIC_MODE=false`) | Secret |
| `GEMINI_MODEL` | Optional model override | Server setting |
| `APP_ACCESS_KEY` | Optional extra gate in private mode | Secret |
| `ADZUNA_APP_ID` | Live Adzuna search | Server setting |
| `ADZUNA_APP_KEY` | Live Adzuna search | Secret |
| `NEXT_PUBLIC_SITE_URL` | Canonical SEO metadata, robots, and sitemap | Public |
| `SUPABASE_URL` | Server-side tracker and background queue | Server setting |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side database access | Secret |
| `CRON_SECRET` | Authenticates the scheduled background search | Secret |
| `GMAIL_USER` | Gmail account used to send daily job-match emails | Server setting |
| `GMAIL_APP_PASSWORD` | Google App Password for Gmail SMTP | Secret |

Copy `.env.example` for the complete variable list.

### Gemini modes

- **Public BYOK:** Set `PUBLIC_MODE=true`. Each visitor supplies their Gemini API key; it is saved in that visitor’s browser and sent with AI requests. Do not configure a shared `GEMINI_API_KEY` for this mode.
- **Private deployment:** Set `PUBLIC_MODE=false` and configure the server-only `GEMINI_API_KEY`. An optional `APP_ACCESS_KEY` adds another request gate.

BYOK users should create and manage their keys through [Google AI Studio](https://aistudio.google.com/apikey). Review Google’s current API terms and quotas.

## Supabase and sign-in

1. Create a Supabase project and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. In **Authentication → Sign In / Providers → Email**, enable email/password sign-in and turn **Confirm email** off. With confirmation disabled, new accounts can sign in immediately without an email OTP. This skips proof of email ownership; enable confirmation and configure SMTP before using email verification in production.
3. In **Authentication → URL Configuration**, set the Site URL to your app’s origin and add allowed redirect URLs for `http://localhost:3000` and your deployed app origin.
4. To enable Google or GitHub sign-in, create an OAuth app with the provider and register Supabase’s callback URL as the provider’s redirect URI. It is usually `https://<project-ref>.supabase.co/auth/v1/callback`.
5. Enable the Google or GitHub provider in Supabase and enter its Client ID and Client Secret. LinkedIn remains an optional job-search source, not a sign-in provider.

The Supabase callback URL belongs in the provider’s developer console. The local and deployed app URLs belong in Supabase’s allowed redirect URL list. Keep OAuth client secrets private.

## Live job search

Register at [Adzuna Developer](https://developer.adzuna.com/) and set `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` on the server. RoleWeave searches Adzuna listings by role, location, country, schedule, and opportunity type. It starts with listings from the last seven days and expands to 30 days if there are no matches.

Additional site searches are Google queries scoped to supported job-board domains. They open on those sites and are not fetched, checked, or stored as live Adzuna results. Provider coverage, terms, and quotas apply.

## Privacy and background search

- Resume text and Gemini keys remain in browser storage by default.
- Resume text is sent to Gemini only when you request profile extraction, job-fit analysis, or resume tailoring.
- The application tracker is available in the signed-in workspace under **My tracker**. It lists saved roles and keeps the tailored resume snapshot from the time it was saved.
- If you explicitly enable daily background search, RoleWeave stores your parsed profile and search preferences in Supabase, queues Adzuna matches, and emails new matches to your sign-in email. The original resume text remains browser-local.
- Background search does not apply to jobs or submit application forms. You can pause it or delete the saved profile copy and queue from the app.
- The application tracker and background search require server-only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Row-level security is enabled; client policies are not added.

To set up the database, run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor.

### Daily background schedule

Vercel runs `/api/cron/jobs` daily at **6:00 AM India time (Asia/Kolkata)** according to [`vercel.json`](vercel.json); the configured cron time is 00:30 UTC. Set `CRON_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, the Adzuna credentials, `GMAIL_USER`, and `GMAIL_APP_PASSWORD` in the Vercel **Production** environment. To create an App Password, enable 2-Step Verification on the sending Google account, then open **Google Account → Security → 2-Step Verification → App passwords**. Use that generated password—not your normal Gmail password. Google describes App Passwords as less secure; use a separate sender account if possible, store the password only as a server-side Vercel variable, and revoke it when no longer needed. Google may not offer App Passwords for some managed accounts or accounts with Advanced Protection. Supabase Auth SMTP settings are separate and do not send these job digests. Run the updated [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor to add notification tracking; the migration preserves existing matches without emailing old listings. Each opted-in user receives alerts at their account email, sent from `GMAIL_USER`. Gmail imposes sending limits, so this free option is suitable for a small beta, not bulk mail; failed notifications remain queued for retry. The cron schedule is not run automatically during local development; you can call the local route with a `Bearer` token matching `CRON_SECRET`.

The general resume-readiness estimate and job-specific ATS estimates use different purposes. After tailoring, RoleWeave compares the original and tailored resume using the same job-specific rubric. These are heuristic estimates; tailoring cannot guarantee a higher score and must not invent qualifications.

## Deploy and SEO

1. Import the GitHub repository into Vercel.
2. Add the required variables from `.env.example` to Vercel’s **Production** environment. Add them to **Preview** only if you want preview deployments to use those integrations.
3. Set `NEXT_PUBLIC_SITE_URL` to the canonical deployed URL and deploy.
4. Add the deployed origin to Supabase’s allowed redirect URLs and your OAuth provider settings as needed.
5. Open `/robots.txt` and `/sitemap.xml` on the deployed domain. Verify the site in [Google Search Console](https://search.google.com/search-console/) and submit the sitemap.

SEO metadata and a crawlable public description help search discovery, but search engines control ranking. A first-place position cannot be guaranteed.

## Development

```powershell
npm run typecheck
npm run build
```

## License

RoleWeave is provided under the [MIT License](LICENSE).
