import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ResumeTailorApp from "./App";
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_TEMPLATE } from "./sample";
import { RESUME_KEY } from "./storage";

/** A Blob's text (jsdom's Blob has no .text()). */
function read(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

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

  it("tries the example without touching the saved resume, and clears back to it", () => {
    window.localStorage.setItem(RESUME_KEY, "My real resume");
    render(<ResumeTailorApp />);
    fireEvent.click(screen.getByRole("button", { name: "Try an example" }));

    const resume = screen.getByLabelText(/Resume, as plain text/) as HTMLTextAreaElement;
    expect(resume.value).toBe(SAMPLE_RESUME);
    expect((screen.getByLabelText(/Job posting/) as HTMLTextAreaElement).value).toBe(SAMPLE_POSTING);
    expect(screen.getByText(/Showing sample data: a made-up resume and job posting/)).toBeInTheDocument();
    expect(screen.getByText("Estimated match")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear saved resume" })).toBeNull();
    expect(window.localStorage.getItem(RESUME_KEY)).toBe("My real resume");

    // Editing while the example shows still saves nothing.
    fill(/Resume, as plain text/, `${SAMPLE_RESUME}\nMore`);
    expect(window.localStorage.getItem(RESUME_KEY)).toBe("My real resume");

    fireEvent.click(screen.getByRole("button", { name: "Clear example" }));
    expect((screen.getByLabelText(/Resume, as plain text/) as HTMLTextAreaElement).value).toBe(
      "My real resume",
    );
    expect((screen.getByLabelText(/Job posting/) as HTMLTextAreaElement).value).toBe("");
    expect(screen.queryByText(/Showing sample data/)).toBeNull();
    expect(window.localStorage.getItem(RESUME_KEY)).toBe("My real resume");
  });

  it("clears the example back to an empty page when nothing was saved", () => {
    render(<ResumeTailorApp />);
    fireEvent.click(screen.getByRole("button", { name: "Try an example" }));
    expect(window.localStorage.getItem(RESUME_KEY)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear example" }));
    expect((screen.getByLabelText(/Resume, as plain text/) as HTMLTextAreaElement).value).toBe("");
    expect(window.localStorage.getItem(RESUME_KEY)).toBeNull();
  });

  it("shows five gap questions and keeps the rest behind a toggle, answered ones always visible", () => {
    render(<ResumeTailorApp />);
    fill(/Resume, as plain text/, SAMPLE_RESUME);
    fill(/Job posting/, SAMPLE_POSTING);
    const questions = screen.getByRole("region", { name: /Questions for the gaps/ });
    const groups = () => within(questions).getAllByRole("group");
    expect(groups()).toHaveLength(5);
    expect(groups()[0]).toHaveAccessibleName(/asks for/);

    const toggle = within(questions).getByRole("button", { name: /^Show \d+ more questions?$/ });
    const total = 5 + Number(/\d+/.exec(toggle.textContent ?? "")?.[0]);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const region = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(region).toHaveAttribute("role", "region");
    expect(groups()).toHaveLength(total);

    // Answer one of the extra questions, then collapse: it stays on screen.
    const last = groups()[total - 1]!;
    const prompt = last.querySelector("legend")?.textContent ?? "";
    fireEvent.click(within(last).getByRole("radio", { name: "No" }));
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(groups()).toHaveLength(6);
    expect(groups()[5]?.querySelector("legend")?.textContent).toBe(prompt);
    expect(toggle).toHaveTextContent(`Show ${total - 6} more question${total - 6 === 1 ? "" : "s"}`);
  });

  it("starts from the blank template, recognises it and explains the format", () => {
    render(<ResumeTailorApp />);
    const start = screen.getByRole("button", { name: "Start from template" });
    fireEvent.click(start);
    const box = screen.getByLabelText(/Resume, as plain text/) as HTMLTextAreaElement;
    expect(box.value).toMatch(/^---\nname: Your Name\n/);
    expect(screen.getByText(/^Template format: 6 sections, 4 entries\.$/)).toBeInTheDocument();
    // Only when the box is empty: never over someone's resume.
    expect(start).toBeDisabled();
    expect(screen.getByText("Template format")).toBeInTheDocument();
    expect(screen.getByText(/### Company \| Job title for each role/)).toBeInTheDocument();
  });

  it("lists the lines the template parser couldn't place", () => {
    render(<ResumeTailorApp />);
    fill(/Resume, as plain text/, `${SAMPLE_TEMPLATE}\n| a | b |\n`);
    expect(screen.getByText("1 line to look at")).toBeInTheDocument();
    expect(screen.getByText(/Tables aren't supported/)).toBeInTheDocument();
  });

  it("builds a template draft and downloads it as a PDF, without the network", async () => {
    const blobs: Blob[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: vi.fn((b: Blob) => {
          blobs.push(b);
          return "blob:resume";
        }),
        revokeObjectURL: vi.fn(),
      }),
    );
    const clicks: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download);
    });
    render(<ResumeTailorApp />);
    fill(/Resume, as plain text/, SAMPLE_TEMPLATE);
    fill(/Job posting/, SAMPLE_POSTING);
    const questions = screen.getByRole("region", { name: /Questions for the gaps/ });
    const k8s = within(questions).getByRole("group", { name: /The posting asks for Kubernetes/ });
    fireEvent.click(within(k8s).getByRole("radio", { name: "Yes" }));
    fireEvent.change(screen.getByLabelText("Where, and what did you do?"), {
      target: { value: "ran the staging cluster on k8s" },
    });
    const draft = screen.getByLabelText(/Draft, in the template format/) as HTMLTextAreaElement;
    expect(draft.value).toContain("#### Platform & APIs");
    expect(draft.value).toContain("- Ran the staging cluster on Kubernetes.");
    expect(draft.value).toContain("- **Cloud & DevOps:** Docker, GitHub Actions, CI/CD, Kubernetes");

    fireEvent.click(screen.getByRole("button", { name: "Download .md" }));
    expect(await read(blobs[0])).toBe(draft.value);
    fireEvent.click(screen.getByRole("button", { name: "Download .txt" }));
    expect(await read(blobs[1])).toMatch(/^Jordan Avery\nSoftware Engineer \| Web Platforms & APIs\n/);

    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(clicks).toContain("Jordan_Avery_Resume_Senior_Platform_Engineer.pdf"), {
      timeout: 5000,
    });
    const pdf = blobs.at(-1)!;
    expect(pdf.type).toBe("application/pdf");
    const head = (await read(pdf)).slice(0, 5);
    expect(head).toBe("%PDF-");
    for (const spy of Object.values(network)) expect(spy).not.toHaveBeenCalled();
  });
});
