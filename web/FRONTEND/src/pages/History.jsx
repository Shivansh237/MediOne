import { useMemo, useState } from "react";
import { CalendarCheck } from "lucide-react";
import StatusBadge from "../components/ui/StatusBadge";
import { Loading, ErrorState, EmptyState } from "../components/ui/PageState";
import { useAdherence, useHistory } from "../hooks/useMedications";
import { formatDay, shortDay } from "../utils/formatDate";
import { formatClock, formatTime } from "../utils/formatTime";

const STATUS_FILTERS = [
  ["", "Everything"],
  ["TAKEN", "Taken"],
  ["MISSED", "Missed"],
  ["SKIPPED", "Skipped"],
];

function AdherenceChart({ days }) {
  const { data, isLoading } = useAdherence(days);
  if (isLoading || !data) return <div className="dashboard-card chart-card"><Loading label="Working out your week…" /></div>;

  const max = Math.max(1, ...data.series.map((d) => d.due));
  const pct = data.summary.takenPercent;

  return (
    <section className="dashboard-card chart-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">LAST {days} DAYS</p>
          <h3>{pct === null ? "No doses yet" : `You took ${pct}% of your doses`}</h3>
          <p className="muted-text">
            {data.summary.taken} taken out of {data.summary.due} due. This shows what was recorded, not how
            well a medicine is working.
          </p>
        </div>
      </div>

      <div className="bar-chart" role="img" aria-label={`Doses taken per day for the last ${days} days`}>
        {data.series.map((d) => {
          const others = d.due - d.taken;
          return (
            <div className="bar-col" key={d.date} title={`${formatDay(d.date)}: ${d.taken} of ${d.due} taken`}>
              <div className="bar-stack" style={{ height: `${(d.due / max) * 100}%` }}>
                {others > 0 && <div className="bar-missed" style={{ flex: others }} />}
                {d.taken > 0 && <div className="bar-taken" style={{ flex: d.taken }} />}
              </div>
              <span className="bar-label">{days <= 7 ? shortDay(d.date) : Number(d.date.slice(8))}</span>
            </div>
          );
        })}
      </div>
      <div className="chart-legend">
        <span><i className="dot taken" /> Taken</span>
        <span><i className="dot missed" /> Missed or skipped</span>
      </div>
    </section>
  );
}

function History() {
  const [days, setDays] = useState(7);
  const [status, setStatus] = useState("");
  const { data, isLoading, error, refetch } = useHistory({ status: status || undefined });

  const byDay = useMemo(() => {
    const groups = new Map();
    for (const dose of data?.doses ?? []) {
      if (!groups.has(dose.date)) groups.set(dose.date, []);
      groups.get(dose.date).push(dose);
    }
    return [...groups.entries()];
  }, [data]);

  return (
    <div className="history-page">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">YOUR RECORD</p>
          <h1>History</h1>
          <p className="muted-text">Every dose you marked, missed or skipped. Handy for your next doctor visit.</p>
        </div>
        <div className="filter-chips" role="group" aria-label="Period">
          {[7, 30].map((n) => (
            <button key={n} className={`filter-chip ${days === n ? "active" : ""}`} aria-pressed={days === n} onClick={() => setDays(n)}>
              {n} days
            </button>
          ))}
        </div>
      </section>

      <AdherenceChart days={days} />

      <div className="filter-chips" role="group" aria-label="Show">
        {STATUS_FILTERS.map(([value, label]) => (
          <button key={label} className={`filter-chip ${status === value ? "active" : ""}`} aria-pressed={status === value} onClick={() => setStatus(value)}>
            {label}
          </button>
        ))}
      </div>

      {isLoading && <Loading />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data && byDay.length === 0 && <EmptyState icon={CalendarCheck} title="Nothing to show for these two weeks" />}

      {byDay.map(([date, doses]) => (
        <section className="dashboard-card history-day" key={date}>
          <h3>{formatDay(date)}</h3>
          <ul>
            {doses.map((d) => (
              <li key={d.id} className="history-row">
                <span className="history-time">{formatTime(d.time)}</span>
                <span className="history-name">
                  {d.name} <span className="strength">{d.strength}</span>
                </span>
                <StatusBadge status={d.status} />
                <span className="history-logged muted-text">
                  {d.loggedAt && d.status !== "MISSED" ? `at ${formatClock(d.loggedAt)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default History;
