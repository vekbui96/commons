import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import HomeServerApp from "./App";

describe("Server map (home-server)", () => {
  it("shows the internet, the home server and its three zones", () => {
    render(<HomeServerApp />);
    expect(screen.getByRole("heading", { level: 2, name: /On the internet/ })).toBeInTheDocument();
    const server = screen.getByRole("region", { name: "Home server" });
    for (const group of [/Public front doors/, /My devices only/, /The server itself/])
      expect(within(server).getByRole("heading", { level: 3, name: group })).toBeInTheDocument();
    expect(within(server).getByRole("heading", { level: 4, name: "Local data storage" })).toBeInTheDocument();
  });

  it("names each zone in words, not only by line style", () => {
    render(<HomeServerApp />);
    const terms = screen.getAllByRole("term").map((term) => term.textContent);
    expect(terms).toEqual(["Public front doors", "My devices only", "The server itself"]);
    for (const tag of ["Public", "VPN only", "Inside only"])
      expect(screen.getAllByText(tag).length).toBeGreaterThan(0);
  });

  it("lists kinds of things, not named projects", () => {
    render(<HomeServerApp />);
    for (const name of [
      "Public websites",
      "Apps for friends and customers",
      "Small public APIs",
      "Private tools",
    ])
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/cardlens|portfolio|commons|nfc|github/i);
  });

  it("ends with the security footer", () => {
    render(<HomeServerApp />);
    expect(screen.getByText("Simplified on purpose; details are left out for security.")).toBeInTheDocument();
  });
});
