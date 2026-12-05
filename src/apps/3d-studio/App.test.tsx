import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { resetReachability, resetSession } from "@/api/client";
import { Studio } from "./App";
import { makeApi } from "./api";
import { createFakeStudio, fakeFetch, type FakeStudio } from "./fakeStudio";

const viewer = vi.hoisted(() => ({
  load: vi.fn(() => ({ x: 80, y: 75, z: 67 })),
  reset: vi.fn(),
  zoom: vi.fn(),
  setMeasure: vi.fn(),
  setColors: vi.fn(),
  snapshot: vi.fn(() => "data:image/png;base64,"),
  dispose: vi.fn(),
}));
vi.mock("./viewer3d", () => ({ createViewer: () => viewer, RENDERER_OPTIONS: {} }));

let fake: FakeStudio;
const posts = () =>
  (fetch as unknown as { mock: { calls: [string, RequestInit | undefined][] } }).mock.calls
    .filter(([, init]) => init?.method && init.method !== "GET")
    .map(
      ([url, init]) =>
        `${init?.method} ${new URL(url, "http://x").pathname.replace("/api/apps/3d-studio/", "")}`,
    );

function setup(path = "/apps/3d-studio") {
  const api = makeApi("");
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Studio api={api} pollMs={15} debounceMs={20} />
    </MemoryRouter>,
  );
  return { user };
}

beforeEach(() => {
  fake = createFakeStudio({ renderTicks: 1 });
  fake.seed();
  vi.stubGlobal("fetch", vi.fn(fakeFetch(fake)));
  URL.createObjectURL = vi.fn(() => "blob:sample");
  URL.revokeObjectURL = vi.fn();
  Object.values(viewer).forEach((f) => f.mockClear());
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetReachability();
  resetSession();
});

const standId = () => [...fake.projects.values()].find((r) => r.project.name === "Phone stand")!.project.id;
const idOf = (name: string) => [...fake.projects.values()].find((r) => r.project.name === name)!.project.id;

