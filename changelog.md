# Changelog

Notable changes to RoleWeave.

## 2026-12-04

### Added

- **Gmail job alerts:** Users who enable daily background search receive newly found Adzuna matches at their sign-in email, sent from the configured Gmail account. The scheduled search runs at 6:00 AM India time.
- **Application tracker:** A signed-in "My tracker" view lists saved roles, fit scores, dates, job links, and saved tailored-resume snapshots.
- **Comparable ATS estimates:** Original and tailored resumes are scored against the same job description using the same job-specific rubric. Scores remain estimates and do not guarantee an employer’s ATS result.

### Updated

- Daily background search records email delivery state so failed notifications remain eligible for retry.
- Gmail email setup uses server-side `GMAIL_USER` and `GMAIL_APP_PASSWORD` values. A Google App Password is required; no custom domain is needed. Gmail sending limits make this suitable for a small beta, not bulk email.
- Database and deployment instructions are documented in the README and `supabase/schema.sql`.

## Existing core functionality

- Email/password and Google/GitHub sign-in; LinkedIn sign-in is not offered.
- Resume text or PDF intake, profile parsing, live Adzuna search, and searches for other job sites.
- Job-fit analysis and user-approved resume tailoring. Applicants review results and apply on the employer's website; RoleWeave does not submit applications.
- RoleWeave branding and the purple/lavender visual theme.
