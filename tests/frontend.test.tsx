// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyzeWorkspace } from "@/components/analyze/analyze-workspace";
import { ResumeUploader } from "@/components/analyze/resume-uploader";
import { AnalysisProvider } from "@/components/providers/analysis-provider";
import { ResultsView } from "@/components/results/results-view";
import { AnalyzeRequestError, parseAnalyzeResponse, type AnalysisResponse } from "@/lib/client/analyze-api";
import { scoreCategory } from "@/lib/client/score-category";
import { validateJobDescription } from "@/lib/client/validate-input";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const RESPONSE: AnalysisResponse = {
  success: true,
  data: {
    matched_skills: ["React", "SQL"],
    missing_skills: ["AWS", "CI/CD"],
    rewritten_bullets: ["Developed a book exchange web app.", "Wrote Jest unit tests for the order service."],
    match_score: 64,
    reasons: {
      technical_skill_alignment: { score: 30, maximum: 40, reason: "Most required skills present." },
      experience_project_relevance: { score: 15, maximum: 25, reason: "Relevant project." },
      education_qualifications: { score: 12, maximum: 15, reason: "CS degree." },
      role_responsibility_alignment: { score: 5, maximum: 15, reason: "Limited evidence." },
      additional_strengths: { score: 2, maximum: 5, reason: "Some extras." },
    },
  },
  metadata: { model: "gemini:test", promptVersion: "v2", missingRequired: ["CI/CD"], missingPreferred: ["AWS"], warnings: [], redactions: {} },
};

const JD = "Full-Stack Developer. Required: React, Node.js, SQL, CI/CD. Preferred: AWS. Build APIs and UI features.";
const pdf = (size = 2048, name = "resume.pdf") => new File([new Uint8Array(size)], name, { type: "application/pdf" });

beforeEach(() => push.mockReset());
afterEach(() => cleanup());

describe("input validation", () => {
  it("validates job description length", () => {
    expect(validateJobDescription("")).toMatch(/Paste/);
    expect(validateJobDescription("too short")).toMatch(/too short/);
    expect(validateJobDescription(JD)).toBeNull();
  });
  it("maps score bands", () => {
    expect([10, 30, 50, 70, 90].map((s) => scoreCategory(s).label)).toEqual([
      "Very low alignment", "Low alignment", "Moderate alignment", "Good alignment", "Strong alignment",
    ]);
  });
});

