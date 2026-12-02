import {
  FLOW,
  FLOW_INTRO,
  FOOTER,
  INTRO,
  RAILS,
  RAILS_INTRO,
  REASONS,
  STORIES,
  STORIES_INTRO,
} from "./parts";
import "./agent-loops.css";

export default function AgentLoopsApp() {
  return (
    <article className="al">
      <header className="al-intro">
        {INTRO.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </header>

      <section className="al-section" aria-labelledby="al-flow">
        <h2 id="al-flow">The flow</h2>
        <p className="al-lede">{FLOW_INTRO}</p>
        <ol className="al-flow">
          {FLOW.map((step, index) => (
            <li key={step.id} className="al-step">
              <span className="al-step__num num" aria-hidden="true">
                {index + 1}
              </span>
              <div className="al-step__body">
                <h3>{step.name}</h3>
                <p>{step.note}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="al-section" aria-labelledby="al-rails">
        <h2 id="al-rails">Safety rails</h2>
        <p className="al-lede">{RAILS_INTRO}</p>
        <ul className="al-list">
          {RAILS.map((rail) => (
            <li key={rail.id}>
              <h3>{rail.name}</h3>
              <p>{rail.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="al-section" aria-labelledby="al-why">
        <h2 id="al-why">Why it is shaped this way</h2>
        <ul className="al-list">
          {REASONS.map((reason) => (
            <li key={reason.id}>
              <h3>{reason.name}</h3>
              <p>{reason.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="al-section" aria-labelledby="al-stories">
        <h2 id="al-stories">When the rails held</h2>
        <p className="al-lede">{STORIES_INTRO}</p>
        <div className="al-stories">
          {STORIES.map((story) => (
            <section key={story.id} className="al-story" aria-labelledby={`al-story-${story.id}`}>
              <h3 id={`al-story-${story.id}`}>
                {story.title} <span className="al-tag">{story.outcome}</span>
              </h3>
              {story.paragraphs.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </section>
          ))}
        </div>
      </section>

      <p className="al-footer">{FOOTER}</p>
    </article>
  );
}
