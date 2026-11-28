import { CheckCircle2, Award } from 'lucide-react';

export default function DailyProgress({ completed, total }) {
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 100;
  const isComplete = total > 0 && completed === total;

  return (
    <section className="dashboard-card progress-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">DAILY ADHERENCE</p>
          <h3>Today's Progress</h3>
        </div>

        <div className={`card-icon ${isComplete ? 'all-complete-icon' : ''}`}>
          {isComplete ? <Award size={22} /> : <CheckCircle2 size={21} />}
        </div>
      </div>

      <div className="progress-numbers">
        <strong>{completed}/{total}</strong>
        <span>doses taken</span>
      </div>

      <div className="progress-track" role="progressbar" aria-valuenow={percentage} aria-valuemin="0" aria-valuemax="100">
        <div
          className="progress-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="progress-footer">
        <span className="percent-label">{percentage}% Achieved</span>
        <p className="muted-text">
          {total === 0
            ? "No doses scheduled for today."
            : isComplete
            ? "Splendid! All scheduled medications have been taken."
            : "Keep up the routine! Consistency protects your health."}
        </p>
      </div>
    </section>
  );
}