describe("ResumeUploader", () => {
  function setup() {
    const onFileChange = vi.fn();
    render(
      <ResumeUploader mode="file" onModeChange={() => {}} file={null} onFileChange={onFileChange} resumeText="" onResumeTextChange={() => {}} />,
    );
    return { onFileChange, input: screen.getByTestId("resume-file-input") as HTMLInputElement };
  }

  it("accepts a PDF", async () => {
    const { onFileChange, input } = setup();
    await userEvent.upload(input, pdf());
    expect(onFileChange).toHaveBeenCalledWith(expect.objectContaining({ name: "resume.pdf" }));
  });

  it("rejects unsupported and oversized files", () => {
    const { onFileChange, input } = setup();
    fireEvent.change(input, { target: { files: [new File(["x"], "resume.txt", { type: "text/plain" })] } });
    expect(screen.getByRole("alert").textContent).toBe("Upload a PDF or DOCX file.");
    fireEvent.change(input, { target: { files: [pdf(5 * 1024 * 1024 + 1)] } });
    expect(screen.getByRole("alert").textContent).toMatch(/larger than 5 MB/);
    expect(onFileChange).toHaveBeenLastCalledWith(null);
  });

  it("shows file name/size with remove control", () => {
    const onFileChange = vi.fn();
    render(<ResumeUploader mode="file" onModeChange={() => {}} file={pdf(2048)} onFileChange={onFileChange} resumeText="" onResumeTextChange={() => {}} />);
    expect(screen.getByText("resume.pdf")).toBeTruthy();
    expect(screen.getByText(/2\.0 KB/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove file" }));
    expect(onFileChange).toHaveBeenCalledWith(null);
  });
});

describe("parseAnalyzeResponse", () => {
  it("accepts a valid response and rejects malformed ones", () => {
    expect(parseAnalyzeResponse(200, JSON.stringify(RESPONSE)).data.match_score).toBe(64);
    expect(() => parseAnalyzeResponse(200, "<html>")).toThrow(/unexpected response/);
    const bad = { ...RESPONSE, data: { ...RESPONSE.data, match_score: 99 } }; // != criteria sum
    expect(() => parseAnalyzeResponse(200, JSON.stringify(bad))).toThrow(/malformed/);
  });
  it("turns backend error codes into friendly messages", () => {
    const body = JSON.stringify({ success: false, error: { code: "SCANNED_PDF", message: "x" } });
    expect(() => parseAnalyzeResponse(422, body)).toThrow(/looks scanned/);
  });
});

describe("AnalyzeWorkspace", () => {
  async function fillAndSubmit() {
    await userEvent.upload(screen.getByTestId("resume-file-input"), pdf());
    fireEvent.change(screen.getByLabelText("Job description"), { target: { value: JD } });
    fireEvent.click(screen.getByRole("button", { name: /Analyze Resume/ }));
  }

  it("blocks empty submission with field errors", () => {
    const submit = vi.fn();
    render(<AnalysisProvider><AnalyzeWorkspace submit={submit} /></AnalysisProvider>);
    fireEvent.click(screen.getByRole("button", { name: /Analyze Resume/ }));
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual(["Upload your resume (PDF or DOCX).", "Paste the job description."]);
    expect(submit).not.toHaveBeenCalled();
  });

  it("shows the loader, sends a file request once, then navigates to results", async () => {
    let resolve!: (r: AnalysisResponse) => void;
    const submit = vi.fn<(input: unknown, opts?: unknown) => Promise<AnalysisResponse>>(() => new Promise((r) => (resolve = r)));
    render(<AnalysisProvider><AnalyzeWorkspace submit={submit} /></AnalysisProvider>);
    await fillAndSubmit();
    expect(screen.getByText("Analyzing your resume")).toBeTruthy();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]![0]).toMatchObject({ kind: "file", promptVersion: "v2", jobDescription: JD });
    await act(async () => resolve(RESPONSE));
    expect(push).toHaveBeenCalledWith("/results");
  });

  it("shows an error and keeps inputs when the request fails", async () => {
    const submit = vi.fn().mockRejectedValue(new AnalyzeRequestError("The AI service is unavailable right now.", "MODEL_ERROR", 502));
    render(<AnalysisProvider><AnalyzeWorkspace submit={submit} /></AnalysisProvider>);
    await fillAndSubmit();
    await waitFor(() => expect(screen.getByText("Analysis failed")).toBeTruthy());
    expect(screen.getByText(/unavailable right now/)).toBeTruthy();
    expect(screen.getByText("resume.pdf")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("ResultsView", () => {
  const renderResults = () =>
    render(
      <AnalysisProvider initialAnalysis={{ response: RESPONSE, sourceLabel: "PDF upload", completedAt: 0 }}>
        <ResultsView />
      </AnalysisProvider>,
    );

  it("renders backend scores, category, skills and bullets", () => {
    renderResults();
    expect(screen.getByRole("img", { name: "Match score 64 out of 100: Good alignment" })).toBeTruthy();
    expect(screen.getByTestId("criterion-technical_skill_alignment").textContent).toMatch(/30\s*\/ 40/);
    expect(screen.getByRole("progressbar", { name: /Role Responsibility Alignment: 5 of 15/ })).toBeTruthy();
    expect(screen.getByRole("list", { name: "Matched skills" }).textContent).toContain("React");
    expect(screen.getByRole("list", { name: "Missing · required" }).textContent).toContain("CI/CD");
    expect(screen.getByRole("list", { name: "Missing · preferred" }).textContent).toContain("AWS");
    expect(screen.getByText("Developed a book exchange web app.")).toBeTruthy();
  });

  it("copies all bullets and the JSON", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderResults();
    fireEvent.click(screen.getByRole("button", { name: /Copy all/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("• Developed a book exchange web app.\n• Wrote Jest unit tests for the order service."));
    fireEvent.click(screen.getByRole("button", { name: /Copy JSON/ }));
    await waitFor(() => expect(JSON.parse(writeText.mock.calls[1]![0])).toEqual(RESPONSE.data));
  });

  it("shows an empty state when there is no analysis", () => {
    render(<AnalysisProvider><ResultsView /></AnalysisProvider>);
    expect(screen.getByText("No analysis to show")).toBeTruthy();
  });
});
