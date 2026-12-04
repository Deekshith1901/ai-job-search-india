import nodemailer from "nodemailer";

export interface EmailJobMatch {
  title: string;
  company: string;
  location: string;
  jobUrl: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function safeJobUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export async function sendJobDigestEmail(
  recipient: string,
  role: string,
  matches: EmailJobMatch[],
): Promise<void> {
  const user = process.env.GMAIL_USER?.trim();
  const password = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (!user || !password) throw new Error("Gmail job alert email is not configured.");
  if (matches.length === 0) return;

  const safeRole = role.replace(/[\r\n]+/g, " ").trim() || "your search";
  const subject = `${matches.length} new ${matches.length === 1 ? "job match" : "job matches"} for ${safeRole}`;
  const text = [
    `New job matches for ${safeRole}`,
    "",
    ...matches.flatMap((job, index) => {
      const url = safeJobUrl(job.jobUrl);
      return [
        `${index + 1}. ${job.title}`,
        job.company,
        job.location,
        ...(url ? [url] : []),
        "",
      ];
    }),
    "You received this because you enabled daily job search in RoleWeave.",
    "Pause daily search in your RoleWeave account to stop these alerts.",
  ].join("\n");
  const html = matches.map((job) => {
    const url = safeJobUrl(job.jobUrl);
    return `<li style="margin:0 0 18px"><strong>${escapeHtml(job.title)}</strong><br>${escapeHtml(job.company)} - ${escapeHtml(job.location)}${url ? `<br><a href="${escapeHtml(url)}">View listing</a>` : ""}</li>`;
  }).join("");

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass: password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  try {
    await transporter.sendMail({
      from: `RoleWeave <${user}>`,
      to: recipient,
      subject,
      text,
      html: `<div style="font-family:Arial,sans-serif;color:#17172f;max-width:620px;margin:auto"><h1 style="font-size:22px">New job matches for ${escapeHtml(safeRole)}</h1><p>RoleWeave found these new listings based on your saved search:</p><ol>${html}</ol><p style="font-size:13px;color:#62617a">You received this because you enabled daily job search in RoleWeave. Pause daily search in your account to stop these alerts.</p></div>`,
    });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? ` (${error.code})`
      : "";
    throw new Error(`Gmail job alert delivery failed${code}. Check the App Password and Gmail sending limits.`);
  }
}
