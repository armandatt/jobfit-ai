import resumes from "@/evaluation/fixtures/synthetic-resume.json";
import jds from "@/evaluation/fixtures/synthetic-jd.json";
import type { ModelClient, GenerateRequest } from "@/lib/ai/model-client";
import type { ModelAnalysis } from "@/lib/validation/analysis.schema";

export { resumes, jds };

/** Mock client returning queued responses and recording every request sent. */
export function mockClient(responses: string[]): ModelClient & { calls: GenerateRequest[] } {
  const calls: GenerateRequest[] = [];
  return {
    name: "mock:test",
    calls,
    async generate(req) {
      calls.push(req);
      const next = responses.shift();
      if (next === undefined) throw new Error("no more mock responses");
      return next;
    },
  };
}

/** A valid, grounded model response for strong_fullstack vs fullstack_required_preferred. */
export function goodAnalysis(): ModelAnalysis {
  return {
    jd_requirements: {
      required_skills: ["JavaScript", "React", "Node.js", "REST APIs", "SQL", "Git"],
      preferred_skills: ["Docker", "AWS", "Jest"],
    },
    resume_skills: ["JavaScript", "TypeScript", "React", "Node.js", "Express.js", "PostgreSQL", "Docker", "Git", "Jest"],
    matched_skills: [
      { skill: "React", jd_priority: "required", evidence_type: "explicit", evidence: "Campus Marketplace (React, Node.js, PostgreSQL)" },
      { skill: "REST APIs", jd_priority: "required", evidence_type: "explicit", evidence: "Built REST APIs in Node.js and Express.js" },
      { skill: "SQL", jd_priority: "required", evidence_type: "inferred", evidence: "React, Node.js, PostgreSQL" },
      { skill: "Jest", jd_priority: "preferred", evidence_type: "explicit", evidence: "Wrote unit tests with Jest for the order service" },
    ],
    missing_skills: [{ skill: "AWS", jd_priority: "preferred" }],
    rewritten_bullets: [
      { original: "made a web app where students can buy and sell used books", rewritten: "Developed a web application that lets students buy and sell used books." },
      { original: "worked with the team to containerize services using Docker", rewritten: "Collaborated with the team to containerize services using Docker." },
      { original: "Wrote unit tests with Jest for the order service", rewritten: "Wrote Jest unit tests for the order service." },
    ],
    criteria: {
      technical_skill_alignment: { score: 36, reason: "All required skills evidenced; AWS (preferred) missing." },
      experience_project_relevance: { score: 22, reason: "Relevant internship building REST APIs plus a full-stack project." },
      education_qualifications: { score: 14, reason: "B.Tech in Computer Science matches the qualification." },
      role_responsibility_alignment: { score: 13, reason: "Built APIs and wrote tests, as the role requires." },
      additional_strengths: { score: 4, reason: "Docker and JWT auth experience." },
    },
    match_score: 89,
  };
}
