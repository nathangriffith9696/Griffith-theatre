import type { Screen, TheatreState } from "../lib/theatre";
import { dashboard, forecast, headlines } from "../lib/news";
import styles from "./news.module.css";

const easternTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
});

const easternDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "long",
  day: "numeric",
});

function Headlines({ now }: { now: number }) {
  const start = Math.floor(now / 15000) % 2 * 3;
  return <ol className={styles.headlines}>
    {headlines.slice(start, start + 3).map((headline) => (
      <li key={headline.title}>
        <span>{headline.group}</span>
        <h3>{headline.title}</h3>
        <p data-focus-secondary>{headline.detail}</p>
      </li>
    ))}
  </ol>;
}

function Weather() {
  return (
    <>
      <div className={styles.conditions}><strong>32°</strong><span>Cloudy<br />Feels like 24°F</span></div>
      <div className={styles.forecast} aria-label="Three-day forecast">
        {forecast.map((day) => (
          <div key={day.day}>
            <span>{day.day}</span>
            <strong>{day.high}° <small>{day.low}°</small></strong>
            <span>{day.condition}</span>
          </div>
        ))}
      </div>
      <figure className={styles.radarFigure}>
        <div className={styles.radar} role="img" aria-label="Simulated weather radar showing a band of snow across northern Ohio near Norwalk">
          <div className={styles.lake}><span>Lake Erie</span></div>
          <div className={styles.snow} />
          <b className={styles.norwalk}>Norwalk</b>
        </div>
        <figcaption>Simulated radar · Snow showers</figcaption>
      </figure>
    </>
  );
}

function Dashboard({ now }: { now: number }) {
  return (
    <>
      <div className={styles.time}>
        <time dateTime={new Date(now).toISOString()}>{easternTime.format(now)}</time>
        <span>{easternDate.format(now)} · Eastern</span>
      </div>
      <dl className={styles.dashboard}>
        {dashboard.map(({ label, value, detail }) => (
          <div key={label}>
            <dt>{label}</dt><dd>{value}<small>{detail}</small></dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const titles = { left: "Headlines", right: "Norwalk, Ohio", table: "News dashboard" };

export function NewsDisplay({ screen, now }: { state: TheatreState; screen: Screen; now: number }) {
  return (
    <section className={styles.display} data-screen={screen}>
      <header>
        <div className={styles.topline}><span>News &amp; weather</span><span>Simulated data</span></div>
        <h2>{titles[screen]}</h2>
      </header>
      {screen === "left" && <Headlines now={now} />}
      {screen === "right" && <Weather />}
      {screen === "table" && <Dashboard now={now} />}
    </section>
  );
}
