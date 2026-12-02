import { useId, useState } from "react";
import { Button } from "@/ui";
import type { AnswerInput, Question } from "./types";

function AnswerForm({
  question,
  busy,
  onSubmit,
  onCancel,
}: {
  question: Question;
  busy: boolean;
  onSubmit: (answer: AnswerInput) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [has, setHas] = useState<boolean | null>(question.answer?.has ?? null);
  const [text, setText] = useState(question.answer?.text ?? "");
  const [jobOnly, setJobOnly] = useState(false);
  return (
    <form
      className="rta-answer"
      onSubmit={(e) => {
        e.preventDefault();
        if (has === null) return;
        onSubmit({
          id: question.id,
          has,
          ...(text.trim() ? { text: text.trim() } : {}),
          ...(jobOnly ? { save: false } : {}),
        });
      }}
    >
      <fieldset className="rta-answer__set">
        <legend className="visually-hidden">{question.prompt}</legend>
        <div className="rta-choices">
          {[
            { value: true, label: "Yes" },
            { value: false, label: "No" },
          ].map((c) => (
            <label key={c.label} className="rta-choice">
              <input
                type="radio"
                name={`${id}-has`}
                checked={has === c.value}
                onChange={() => setHas(c.value)}
              />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="ui-field__label" htmlFor={`${id}-text`}>
        {has === false ? "Anything to add? (optional)" : "Details: where, how long, what you did"}
      </label>
      <textarea
        id={`${id}-text`}
        className="ui-input rta-textarea"
        rows={2}
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <label className="rta-check">
        <input type="checkbox" checked={jobOnly} onChange={(e) => setJobOnly(e.target.checked)} />
        <span>Use for this job only (don't save to My context)</span>
      </label>
      <div className="rta-actions">
        <Button type="submit" disabled={busy || has === null}>
          Save answer
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function answerLine(answer: Question["answer"]): string {
  if (!answer) return "";
  return `${answer.has ? "Yes" : "No"}${answer.text ? `: ${answer.text}` : ""}`;
}

/** One question: answer it, confirm a proposed answer, or override a saved one. */
export function QuestionCard({
  question,
  canAnswer,
  busy,
  onSubmit,
}: {
  question: Question;
  canAnswer: boolean;
  busy: boolean;
  onSubmit: (answer: AnswerInput) => void;
}) {
  const [editing, setEditing] = useState(false);
  const proposal = question.status === "open" && question.origin === "feedback" && question.proposedAnswer;
  const showForm = canAnswer && (editing || (question.status === "open" && !proposal));

  return (
    <li className="rta-question" data-status={question.status}>
      <p className="rta-question__prompt">{question.prompt}</p>
      {question.why && <p className="rta-muted">{question.why}</p>}

      {question.status === "context" && !editing && (
        <p className="rta-saved">
          <span className="rta-saved__label">Answered from your saved context</span>{" "}
          {answerLine(question.answer)}
        </p>
      )}
      {question.status === "answered" && !editing && (
        <p className="rta-saved">
          <span className="rta-saved__label">
            Your answer{question.saved ? " (saved to My context)" : ""}
          </span>{" "}
          {answerLine(question.answer)}
        </p>
      )}
      {question.status === "skipped" && !editing && (
        <p className="rta-muted">Skipped. The rewrite left this out.</p>
      )}

      {proposal && !editing && (
        <div className="rta-proposal">
          <p className="rta-saved">
            <span className="rta-saved__label">From your feedback</span> {question.proposedAnswer}
          </p>
          {canAnswer && (
            <div className="rta-actions">
              <Button
                disabled={busy}
                onClick={() => onSubmit({ id: question.id, has: true, text: question.proposedAnswer ?? "" })}
              >
                Confirm
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
                Answer differently
              </Button>
            </div>
          )}
        </div>
      )}

      {showForm ? (
        <AnswerForm
          question={question}
          busy={busy}
          onSubmit={(a) => {
            onSubmit(a);
            setEditing(false);
          }}
          onCancel={editing ? () => setEditing(false) : undefined}
        />
      ) : (
        canAnswer &&
        !proposal &&
        question.status !== "open" && (
          <div className="rta-actions">
            <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
              {question.status === "context"
                ? "Override"
                : question.status === "skipped"
                  ? "Answer"
                  : "Change"}
            </Button>
          </div>
        )
      )}
    </li>
  );
}
