import { z } from "zod";

const str = z.string().default("");
const strList = z.array(z.string()).default([]);

export const ProfileSchema = z.object({
  name: z.string().min(1),
  email: str,
  phone: str,
  location: str,
  links: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
  education: z
    .array(z.object({ school: z.string(), degree: z.string(), dates: str, details: str }))
    .default([]),
  skills: strList,
  experience: z
    .array(z.object({ company: z.string(), role: z.string(), dates: str, bullets: strList }))
    .default([]),
  projects: z
    .array(
      z.object({ name: z.string(), tech: str, link: str, bullets: strList })
    )
    .default([]),
  achievements: strList,
  certifications: strList,
});
export type Profile = z.infer<typeof ProfileSchema>;

export const AnalysisSchema = z.object({
  title: str,
  company: str,
  mustHave: strList,
  niceToHave: strList,
  keywords: strList,
  fit: z.object({
    score: z.number().min(0).max(100),
    matched: strList,
    gaps: strList,
  }),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export const TailoredSchema = z.object({
  headline: str,
  summary: str,
  skills: strList,
  experience: z
    .array(z.object({ company: z.string(), role: str, dates: str, bullets: strList }))
    .default([]),
  projects: z
    .array(z.object({ name: z.string(), tech: str, link: str, bullets: strList }))
    .default([]),
  coverLetter: str,
});
export type Tailored = z.infer<typeof TailoredSchema>;

export const ReviewSchema = z.object({
  score: z.number().min(0).max(100),
  issues: strList,
  fixes: strList,
});
export type Review = z.infer<typeof ReviewSchema>;

export const RequestSchema = z.discriminatedUnion("stage", [
  z.object({ stage: z.literal("parse-profile"), resumeText: z.string().min(40).max(45000) }),
  z.object({ stage: z.literal("analyze"), jobDescription: z.string().min(40).max(15000), profile: ProfileSchema }),
  z.object({ stage: z.literal("tailor"), profile: ProfileSchema, analysis: AnalysisSchema }),
  z.object({ stage: z.literal("review"), profile: ProfileSchema, analysis: AnalysisSchema, tailored: TailoredSchema }),
  z.object({
    stage: z.literal("revise"),
    profile: ProfileSchema,
    analysis: AnalysisSchema,
    tailored: TailoredSchema,
    review: ReviewSchema,
  }),
]);
