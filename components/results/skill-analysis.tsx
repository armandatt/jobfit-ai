import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { SkillTag, type SkillTone } from "./skill-tag";

function Group({ title, hint, skills, tone, empty }: { title: string; hint?: string; skills: string[]; tone: SkillTone; empty: string }) {
  return (
    <div>
      <h3 className="text-sm font-medium">
        {title} <span className="font-normal text-fg-subtle">({skills.length})</span>
      </h3>
      {hint && <p className="mt-0.5 text-xs text-fg-subtle">{hint}</p>}
      {skills.length ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={title}>
          {skills.map((s) => (
            <SkillTag key={s} name={s} tone={tone} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-fg-subtle">{empty}</p>
      )}
    </div>
  );
}

export function SkillAnalysis({
  matched,
  missing,
  missingRequired,
  missingPreferred,
}: {
  matched: string[];
  missing: string[];
  missingRequired: string[];
  missingPreferred: string[];
}) {
  const key = (s: string) => s.trim().toLowerCase();
  const req = new Set(missingRequired.map(key));
  const pref = new Set(missingPreferred.map(key));
  const required = missing.filter((s) => req.has(key(s)));
  const preferred = missing.filter((s) => pref.has(key(s)) && !req.has(key(s)));
  const other = missing.filter((s) => !req.has(key(s)) && !pref.has(key(s)));

  return (
    <Card aria-labelledby="skills-title">
      <CardHeader id="skills-title" title="Skill analysis" description="What the job asks for, compared with what your resume shows." />
      <CardBody className="grid gap-8 md:grid-cols-2">
        <Group title="Matched skills" hint="In the job description and supported by your resume." skills={matched} tone="matched" empty="No matched skills found." />
        <div className="space-y-6">
          <Group
            title="Missing · required"
            hint="Must-haves your resume doesn't show yet."
            skills={required}
            tone="missing-required"
            empty="No missing required skills."
          />
          <Group
            title="Missing · preferred"
            hint="Nice-to-haves. Not mandatory."
            skills={preferred}
            tone="missing-preferred"
            empty="No missing preferred skills."
          />
          {other.length > 0 && <Group title="Missing · other" skills={other} tone="missing" empty="" />}
        </div>
      </CardBody>
    </Card>
  );
}