describe("3D studio", () => {
  it("lists projects with their state and opens one", async () => {
    const { user } = setup();
    const list = await screen.findByRole("list", { name: "Projects" });
    expect(within(list).getByText("Phone stand")).toBeInTheDocument();
    expect(within(list).getByText("Check the spec")).toBeInTheDocument();
    expect(within(list).getByText("Failed")).toBeInTheDocument();
    await user.click(within(list).getByText("Phone stand"));
    expect(await screen.findByRole("heading", { name: "Phone stand", level: 2 })).toBeInTheDocument();
  });

  it("new project: description + picture, the hint, then the spec checklist with Continue refusing missing values", async () => {
    const { user } = setup("/apps/3d-studio?new=1");
    expect(
      screen.getByText(/A photo of a sketch with measurements written on it works best/),
    ).toHaveTextContent("No people or personal items: pictures are read by Gemini's free tier.");
    await user.type(screen.getByLabelText("What should it be?"), "A phone stand");
    const png = new File([new Uint8Array([1, 2, 3])], "sketch.png", { type: "image/png" });
    await user.upload(screen.getByTestId("picture-files"), png);
    expect(screen.getByRole("img", { name: "sketch.png" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Read the pictures" }));

    expect(await screen.findByText("Check what was read", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(posts()).toEqual([
      "POST projects",
      expect.stringMatching(/^POST projects\/stp_\w+\/uploads$/),
      expect.stringMatching(/read$/),
    ]);

    // Badges per measurement; missing rows highlighted.
    const lip = screen.getByLabelText(/Lip height/);
    expect(lip.closest("li")).toHaveAttribute("data-source", "missing");
    expect(screen.getAllByText("From your sketch").length).toBe(2);
    expect(screen.getAllByText("Estimated").length).toBe(2);

    await user.click(screen.getByRole("button", { name: "Make the model" }));
    expect(screen.getByRole("alert")).toHaveTextContent("2 measurements are still missing");
    expect(lip).toHaveFocus();
    expect(posts().some((p) => p.endsWith("generate"))).toBe(false);

    await user.type(lip, "10");
    expect(lip.closest("li")).toHaveAttribute("data-source", "from-user");
    await user.type(screen.getByLabelText(/Cable slot width/), "14");
    await user.click(screen.getAllByRole("button", { name: "Looks right" })[0]!);
    await user.click(screen.getByRole("button", { name: "Make the model" }));

    // The pipeline runs to the end (with one automatic fix round) and the model view shows.
    expect(await screen.findByRole("heading", { name: "Settings" }, { timeout: 5000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Ready")).toBeInTheDocument(), { timeout: 5000 });
    const review = screen.getByRole("heading", { name: "AI review" }).parentElement!;
    await waitFor(() => expect(within(review).getByText("Needs fixes")).toBeInTheDocument());
    expect(within(review).getByText("Looks right")).toBeInTheDocument();
    expect(within(review).getByText(/The cable slot from the sketch is missing/)).toBeInTheDocument();
  });

  it("model view: viewer loads the STL, sliders re-render once after a pause, downloads link STL and 3MF", async () => {
    const { user } = setup(`/apps/3d-studio?project=${standId()}`);
    await waitFor(() => expect(viewer.load).toHaveBeenCalled(), { timeout: 3000 });
    expect(screen.getByRole("link", { name: "STL" })).toHaveAttribute(
      "href",
      expect.stringMatching(/model\.stl$/),
    );
    expect(screen.getByRole("link", { name: "3MF (Creality Print / Orca)" })).toHaveAttribute(
      "href",
      expect.stringMatching(/model\.3mf$/),
    );
    expect(screen.getAllByRole("img", { name: /Version 2, (angled|front|side|top) view/ })).toHaveLength(4);

    const width = screen.getByRole("slider", { name: "Width" });
    fireEvent.change(width, { target: { value: "95" } });
    fireEvent.change(width, { target: { value: "100" } });
    expect(screen.getByText("Re-rendering when you stop…")).toBeInTheDocument();
    await waitFor(() => expect(posts().filter((p) => p.endsWith("/render"))).toHaveLength(1));
    const call = (fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls.find(([u]) =>
      u.endsWith("/render"),
    )!;
    expect(JSON.parse(String(call[1].body)).values.width).toBe(100);
    // The new render finishes and the viewer gets the new STL.
    const loads = viewer.load.mock.calls.length;
    await waitFor(() => expect(viewer.load.mock.calls.length).toBeGreaterThan(loads), { timeout: 3000 });

    // Booleans are checkboxes.
    expect(screen.getByRole("checkbox", { name: "Cable slot in the lip" })).toBeChecked();
    // Viewer controls.
    await user.click(screen.getByRole("button", { name: "Reset view" }));
    expect(viewer.reset).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Measure" }));
    expect(viewer.setMeasure).toHaveBeenLastCalledWith(true, expect.any(Function));
    act(() => (viewer.setMeasure.mock.lastCall as unknown as [boolean, (mm: number) => void])[1](42.25));
    expect(screen.getByText("42.3 mm")).toBeInTheDocument();
  });

  it("presets save and apply; versions compare; ask for a change starts a refine", async () => {
    const { user } = setup(`/apps/3d-studio?project=${standId()}`);
    await screen.findByRole("heading", { name: "Presets" });
    await waitFor(() => expect(screen.getByRole("slider", { name: "Width" })).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Apply Tablet" }));
    expect(screen.getByRole("slider", { name: "Width" })).toHaveValue("120");
    await user.type(screen.getByLabelText("Preset name"), "Wide");
    await user.click(screen.getByRole("button", { name: "Save preset" }));
    expect(await screen.findByText("Wide")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Compare two versions" }));
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Cable slot in the lip")).toBeInTheDocument();

    await user.type(screen.getByLabelText("What should change?"), "Round the corners");
    await user.click(screen.getByRole("button", { name: "Ask for the change" }));
    await waitFor(() => expect(posts().some((p) => p.endsWith("/refine"))).toBe(true));
  });

  it("failed: shows the error and Retry queues it again", async () => {
    const { user } = setup(`/apps/3d-studio?project=${idOf("Shelf bracket")}`);
    const alert = await screen.findByRole("alert", { name: "Failed" });
    expect(alert).toHaveTextContent("OpenSCAD couldn't run the model script.");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("region", { name: "Progress" })).toBeInTheDocument();
    expect(posts()).toContain(`POST projects/${idOf("Shelf bracket")}/retry`);
  });

  it("running: shows the AI steps with the current one marked", async () => {
    fake.pause(true);
    setup(`/apps/3d-studio?project=${idOf("Cable clip")}`);
    const progress = await screen.findByRole("region", { name: "Progress" });
    const [read, model] = within(progress).getAllByRole("listitem");
    expect(read).toHaveTextContent("Reading the picture");
    expect(read).toHaveAttribute("data-at", "done");
    expect(model).toHaveTextContent("Writing the model");
    expect(model).toHaveAttribute("aria-current", "step");
    expect(within(progress).getByRole("button", { name: "Stop" })).toBeInTheDocument();
  });
});
