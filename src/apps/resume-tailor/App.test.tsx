import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import ResumeTailorApp from "./App";
import { SAMPLE_POSTING, SAMPLE_RESUME } from "./sample.fixture";
import { RESUME_KEY } from "./storage";

function fill(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

const network = {
  fetch: vi.fn(),
  xhr: vi.fn(),
  beacon: vi.fn(),
  socket: vi.fn(),
};

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal("fetch", network.fetch);
  vi.stubGlobal("XMLHttpRequest", network.xhr);
  vi.stubGlobal("WebSocket", network.socket);
  Object.defineProperty(navigator, "sendBeacon", { value: network.beacon, configurable: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const spy of Object.values(network)) spy.mockClear();
});

describe("Resume tailor", () => {
  it("shows the seven steps and the how-it-works panel", () => {
    render(<ResumeTailorApp />);
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent?.replace(/^\d+Step \d+: /, ""));
    expect(headings).toEqual([
      "My resume",
      "Job description",
      "What ATS will look for",
      "Match",
      "Questions for the gaps",
      "ATS format checks",
      "Tailored draft",
    ]);
    expect(screen.getByText("How it works")).toBeInTheDocument();
    expect(screen.getByText("Stays in your browser. Nothing is uploaded.")).toBeInTheDocument();
  });

  it("runs the whole flow without a single network call", () => {
    render(<ResumeTailorApp />);
    fill(/Resume, as plain text/, SAMPLE_RESUME);
    fill(/Job posting/, SAMPLE_POSTING);

    const ats = screen.getByRole("region", { name: /What ATS will look for/ });
    expect(within(ats).getByText("Senior Platform Engineer")).toBeInTheDocument();
    expect(within(ats).getAllByText("Kubernetes").length).toBeGreaterThan(0);

    const match = screen.getByRole("region", { name: /Match/ });
    expect(within(match).getByText("Estimated match")).toBeInTheDocument();
    expect(within(match).getAllByText(/Found in Experience, line/).length).toBeGreaterThan(0);

    const questions = screen.getByRole("region", { name: /Questions for the gaps/ });
    const k8s = within(questions).getByRole("group", { name: /The posting asks for Kubernetes/ });
    fireEvent.click(within(k8s).getByRole("radio", { name: "Yes" }));
    fireEvent.change(screen.getByLabelText("Where, and what did you do?"), {
      target: { value: "moved staging services to k8s" },
    });
    expect(screen.getByText("Moved staging services to Kubernetes.")).toBeInTheDocument();

    const draft = screen.getByLabelText(/Draft \(you can edit it here\)/) as HTMLTextAreaElement;
    expect(draft.value).toContain("- Moved staging services to Kubernetes.");
    expect(draft.value).toContain("Jest, Kubernetes");

    expect(screen.getByText("With your confirmed answers")).toBeInTheDocument();
    for (const spy of Object.values(network)) expect(spy).not.toHaveBeenCalled();
  });

  it("keeps inline edits until the user rebuilds", () => {
    render(<ResumeTailorApp />);
    fill(/Resume, as plain text/, SAMPLE_RESUME);
    fill(/Job posting/, SAMPLE_POSTING);
    fill(/Draft \(you can edit it here\)/, "My own edit");
    expect((screen.getByLabelText(/Draft/) as HTMLTextAreaElement).value).toBe("My own edit");
    fireEvent.click(screen.getByRole("button", { name: "Rebuild draft" }));
    expect((screen.getByLabelText(/Draft/) as HTMLTextAreaElement).value).toBe(SAMPLE_RESUME);
  });

  it("saves the resume in this browser and clears it on request", () => {
    const { unmount } = render(<ResumeTailorApp />);
    fill(/Resume, as plain text/, SAMPLE_RESUME);
    expect(window.localStorage.getItem(RESUME_KEY)).toBe(SAMPLE_RESUME);
    unmount();

    render(<ResumeTailorApp />);
    expect((screen.getByLabelText(/Resume, as plain text/) as HTMLTextAreaElement).value).toBe(SAMPLE_RESUME);
    fireEvent.click(screen.getByRole("button", { name: "Clear saved resume" }));
    expect(window.localStorage.getItem(RESUME_KEY)).toBeNull();
    expect((screen.getByLabelText(/Resume, as plain text/) as HTMLTextAreaElement).value).toBe("");
  });

  it("still works when the browser blocks storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<ResumeTailorApp />);
    fill(/Resume, as plain text/, SAMPLE_RESUME);
    fill(/Job posting/, SAMPLE_POSTING);
    expect(screen.getByText(/isn't letting the page save/)).toBeInTheDocument();
    expect(screen.getByText("Estimated match")).toBeInTheDocument();
  });

  it("announces the result politely once typing settles", () => {
    vi.useFakeTimers();
    try {
      render(<ResumeTailorApp />);
      fill(/Resume, as plain text/, SAMPLE_RESUME);
      fill(/Job posting/, SAMPLE_POSTING);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      const live = screen.getAllByRole("status").find((el) => el.textContent?.startsWith("Estimated match"));
      expect(live).toHaveAttribute("aria-live", "polite");
      expect(live?.textContent).toMatch(/^Estimated match \d+ percent\. \d+ items missing\.$/);
    } finally {
      vi.useRealTimers();
    }
  });
});
