import type { Analysis, Profile, Tailored } from "./schemas";

export interface AtsScoreCheck {
  label: string;
  points: number;
  maxPoints: number;
}

export interface AtsScore {
  score: number;
  checks: AtsScoreCheck[];
  matchedKeywords: string[];
  missingKeywords: string[];
}

function wordCount(text: string): number {
  return text.match(/[A-Za-z0-9+#.]+/g)?.length ?? 0;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").trim().replace(/\s+/g, " ");
}

function makeScore(checks: AtsScoreCheck[], matchedKeywords: string[] = [], missingKeywords: string[] = []): AtsScore {
  const maxPoints = checks.reduce((sum, check) => sum + check.maxPoints, 0);
  const points = checks.reduce((sum, check) => sum + check.points, 0);
  return {
    score: maxPoints ? Math.round((points / maxPoints) * 100) : 0,
    checks,
    matchedKeywords,
    missingKeywords,
  };
}

export function scoreOriginalResume(resumeText: string, profile: Profile): AtsScore {
  const words = wordCount(resumeText);
  const bullets = [
    ...profile.experience.flatMap((item) => item.bullets),
    ...profile.projects.flatMap((item) => item.bullets),
  ];
  const numberOfMetrics = (resumeText.match(/\b\d+(?:[.,]\d+)?%?\b/g) ?? []).length;
  const sections = [
    { present: profile.experience.length > 0, points: 8 },
    { present: profile.skills.length > 0, points: 7 },
    { present: profile.education.length > 0, points: 5 },
    { present: profile.projects.length > 0, points: 5 },
    { present: profile.achievements.length + profile.certifications.length > 0, points: 5 },
  ];

  return makeScore([
    {
      label: "Contact details",
      points: (profile.email ? 8 : 0) + (profile.phone ? 7 : 0),
      maxPoints: 15,
    },
    {
      label: "Common resume sections",
      points: sections.reduce((sum, section) => sum + (section.present ? section.points : 0), 0),
      maxPoints: 30,
    },
    {
      label: "Readable text length",
      points: words >= 300 ? 25 : words >= 200 ? 20 : words >= 100 ? 15 : words >= 40 ? 8 : 0,
      maxPoints: 25,
    },
    {
      label: "Experience detail and measurable results",
      points: (bullets.length >= 8 ? 15 : bullets.length >= 4 ? 12 : bullets.length >= 2 ? 8 : bullets.length > 0 ? 4 : 0)
        + (numberOfMetrics >= 3 ? 15 : numberOfMetrics > 0 ? 8 : 0),
      maxPoints: 30,
    },
  ]);
}

function scoreJobResume(
  resumeText: string,
  analysis: Analysis,
  profile: Profile,
  summaryPresent: boolean,
  skillsPresent: boolean,
  experiencePresent: boolean,
  bullets: string[],
): AtsScore {
  const mustHave = [...new Set(analysis.mustHave.map((keyword) => keyword.trim()).filter(Boolean))];
  const otherKeywords = [...new Set([...analysis.keywords, ...analysis.niceToHave]
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword && !mustHave.some((required) => normalize(required) === normalize(keyword))))];
  const weightedKeywords = [
    ...mustHave.map((keyword) => ({ keyword, normalized: normalize(keyword), weight: 2 })),
    ...otherKeywords.map((keyword) => ({ keyword, normalized: normalize(keyword), weight: 1 })),
  ];
  const matchedKeywords = weightedKeywords
    .filter(({ normalized }) => normalized && resumeText.includes(` ${normalized} `))
    .map(({ keyword }) => keyword);
  const missingKeywords = weightedKeywords
    .filter(({ normalized }) => !normalized || !resumeText.includes(` ${normalized} `))
    .map(({ keyword }) => keyword);
  const totalWeight = weightedKeywords.reduce((sum, item) => sum + item.weight, 0);
  const matchedWeight = weightedKeywords
    .filter(({ normalized }) => normalized && resumeText.includes(` ${normalized} `))
    .reduce((sum, item) => sum + item.weight, 0);
  const numberOfMetrics = (resumeText.match(/\b\d+(?:[.,]\d+)?%?\b/g) ?? []).length;
  const hasContact = Boolean(profile.email || profile.phone);

  return makeScore([
    {
      label: "Job-description keyword match",
      points: totalWeight ? Math.round((matchedWeight / totalWeight) * 60) : 0,
      maxPoints: 60,
    },
    {
      label: "Resume structure and contact details",
      points: (hasContact ? 4 : 0)
        + (summaryPresent ? 3 : 0)
        + (skillsPresent ? 4 : 0)
        + (experiencePresent ? 5 : 0)
        + (profile.education.length > 0 ? 4 : 0),
      maxPoints: 20,
    },
    {
      label: "Relevant experience detail",
      points: (bullets.length >= 8 ? 10 : bullets.length >= 4 ? 8 : bullets.length >= 2 ? 5 : bullets.length > 0 ? 2 : 0)
        + (numberOfMetrics >= 2 ? 5 : numberOfMetrics > 0 ? 3 : 0)
        + (wordCount(resumeText) >= 120 ? 5 : wordCount(resumeText) >= 60 ? 3 : 0),
      maxPoints: 20,
    },
  ], matchedKeywords, missingKeywords);
}

export function scoreOriginalResumeForJob(resumeText: string, profile: Profile, analysis: Analysis): AtsScore {
  const bullets = [
    ...profile.experience.flatMap((item) => item.bullets),
    ...profile.projects.flatMap((item) => item.bullets),
  ];
  return scoreJobResume(
    ` ${normalize(resumeText)} `,
    analysis,
    profile,
    /\b(summary|objective|professional profile)\b/i.test(resumeText),
    profile.skills.length > 0,
    profile.experience.length > 0,
    bullets,
  );
}

export function scoreTailoredResume(profile: Profile, analysis: Analysis, tailored: Tailored): AtsScore {
  const text = [
    tailored.headline,
    tailored.summary,
    ...tailored.skills,
    ...tailored.experience.flatMap((item) => [item.role, item.company, ...item.bullets]),
    ...tailored.projects.flatMap((item) => [item.name, item.tech, ...item.bullets]),
    ...profile.education.flatMap((item) => [item.school, item.degree, item.details]),
    ...profile.achievements,
    ...profile.certifications,
  ].join(" ");
  const bullets = [
    ...tailored.experience.flatMap((item) => item.bullets),
    ...tailored.projects.flatMap((item) => item.bullets),
  ];
  return scoreJobResume(
    ` ${normalize(text)} `,
    analysis,
    profile,
    Boolean(tailored.summary),
    tailored.skills.length > 0,
    tailored.experience.length > 0,
    bullets,
  );
}
