import type { Profile, Tailored } from "./schemas";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").trim();

export interface GroundingResult {
  tailored: Tailored;
  warnings: string[];
}

/** Deterministic anti-fabrication pass: drops unknown skills/entities and flags unsupported numbers. */
export function enforceGrounding(profile: Profile, t: Tailored): GroundingResult {
  const warnings: string[] = [];
  const profileText = norm(JSON.stringify(profile));

  const allowedSkills = new Set<string>(profile.skills.map(norm));
  profile.projects.forEach((p) => p.tech.split(/[,/|]/).forEach((s) => allowedSkills.add(norm(s))));

  const skills = t.skills.filter((s) => {
    const ok = allowedSkills.has(norm(s)) || profileText.includes(norm(s));
    if (!ok) warnings.push(`Removed skill not in profile: ${s}`);
    return ok;
  });

  const companies = new Set(profile.experience.map((e) => norm(e.company)));
  const experience = t.experience.filter((e) => {
    const ok = companies.has(norm(e.company));
    if (!ok) warnings.push(`Removed unknown employer: ${e.company}`);
    return ok;
  });

  const projectNames = new Set(profile.projects.map((p) => norm(p.name)));
  const projects = t.projects.filter((p) => {
    const ok = projectNames.has(norm(p.name));
    if (!ok) warnings.push(`Removed unknown project: ${p.name}`);
    return ok;
  });

  const numbers = new Set((profileText.match(/\d+(?:\.\d+)?/g) ?? []));
  const texts = [
    t.summary,
    t.coverLetter,
    ...experience.flatMap((e) => e.bullets),
    ...projects.flatMap((p) => p.bullets),
  ];
  const flagged = new Set<string>();
  for (const text of texts) {
    for (const n of norm(text).match(/\d+(?:\.\d+)?/g) ?? []) {
      if (!numbers.has(n)) flagged.add(n);
    }
  }
  if (flagged.size) {
    warnings.push(`Numbers not found in your profile (verify or remove): ${[...flagged].join(", ")}`);
  }

  return { tailored: { ...t, skills, experience, projects }, warnings };
}
