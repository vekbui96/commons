import { PROPOSAL_LIMITS, type Audience, type Proposal, type ProposalVisibility } from "../api";

/** What the proposal form holds while it is being edited (must-haves one per line, blanks allowed). */
export interface ProposalForm {
  name: string;
  summary: string;
  audience: Audience;
  mustHaves: string[];
}

export interface FormErrors {
  name?: string;
  summary?: string;
  /** By line index. */
  mustHaves?: Record<number, string>;
}

export const AUDIENCES: readonly { value: Audience; label: string }[] = [
  { value: "me", label: "Just me" },
  { value: "recruiters", label: "Recruiters" },
  { value: "anyone", label: "Anyone" },
];

export const emptyForm = (): ProposalForm => ({ name: "", summary: "", audience: "me", mustHaves: [""] });

export function formOf(proposal: Proposal): ProposalForm {
  return {
    name: proposal.name,
    summary: proposal.summary,
    audience: proposal.audience,
    mustHaves: proposal.mustHaves.length > 0 ? [...proposal.mustHaves] : [""],
  };
}

/** The form as the API's proposal: trimmed, blank must-have lines dropped. */
export function toProposal(form: ProposalForm, visibility: ProposalVisibility): Proposal {
  return {
    visibility,
    name: form.name.trim(),
    summary: form.summary.trim(),
    audience: form.audience,
    mustHaves: form.mustHaves.map((line) => line.trim()).filter(Boolean),
  };
}

/** Problems that stop a save or a submit; an empty object means it is fine. */
export function validate(form: ProposalForm): FormErrors {
  const errors: FormErrors = {};
  const name = form.name.trim();
  const summary = form.summary.trim();
  if (!name) errors.name = "Give it a name.";
  else if (name.length > PROPOSAL_LIMITS.name) errors.name = `At most ${PROPOSAL_LIMITS.name} characters.`;
  if (!summary) errors.summary = "Say what it does.";
  else if (summary.length > PROPOSAL_LIMITS.summary)
    errors.summary = `At most ${PROPOSAL_LIMITS.summary} characters.`;
  const lines: Record<number, string> = {};
  form.mustHaves.forEach((line, i) => {
    if (line.trim().length > PROPOSAL_LIMITS.mustHave)
      lines[i] = `At most ${PROPOSAL_LIMITS.mustHave} characters.`;
  });
  if (Object.keys(lines).length > 0) errors.mustHaves = lines;
  return errors;
}

export const isValid = (errors: FormErrors) => Object.keys(errors).length === 0;

export function sameProposal(a: Proposal | null | undefined, b: Proposal): boolean {
  return (
    !!a &&
    a.visibility === b.visibility &&
    a.name === b.name &&
    a.summary === b.summary &&
    a.audience === b.audience &&
    a.mustHaves.length === b.mustHaves.length &&
    a.mustHaves.every((line, i) => line === b.mustHaves[i])
  );
}

/** Remembers which proposal draft this browser was working on, per visibility. */
const draftKey = (visibility: ProposalVisibility) => `commons.proposal.draft.${visibility}`;

export function rememberedProposal(visibility: ProposalVisibility): string | null {
  try {
    return localStorage.getItem(draftKey(visibility));
  } catch {
    return null;
  }
}

export function rememberProposal(visibility: ProposalVisibility, id: string | null): void {
  try {
    if (id) localStorage.setItem(draftKey(visibility), id);
    else localStorage.removeItem(draftKey(visibility));
  } catch {
    // Blocked storage: the newest draft is picked instead.
  }
}
