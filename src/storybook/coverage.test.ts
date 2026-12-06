import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The component library (the Commons Storybook) must show every shared
 * component: each src/ui/<Name>.tsx needs a src/ui/<Name>.stories.tsx, and so
 * does each reusable shell part listed below.
 */
const ROOT = process.cwd();
const UI = join(ROOT, "src", "ui");

/** Shell parts reused across the site (rows, tiles, dialogs, the feedback tools), and apps' reusable parts. */
const SHELL_PARTS = [
  "src/shell/Home.tsx",
  "src/shell/TabCarousel.tsx",
  "src/shell/SiteAvatar.tsx",
  "src/shell/NotFound.tsx",
  "src/shell/PanelErrorBoundary.tsx",
  "src/shell/ProfileDialog.tsx",
  "src/shell/feedback/FeedbackButton.tsx",
  "src/shell/feedback/Toolbar.tsx",
  "src/shell/feedback/ReviewDialog.tsx",
  "src/shell/feedback/proposal/ProposeRow.tsx",
  "src/shell/feedback/proposal/ProposalDialog.tsx",
  // 3D studio's reusable parts (private app).
  "src/apps/3d-studio/PictureInput.tsx",
  "src/apps/3d-studio/SpecChecklist.tsx",
  "src/apps/3d-studio/ParamSliders.tsx",
  "src/apps/3d-studio/JobStatus.tsx",
  "src/apps/3d-studio/ReviewTimeline.tsx",
  "src/apps/3d-studio/VersionHistory.tsx",
  "src/apps/3d-studio/Presets.tsx",
  "src/apps/3d-studio/StlViewer.tsx",
  // Consulting's parts and pages (private app; made-up clients only).
  "src/apps/consulting/SummaryStrip.tsx",
  "src/apps/consulting/TodayList.tsx",
  "src/apps/consulting/DealCard.tsx",
  "src/apps/consulting/Pipeline.tsx",
  "src/apps/consulting/LostReasonDialog.tsx",
  "src/apps/consulting/NotesTimeline.tsx",
  "src/apps/consulting/StageHistory.tsx",
  "src/apps/consulting/NextStepForm.tsx",
  "src/apps/consulting/TimeEntryForm.tsx",
  "src/apps/consulting/InvoiceList.tsx",
  "src/apps/consulting/EngagementView.tsx",
  "src/apps/consulting/EngagementForm.tsx",
  "src/apps/consulting/ClientForm.tsx",
  "src/apps/consulting/DealForm.tsx",
  "src/apps/consulting/ClientList.tsx",
  "src/apps/consulting/App.tsx",
  // Plans' parts and pages (private app; made-up plans and map only).
  "src/apps/plans/PlansBoard.tsx",
  "src/apps/plans/PlanPage.tsx",
  "src/apps/plans/Markdown.tsx",
  "src/apps/plans/Mermaid.tsx",
  "src/apps/plans/HowItWorks.tsx",
  "src/apps/plans/App.tsx",
];

const storyOf = (file: string) => file.replace(/\.tsx$/, ".stories.tsx");

const uiComponents = readdirSync(UI)
  .filter((f) => f.endsWith(".tsx") && !/\.(test|stories)\.tsx$/.test(f))
  .map((f) => `src/ui/${f}`);

describe("component library coverage", () => {
  it("finds the src/ui components", () => {
    expect(uiComponents.length).toBeGreaterThan(10);
  });

  it.each([...uiComponents, ...SHELL_PARTS])("%s has a story", (file) => {
    expect(existsSync(join(ROOT, file)), `${file} is listed but missing`).toBe(true);
    const story = storyOf(file);
    expect(existsSync(join(ROOT, story)), `add ${story}`).toBe(true);
    const source = readFileSync(join(ROOT, story), "utf8");
    expect(source).toMatch(/export default meta/);
    expect(source).toMatch(/export const \w+: Story/);
  });
});
