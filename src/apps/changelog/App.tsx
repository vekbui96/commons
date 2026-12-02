import { useState } from "react";
import { ENTRIES, formatDate, INTRO, PROJECT_ORDER, PROJECTS, type ProjectId } from "./parts";
import "./changelog.css";

type Filter = ProjectId | "all";

export default function ChangelogApp() {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = filter === "all" ? ENTRIES : ENTRIES.filter((entry) => entry.project === filter);
  const options: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    ...PROJECT_ORDER.map((id) => ({ value: id, label: PROJECTS[id] })),
  ];

  return (
    <div className="cl">
      <p className="cl-intro">{INTRO}</p>

      <div className="ui-segmented cl-filter" role="group" aria-label="Project">
        {options.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            className="ui-segmented__option"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="cl-count" aria-live="polite">
        <span className="num">{shown.length}</span> {shown.length === 1 ? "entry" : "entries"}
        {filter === "all" ? "" : ` for ${PROJECTS[filter]}`}
      </p>

      <ol className="cl-list" aria-label="Changelog">
        {shown.map((entry) => (
          <li key={entry.id} className="cl-entry">
            <div className="cl-entry__meta">
              <time className="num" dateTime={entry.date}>
                {formatDate(entry.date)}
              </time>
              <span className="cl-tag">{PROJECTS[entry.project]}</span>
            </div>
            <h2 className="cl-entry__title">{entry.title}</h2>
            <dl className="cl-entry__lines">
              <div>
                <dt>Problem</dt>
                <dd>{entry.problem}</dd>
              </div>
              <div>
                <dt>Shipped</dt>
                <dd>{entry.shipped}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ol>
    </div>
  );
}
