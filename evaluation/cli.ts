/**
 * ResumeFit AI evaluation CLI.
 *
 *   npm run evaluate -- --preset smoke                    # 6 calls, integration check
 *   npm run evaluate -- --preset prompt-comparison --yes  # RQ1 (75 calls)
 *   npm run evaluate -- --preset model-comparison --yes   # RQ2 (needs OPENAI_API_KEY)
 *   npm run evaluate -- --preset consistency --yes        # 5 cases × 3 repeats
 *   npm run evaluate -- --models gemini --prompts v2 --cases TC001,TC021 --repeats 2
 *   npm run evaluate -- --resume <experiment-id> --preset prompt-comparison --yes
 *   npm run evaluate:report -- <experiment-id|latest>
 *   npm run evaluate:validate
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadDataset } from "./datasets/dataset-schema";
import { generateReport } from "./reports/generate-report";
import { runExperiment, planJobs, type Pricing } from "./runners/run-experiment";
import { PRESETS, type Provider } from "./runners/presets";
import { ExperimentStore, listExperiments } from "./storage";
import { createGeminiClient } from "@/lib/ai/gemini";
import { createOpenAIClient } from "@/lib/ai/openai";
import { ModelError, type ModelClient } from "@/lib/ai/model-client";
import { PROMPT_VERSIONS, type PromptVersion } from "@/lib/prompts/prompt-types";

/** Jobs above this count require --yes (avoid accidental paid runs). */
const CONFIRM_THRESHOLD = 10;

for (const f of [".env", ".env.local"]) {
  try {
    if (existsSync(f)) process.loadEnvFile(f);
  } catch {
    /* ignore malformed env files; providers will report missing keys */
  }
}

export function createClients(providers: Provider[]) {
  const clients: ModelClient[] = [];
  const skipped: { provider: string; reason: string }[] = [];
  for (const p of providers) {
    try {
      clients.push(p === "gemini" ? createGeminiClient(undefined) : createOpenAIClient());
    } catch (e) {
      if (e instanceof ModelError && e.kind === "config") skipped.push({ provider: p, reason: e.message });
      else throw e;
    }
  }
  return { clients, skipped };
}

function loadPricing(): Pricing {
  const f = path.join(process.cwd(), "evaluation/pricing.json");
  if (!existsSync(f)) return null;
  const json = JSON.parse(readFileSync(f, "utf8")) as Record<string, unknown>;
  const entries = Object.entries(json).filter(([k]) => !k.startsWith("_"));
  return entries.length ? (Object.fromEntries(entries) as NonNullable<Pricing>) : null;
}

const list = (v: string | undefined) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : undefined);

async function main() {
  const [cmd = "run", ...rest] = process.argv.slice(2);
  if (cmd === "validate") {
    const { dataset, sha256 } = loadDataset();
    console.log(`Dataset ${dataset.dataset_id} v${dataset.version}: ${dataset.cases.length} cases valid (sha256 ${sha256.slice(0, 12)}, status ${dataset.review_status}).`);
    return;
  }
  if (cmd === "list") {
    console.log(listExperiments().join("\n") || "No experiments yet.");
    return;
  }
  if (cmd === "report") {
    const ids = listExperiments();
    const id = rest[0] === "latest" || !rest[0] ? ids.at(-1) : rest[0];
    if (!id) throw new Error("No experiments found.");
    const { dataset } = loadDataset();
    const { files } = generateReport(new ExperimentStore(id), dataset);
    console.log(`Report written:\n  ${files.join("\n  ")}`);
    return;
  }
  if (cmd !== "run") throw new Error(`Unknown command "${cmd}". Use run | report | validate | list.`);

  const { values } = parseArgs({
    args: rest,
    options: {
      preset: { type: "string" },
      models: { type: "string" },
      prompts: { type: "string" },
      cases: { type: "string" },
      repeats: { type: "string" },
      concurrency: { type: "string", default: "2" },
      retries: { type: "string", default: "1" },
      name: { type: "string" },
      resume: { type: "string" },
      yes: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const preset = values.preset ? PRESETS[values.preset] : undefined;
  if (values.preset && !preset) throw new Error(`Unknown preset. Options: ${Object.keys(PRESETS).join(", ")}`);

  const providers = (list(values.models) ?? preset?.providers ?? ["gemini"]) as Provider[];
  const prompts = (list(values.prompts) ?? preset?.prompts ?? ["v0", "v1", "v2"]) as PromptVersion[];
  const bad = prompts.filter((p) => !(PROMPT_VERSIONS as readonly string[]).includes(p));
  if (bad.length) throw new Error(`Unknown prompt version(s): ${bad.join(", ")}`);
  const caseIds = list(values.cases) ?? preset?.cases;
  const repeats = Number(values.repeats ?? preset?.repeats ?? 1);

  const { dataset, sha256 } = loadDataset();
  const { clients, skipped } = createClients(providers);
  for (const s of skipped) console.warn(`! Skipping ${s.provider}: ${s.reason}`);
  if (!clients.length) {
    console.error("No model available: set GEMINI_API_KEY (and optionally OPENAI_API_KEY) in .env or .env.local.");
    process.exitCode = 1;
    return;
  }

  const opts = {
    name: values.name ?? values.preset ?? "custom",
    clients,
    skippedModels: skipped,
    promptVersions: prompts,
    dataset,
    datasetSha256: sha256,
    caseIds,
    repeats,
    concurrency: Number(values.concurrency),
    retries: Number(values.retries),
    pricing: loadPricing(),
    resumeId: values.resume,
  };
  const { jobs } = planJobs(opts);
  console.log(`Plan: ${clients.map((c) => c.name).join(", ")} × prompts ${prompts.join(",")} × ${jobs.length / clients.length / prompts.length / repeats} cases × ${repeats} repeat(s) = ${jobs.length} model calls.`);
  if (values["dry-run"]) return;
  if (jobs.length > CONFIRM_THRESHOLD && !values.yes) {
    console.error(`This makes ${jobs.length} paid API calls. Re-run with --yes to confirm.`);
    process.exitCode = 1;
    return;
  }

  const started = Date.now();
  const { store, records } = await runExperiment({
    ...opts,
    onProgress: (done, total, r) =>
      console.log(`[${done}/${total}] ${r.run_id} ${r.status}${r.error_code ? ` (${r.error_code})` : ""}${r.latency_ms ? ` ${(r.latency_ms / 1000).toFixed(1)}s` : ""}${r.status === "success" ? ` json_valid=${r.json_valid} score=${r.predicted_score ?? "-"}` : ""}`),
  });
  const failed = records.filter((r) => r.status === "error").length;
  console.log(`\nExperiment ${store.id}: ${records.length - failed} succeeded, ${failed} failed in ${((Date.now() - started) / 1000).toFixed(0)}s.`);
  const { files } = generateReport(store, dataset);
  console.log(`Report: ${files.find((f) => f.endsWith("report.md"))}`);
}

main().catch((e) => {
  console.error(`Error: ${(e as Error).message}`);
  process.exitCode = 1;
});
