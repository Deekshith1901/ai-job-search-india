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
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("Job alert email is not configured.");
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

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject,
      text,
      html: `<div style="font-family:Arial,sans-serif;color:#17172f;max-width:620px;margin:auto"><h1 style="font-size:22px">New job matches for ${escapeHtml(safeRole)}</h1><p>RoleWeave found these new listings based on your saved search:</p><ol>${html}</ol><p style="font-size:13px;color:#62617a">You received this because you enabled daily job search in RoleWeave. Pause daily search in your account to stop these alerts.</p></div>`,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`Job alert email delivery failed (HTTP ${response.status}).`);
  }
}
