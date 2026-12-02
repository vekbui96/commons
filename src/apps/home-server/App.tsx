import {
  FOOTER,
  HOME_SERVER,
  ON_THE_SERVER,
  ON_THE_WEB,
  ZONE_ORDER,
  ZONES,
  type Part,
  type ZoneId,
} from "./parts";
import "./home-server.css";

function ZoneTag({ zone }: { zone: ZoneId }) {
  return (
    <span className="hs-tag" data-zone={zone}>
      {ZONES[zone].tag}
    </span>
  );
}

function PartItem({ part, zone, level }: { part: Part; zone: ZoneId; level: 3 | 4 }) {
  const Heading = level === 3 ? "h3" : "h4";
  return (
    <li className="hs-part" data-zone={zone}>
      <Heading className="hs-part__name">{part.name}</Heading>
      <p className="hs-part__note">{part.note}</p>
      {part.items && (
        <ul className="hs-items">
          {part.items.map((item) => (
            <li key={item.name}>
              <strong>{item.name}.</strong> {item.note}
            </li>
          ))}
        </ul>
      )}
      {part.reaches && (
        <p className="hs-part__reaches">
          <span aria-hidden="true">→ </span>
          <span className="visually-hidden">Talks to: </span>
          {part.reaches.join(", ")}
        </p>
      )}
    </li>
  );
}

export default function HomeServerApp() {
  return (
    <div className="hs">
      <dl className="hs-legend" aria-label="Zones">
        {ZONE_ORDER.map((zone) => (
          <div key={zone} className="hs-legend__item" data-zone={zone}>
            <dt>
              <span className="hs-legend__mark" aria-hidden="true" />
              {ZONES[zone].name}
            </dt>
            <dd>{ZONES[zone].reach}</dd>
          </div>
        ))}
      </dl>

      <section className="hs-frame" aria-labelledby="hs-web">
        <h2 id="hs-web" className="hs-frame__title">
          On the internet <ZoneTag zone="public" />
        </h2>
        <ul className="hs-parts hs-parts--web">
          {ON_THE_WEB.map((part) => (
            <PartItem key={part.id} part={part} zone="public" level={3} />
          ))}
        </ul>
      </section>

      <div className="hs-link" aria-hidden="true">
        <span className="hs-link__label">↓ Secure tunnel ↓</span>
      </div>

      <section className="hs-frame hs-frame--server" aria-labelledby="hs-server">
        <h2 id="hs-server" className="hs-frame__title">
          {HOME_SERVER.name}
        </h2>
        <p className="hs-frame__note">{HOME_SERVER.note}</p>
        <div className="hs-groups">
          {ZONE_ORDER.map((zone) => (
            <section key={zone} className="hs-group" aria-labelledby={`hs-group-${zone}`}>
              <h3 id={`hs-group-${zone}`} className="hs-group__title">
                {ON_THE_SERVER[zone].heading} <ZoneTag zone={zone} />
              </h3>
              <ul className="hs-parts">
                {ON_THE_SERVER[zone].parts.map((part) => (
                  <PartItem key={part.id} part={part} zone={zone} level={4} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>

      <p className="hs-footer">{FOOTER}</p>
    </div>
  );
}
