import type { Analysis, Profile, Review, Tailored } from "./schemas";

const RULES = `Hard rules:
- Use ONLY facts present in the candidate profile. Never invent employers, projects, tools, metrics, dates or credentials.
- You may reorder, select and rephrase profile content to match the job; do not add numbers that are not in the profile.
- Output must be a single JSON object, no markdown.`;

export const SYSTEM = `You are a precise resume and application-tailoring engine. ${RULES}`;

export const parseProfilePrompt = (resumeText: string) => `
Extract a candidate profile from the resume text below.
Return a JSON object matching this shape exactly:
{"name":string,"email":string,"phone":string,"location":string,
"links":[{"label":string,"url":string}],"education":[{"school":string,"degree":string,"dates":string,"details":string}],
"skills":string[],"experience":[{"company":string,"role":string,"dates":string,"bullets":string[]}],
"projects":[{"name":string,"tech":string,"link":string,"bullets":string[]}],
"achievements":string[],"certifications":string[]}
Use empty strings or arrays when a fact is absent. Do not infer or invent facts. Keep original dates and metrics accurate.

RESUME TEXT:
${resumeText}`;

export const analyzePrompt = (jd: string, profile: Profile) => `
Analyze this job description and score the candidate's fit.

Return JSON: {"title":string,"company":string,"mustHave":string[],"niceToHave":string[],"keywords":string[],
"fit":{"score":0-100,"matched":string[],"gaps":string[]}}
Score honestly; list real gaps.

JOB DESCRIPTION:
${jd}

CANDIDATE PROFILE:
${JSON.stringify(profile)}`;

export const tailorPrompt = (profile: Profile, a: Analysis) => `
Tailor the candidate's application for this role.

Return JSON: {"headline":string,"summary":string (max 3 sentences),"skills":string[] (only skills in the profile, most relevant first),
"experience":[{"company","role","dates","bullets":string[] (2-4, action-first)}],
"projects":[{"name","tech","link","bullets":string[] (2-3)}] (pick the 3 most relevant),
"coverLetter":string (under 250 words, specific to the company and role, no clichés)}
Weave in job keywords only where the profile genuinely supports them.

JOB ANALYSIS:
${JSON.stringify(a)}

CANDIDATE PROFILE:
${JSON.stringify(profile)}`;

export const reviewPrompt = (profile: Profile, a: Analysis, t: Tailored) => `
Act as a strict recruiter and fact-checker. Review the tailored draft against the job and the source profile.
Flag: claims not supported by the profile, missing must-have keywords the profile can support, weak or vague bullets, ATS issues, cover-letter clichés.

Return JSON: {"score":0-100,"issues":string[],"fixes":string[]}

JOB ANALYSIS:
${JSON.stringify(a)}

SOURCE PROFILE:
${JSON.stringify(profile)}

DRAFT:
${JSON.stringify(t)}`;

export const revisePrompt = (profile: Profile, a: Analysis, t: Tailored, r: Review) => `
Revise the draft by applying the reviewer's fixes. Remove anything unsupported by the profile. Keep the same JSON shape as the draft.

JOB ANALYSIS:
${JSON.stringify(a)}

SOURCE PROFILE:
${JSON.stringify(profile)}

DRAFT:
${JSON.stringify(t)}

REVIEW:
${JSON.stringify(r)}`;
