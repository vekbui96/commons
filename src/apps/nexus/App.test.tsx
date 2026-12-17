import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { Nexus } from "./App";
import { createFakeNexus, type FakeOptions } from "./fakeNexus";

function setup(options: FakeOptions = {}, path = "/apps/nexus") {
  const fake = createFakeNexus(options);
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Nexus api={fake.api} now={fake.now} />
    </MemoryRouter>,
  );
  return { ...fake, user };
}

afterEach(() => vi.unstubAllGlobals());

describe("states", () => {
  it("says the API isn't deployed when the app answers 404", async () => {
    setup({ mode: "not_deployed" });
    expect(await screen.findByText("The Nexus API isn't deployed yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("says it can't be reached on a network failure", async () => {
    setup({ mode: "offline" });
    expect(await screen.findByText("Nexus can't be reached")).toBeInTheDocument();
  });

  it("shows the disabled banner and still lists devices; adding one explains why it can't", async () => {
    const { user } = setup({ mode: "disabled" });
    expect(await screen.findByText("Nexus is disabled")).toBeInTheDocument();
    expect(await screen.findByText(/No devices yet/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("New device name"), "Desk");
    await user.click(screen.getByRole("button", { name: "Add device" }));
    expect(await screen.findByText(/can.t make device secrets/)).toBeInTheDocument();
  });
});

describe("devices", () => {
  it("lists devices with last seen and revoked state", async () => {
    setup();
    const desk = await screen.findByRole("listitem", { name: "Desk unit" });
    expect(within(desk).getByText("Active")).toBeInTheDocument();
    expect(within(desk).getByText("3 min ago")).toBeInTheDocument();
    const old = screen.getByRole("listitem", { name: "Old prototype" });
    expect(within(old).getByText("Revoked")).toBeInTheDocument();
    expect(within(old).queryByRole("button", { name: "Revoke" })).toBeNull();
  });

  it("creates a device and shows the secret once, with copy and the provisioning hint", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const { user, calls } = setup();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await user.type(await screen.findByLabelText("New device name"), "Kitchen");
    await user.click(screen.getByRole("button", { name: "Add device" }));
    const panel = await screen.findByRole("alert", { name: /Save the secret for Kitchen/ });
    expect(within(panel).getByText(/won't be shown again/)).toBeInTheDocument();
    expect(within(panel).getByText(/open its serial console/)).toBeInTheDocument();
    expect(within(panel).queryByText(/Placeholder/)).toBeNull();
    const secret = within(panel).getByLabelText(/Device secret/) as HTMLInputElement;
    expect(secret.value).toMatch(/^fake-secret-1/);
    await user.click(within(panel).getByRole("button", { name: "Copy secret" }));
    expect(writeText).toHaveBeenCalledWith(secret.value);
    expect(calls).toEqual([{ method: "POST", path: "devices", body: { name: "Kitchen" } }]);
    expect(await screen.findByRole("listitem", { name: "Kitchen" })).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "I've saved it" }));
    expect(screen.queryByLabelText(/Device secret/)).toBeNull();
  });

  it("revokes only after the confirm", async () => {
    const { user, calls } = setup();
    const desk = await screen.findByRole("listitem", { name: "Desk unit" });
    await user.click(within(desk).getByRole("button", { name: "Revoke" }));
    expect(calls).toEqual([]);
    await user.click(within(desk).getByRole("button", { name: "Cancel" }));
    await user.click(within(desk).getByRole("button", { name: "Revoke" }));
    await user.click(within(desk).getByRole("button", { name: "Revoke device" }));
    expect(calls).toEqual([{ method: "POST", path: "devices/nx-abcdefgh23/revoke", body: {} }]);
    expect(
      await within(screen.getByRole("listitem", { name: "Desk unit" })).findByText("Revoked"),
    ).toBeInTheDocument();
  });

  it("shows a failed revoke on the row", async () => {
    const { user } = setup({ writeError: { status: 500, code: "internal_error" } });
    const desk = await screen.findByRole("listitem", { name: "Desk unit" });
    await user.click(within(desk).getByRole("button", { name: "Revoke" }));
    await user.click(within(desk).getByRole("button", { name: "Revoke device" }));
    expect(await within(desk).findByRole("alert")).toHaveTextContent(
      "The server answered 500 (internal_error).",
    );
  });
});

describe("test notification", () => {
  it("queues one and says for how many devices", async () => {
    const { user, calls } = setup();
    await user.click(await screen.findByRole("button", { name: "Send test notification" }));
    expect(await screen.findByText("Test notification queued for 1 device")).toBeInTheDocument();
    expect(calls).toEqual([{ method: "POST", path: "test-notification", body: {} }]);
  });

  it("says so when there are no devices", async () => {
    const { user } = setup({ mode: "empty" });
    await user.click(await screen.findByRole("button", { name: "Send test notification" }));
    expect(await screen.findByText(/no active device/)).toBeInTheDocument();
  });
});

describe("character and prefs", () => {
  it("saves the character and the prefs", async () => {
    const { user, calls } = setup({}, "/apps/nexus?view=character");
    const name = await screen.findByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Kip");
    await user.click(screen.getByRole("button", { name: "Save character" }));
    expect(await screen.findByText("Character saved")).toBeInTheDocument();
    expect(calls[0]).toEqual({
      method: "PUT",
      path: "character",
      body: { name: "Kip", persona: "A calm navigator: steady, warm and brief." },
    });
    await user.selectOptions(await screen.findByLabelText("Notify from priority"), "high");
    await user.click(screen.getByRole("switch", { name: /health alerts/ }));
    await user.click(screen.getByRole("button", { name: "Save preferences" }));
    expect(calls[1]).toEqual({
      method: "PUT",
      path: "prefs",
      body: { notifyMinPriority: "high", healthAlerts: false, maxSentences: 4 },
    });
  });
});

describe("lists", () => {
  it("cancels a queued task; running and finished ones have no cancel", async () => {
    const { user, calls } = setup({}, "/apps/nexus?view=tasks");
    const queued = await screen.findByRole("listitem", { name: /calendar tomorrow/ });
    expect(screen.getByRole("listitem", { name: /boil an egg/ })).not.toHaveTextContent("Cancel");
    expect(screen.getByText("About nine minutes for a firm yolk.")).toBeInTheDocument();
    await user.click(within(queued).getByRole("button", { name: /^Cancel/ }));
    expect(calls).toEqual([{ method: "POST", path: "tasks/01JTASKQUEUED0001/cancel", body: {} }]);
    expect(
      await within(screen.getByRole("listitem", { name: /calendar tomorrow/ })).findByText("Cancelled"),
    ).toBeInTheDocument();
  });

  it("deletes a note and forgets a fact", async () => {
    const { user, calls } = setup({}, "/apps/nexus?view=notes");
    await user.click(await screen.findByRole("button", { name: "Delete: Buy more filament" }));
    expect(await screen.findByText(/Idea: a focus timer/)).toBeInTheDocument();
    expect(screen.queryByText("Buy more filament")).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Memory" }));
    await user.click(await screen.findByRole("button", { name: "Forget: Has a cat called Pixel" }));
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "DELETE notes/01JNOTE000000001",
      "DELETE facts/1",
    ]);
  });

  it("shows history and logs", async () => {
    const { user } = setup({}, "/apps/nexus?view=history");
    expect(await screen.findByText("Morning! Two tasks are waiting.")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Logs" }));
    expect(await screen.findByText("audio: codec init failed")).toBeInTheDocument();
    expect(screen.getByText("Error")).toBeInTheDocument();
    expect(screen.getByText('{"rssi":-71}')).toBeInTheDocument();
  });
});
