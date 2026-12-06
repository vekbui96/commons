/**
 * Storybook only (never imported by the app): the wrapper every consulting story
 * renders in (the app's root class, so its CSS applies) and MADE-UP sample data
 * from the in-memory fake. No real client is ever here.
 */
import { createElement } from "react";
import type { Decorator } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { createFakeConsulting, fakeFetch } from "./fakeConsulting";
import type { Deal, Engagement, Invoice, StageChange, TimeEntry } from "./types";
import "./consulting.css";

export const STORY_TODAY = "2026-12-05";

export const inConsulting: Decorator = (Story) =>
  createElement("div", { className: "cs", style: { maxWidth: "82rem" } }, createElement(Story));

/** A seeded fake (four fictional clients, deals in every stage). */
export function sample() {
  const fake = createFakeConsulting({ today: STORY_TODAY });
  fake.seed();
  const deals = [...fake.deals.values()];
  const deal = (title: string): Deal => deals.find((d) => d.title === title)!;
  const get = <T>(path: string) =>
    fake.handle("GET", `/api/apps/consulting/${path}`, new URLSearchParams(), undefined).json as T;
  const first = [...fake.engagements.values()][0]!;
  const full = get<{ engagement: Engagement; time: TimeEntry[]; invoices: Invoice[] }>(
    `engagements/${first.id}`,
  );
  return {
    fake,
    deals,
    deal,
    clients: [...fake.clients.values()].sort((a, b) => a.name.localeCompare(b.name)),
    summary: fake.summary(STORY_TODAY),
    today: fake.todayLists(STORY_TODAY),
    engagement: full.engagement,
    time: full.time,
    invoices: full.invoices,
    notes: [...fake.notes.values()].sort((a, b) => b.at.localeCompare(a.at)),
    history: get<{ history: StageChange[] }>(`deals/${deal("Website refresh").id}`).history,
  };
}

/** Points window.fetch at a fresh seeded fake for a page story; returns the undo. */
export function withFakeApi() {
  const real = window.fetch;
  const fake = createFakeConsulting({ today: STORY_TODAY });
  fake.seed();
  window.fetch = fakeFetch(fake);
  return () => {
    window.fetch = real;
  };
}

/** A save that resolves after a moment (forms show "Saving…"). */
export const saved = () => fn(() => new Promise<void>((r) => setTimeout(r, 300)));
