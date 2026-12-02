import { defineApp } from "@/registry/types";

export default defineApp({
  id: "resume-tailor",
  name: "Resume tailor",
  description:
    "Match a resume to a job posting, fill the gaps honestly, and get a tailored draft. Runs in your browser.",
  icon: "✎",
  tint: "indigo",
  kind: "internal",
  visibility: "public",
  wide: true,
});
