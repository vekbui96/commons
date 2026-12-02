import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import AgentLoopsApp from "./App";

describe("Agentic Workflow: How My Agents Ship (agent-loops)", () => {
  it("shows the flow, the rails, the reasons and the stories", () => {
    render(<AgentLoopsApp />);
    for (const heading of ["The flow", "Safety rails", "Why it is shaped this way", "When the rails held"])
      expect(screen.getByRole("heading", { level: 2, name: heading })).toBeInTheDocument();
  });

  it("numbers the seven steps in order", () => {
    render(<AgentLoopsApp />);
    const flow = screen.getByRole("region", { name: "The flow" });
    const steps = within(flow)
      .getAllByRole("listitem")
      .map((item) => within(item).getByRole("heading", { level: 3 }).textContent);
    expect(steps).toEqual([
      "Propose",
      "Owner approval",
      "Build",
      "CI-gated merge",
      "Deploy",
      "Verify",
      "Roll back",
    ]);
  });

  it("tells a rollback story with its outcome in words, and has no links", () => {
    const { container } = render(<AgentLoopsApp />);
    expect(screen.getByRole("region", { name: /A 404 page.*Rolled back/ })).toBeInTheDocument();
    expect(container.querySelectorAll("a")).toHaveLength(0);
    expect(screen.getByText("Simplified on purpose; details are left out for security.")).toBeInTheDocument();
  });
});
