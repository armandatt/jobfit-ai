/**
 * File-based experiment persistence (no database). Each experiment gets its own directory;
 * runs are appended as JSON lines so partial runs survive crashes, and nothing is overwritten.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ExperimentManifest, ReviewFile, RunRecord } from "./types/evaluation";

export const RESULTS_DIR = path.join(process.cwd(), "evaluation/results");

export function newExperimentId(name: string, now = new Date()): string {
  const ts = now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15); // 20261121-134501
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "experiment";
  return `${ts}-${slug}`;
}

export class ExperimentStore {
  constructor(
    readonly id: string,
    readonly root = RESULTS_DIR,
  ) {}

  get dir() {
    return path.join(this.root, this.id);
  }
  private file(name: string) {
    return path.join(this.dir, name);
  }

  /** Create a NEW experiment directory; refuses to reuse an existing one. */
  create(manifest: ExperimentManifest): void {
    if (existsSync(this.dir)) throw new Error(`Experiment ${this.id} already exists; refusing to overwrite.`);
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(this.file("manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    writeFileSync(this.file("runs.jsonl"), "");
  }

  exists(): boolean {
    return existsSync(this.file("manifest.json"));
  }

  appendRun(r: RunRecord): void {
    appendFileSync(this.file("runs.jsonl"), JSON.stringify(r) + "\n");
  }

  /** Synthetic bullet text for human review only (not part of runs.jsonl). */
  appendFlaggedBullet(b: { key: string; test_case_id: string; original: string; rewritten: string }): void {
    appendFileSync(this.file("flagged-bullets.jsonl"), JSON.stringify(b) + "\n");
  }

  readFlaggedBullets(): Map<string, { key: string; test_case_id: string; original: string; rewritten: string }> {
    const f = this.file("flagged-bullets.jsonl");
    if (!existsSync(f)) return new Map();
    return new Map(
      readFileSync(f, "utf8")
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as { key: string; test_case_id: string; original: string; rewritten: string })
        .map((b) => [b.key, b]),
    );
  }

  readManifest(): ExperimentManifest {
    return JSON.parse(readFileSync(this.file("manifest.json"), "utf8")) as ExperimentManifest;
  }

  readRuns(): RunRecord[] {
    if (!existsSync(this.file("runs.jsonl"))) return [];
    return readFileSync(this.file("runs.jsonl"), "utf8")
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l) as RunRecord);
  }

  readReviews(): ReviewFile {
    const f = this.file("review.json");
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as ReviewFile) : {};
  }

  /** Writes review.json entries for new flags without touching existing human verdicts. */
  mergeReviewTemplate(keys: string[]): void {
    const current = this.readReviews();
    for (const k of keys) current[k] ??= { verdict: null, note: "" };
    writeFileSync(this.file("review.json"), JSON.stringify(current, null, 2) + "\n");
  }

  write(name: string, content: string): string {
    const f = this.file(name);
    mkdirSync(path.dirname(f), { recursive: true });
    writeFileSync(f, content);
    return f;
  }
}

export function listExperiments(root = RESULTS_DIR): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(root, d.name, "manifest.json")))
    .map((d) => d.name)
    .sort();
}
