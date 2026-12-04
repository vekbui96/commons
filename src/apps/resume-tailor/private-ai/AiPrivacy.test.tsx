import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { resetReachability, resetSession } from "@/api/client";
import { SAMPLE_POSTING, SAMPLE_RESUME } from "../sample";
import { tailor } from "../tailor";
import { errorText } from "./labels";
import { mockApi, status } from "./mockApi";
import PrivateAi from "./PrivateAi";

const source = {
  resume: SAMPLE_RESUME,
  posting: SAMPLE_POSTING,
  result: tailor(SAMPLE_RESUME, SAMPLE_POSTING),
  answers: {},
};

function privacy(over: { installed?: boolean; codex?: boolean; ollama?: boolean } = {}) {
  return {
    ok: true,
    installed: over.installed ?? true,
    providers: [
      { id: "claude", label: "Claude (Anthropic)", privateData: true, fixed: true, enabled: true },
      { id: "codex", label: "Codex (OpenAI)", privateData: over.codex ?? false, fixed: false, enabled: true },
      {
        id: "ollama",
        label: "Ollama (local model)",
        privateData: over.ollama ?? false,
        fixed: false,
        enabled: false,
      },
    ],
    updatedAt: "2026-12-04T19:00:00.000Z",
    history: [{ at: "2026-12-04T19:00:00.000Z", provider: "codex", allowed: false, requestId: "r" }],
  };
}

async function openPrivacy() {
  render(<PrivateAi base="" tailorView={<p>Tailor steps</p>} source={source} />);
  fireEvent.click(screen.getByRole("button", { name: /^My context/ }));
  await screen.findByRole("heading", { name: "AI privacy" });
}

const chatgpt = () => screen.getByRole("switch", { name: /ChatGPT \(OpenAI\)/ });
const local = () => screen.getByRole("switch", { name: /Local model \(Ollama\)/ });

beforeEach(() => {
  resetReachability();
  resetSession();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AI privacy section", () => {
  it("shows the switches off and disabled while loading", async () => {
    let release: (v: unknown) => void = () => {};
    const pending = new Promise((r) => (release = r));
    mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [] }),
    });
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
      String(input).endsWith("/ai-privacy") ? pending.then(() => real(input, init)) : real(input, init),
    );
    await openPrivacy();
    expect(await screen.findByText(/Checking the switches/)).toBeTruthy();
    expect(chatgpt()).not.toBeChecked();
    expect(chatgpt()).toBeDisabled();
    expect(local()).toBeDisabled();
    release(null);
  });

  it("shows off and disabled with a plain line when the API doesn't have it yet (404)", async () => {
    mockApi({ "GET status": () => status(), "GET facts": () => ({ facts: [] }) });
    await openPrivacy();
    expect(await screen.findByText(/This setting isn't available yet/)).toBeTruthy();
    expect(chatgpt()).not.toBeChecked();
    expect(chatgpt()).toBeDisabled();
    expect(local()).not.toBeChecked();
    expect(local()).toBeDisabled();
    expect(screen.getByText(/Claude only for now/)).toBeTruthy();
    expect(screen.getByText(/Claude \(Anthropic\) always does/)).toBeTruthy();
  });

  it("keeps the switches disabled and off when the runner hasn't installed the switch", async () => {
    mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [] }),
      "GET ai-privacy": () => ({ ...privacy({ installed: false, codex: true }) }),
    });
    await openPrivacy();
    expect(await screen.findByText(/Run the runner install/)).toBeTruthy();
    expect(chatgpt()).not.toBeChecked();
    expect(chatgpt()).toBeDisabled();
  });

  it("shows off switches, the last change and 'not in use'", async () => {
    mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [] }),
      "GET ai-privacy": () => privacy(),
    });
    await openPrivacy();
    await waitFor(() => expect(chatgpt()).toBeEnabled());
    expect(chatgpt()).not.toBeChecked();
    expect(local()).not.toBeChecked();
    expect(screen.getByText(/Turned off/)).toBeTruthy();
    expect(screen.getByText("Not in use on the server.")).toBeTruthy();
    expect(screen.getByText(/Claude \(Anthropic\) always does/)).toBeTruthy();
  });

  it("asks before turning ChatGPT on, and Keep it off sends nothing", async () => {
    const api = mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [] }),
      "GET ai-privacy": () => privacy(),
    });
    await openPrivacy();
    await waitFor(() => expect(chatgpt()).toBeEnabled());
    fireEvent.click(chatgpt());
    expect(chatgpt()).not.toBeChecked();
    expect(screen.getByText(/sent to OpenAI's servers/)).toBeTruthy();
    expect(screen.getByText(/Improve the model for everyone/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep it off" }));
    expect(screen.queryByText(/sent to OpenAI's servers/)).toBeNull();
    expect(api.of("PUT", "ai-privacy/codex")).toHaveLength(0);
  });

  it("turns ChatGPT on after the confirm, then off without one", async () => {
    let on = false;
    const api = mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [] }),
      "GET ai-privacy": () => privacy({ codex: on }),
      "PUT ai-privacy/codex": (body) => {
        on = (body as { allowed: boolean }).allowed;
        return { ...privacy({ codex: on }), changed: true };
      },
    });
    await openPrivacy();
    await waitFor(() => expect(chatgpt()).toBeEnabled());
    fireEvent.click(chatgpt());
    fireEvent.click(screen.getByRole("button", { name: "Yes, allow ChatGPT (OpenAI)" }));
    await waitFor(() => expect(chatgpt()).toBeChecked());
    const puts = api.of("PUT", "ai-privacy/codex");
    expect(puts[0]!.body).toEqual({ allowed: true });
    expect(puts[0]!.token).toBe("tok-1");

    fireEvent.click(chatgpt());
    await waitFor(() => expect(chatgpt()).not.toBeChecked());
    expect(api.of("PUT", "ai-privacy/codex")[1]!.body).toEqual({ allowed: false });
  });

  it("says the local model is on the server in its confirm", async () => {
    mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [] }),
      "GET ai-privacy": () => privacy(),
    });
    await openPrivacy();
    await waitFor(() => expect(local()).toBeEnabled());
    fireEvent.click(local());
    expect(screen.getByText(/local Ollama model on the server/)).toBeTruthy();
    expect(screen.queryByText(/Improve the model for everyone/)).toBeNull();
  });

  it("shows a plain error when the switch can't be saved", async () => {
    mockApi({
      "GET status": () => status(),
      "GET facts": () => ({ facts: [] }),
      "GET ai-privacy": () => privacy(),
      "PUT ai-privacy/codex": () => [500, { ok: false, error: "policy_write_failed" }],
    });
    await openPrivacy();
    await waitFor(() => expect(chatgpt()).toBeEnabled());
    fireEvent.click(chatgpt());
    fireEvent.click(screen.getByRole("button", { name: "Yes, allow ChatGPT (OpenAI)" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't be saved/);
    expect(chatgpt()).not.toBeChecked();
  });
});

describe("provider job errors", () => {
  it("has readable text for the three provider errors", () => {
    expect(errorText("provider_not_allowed")).toMatch(/switched off for private data/);
    expect(errorText("provider_off")).toMatch(/turned off on the server/);
    expect(errorText("provider_unavailable")).toMatch(/isn't available right now/);
  });
});
