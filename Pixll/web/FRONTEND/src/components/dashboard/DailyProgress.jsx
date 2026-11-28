import { CheckCircle2 } from "lucide-react";

function DailyProgress({ completed, total, missed = 0 }) {
  const percentage = total ? (completed / total) * 100 : 0;

  let message = "Keep going. You're doing well.";
  if (total === 0) message = "No medicines scheduled for today.";
  else if (completed === total) message = "All done for today. Well done!";
  else if (missed > 0) message = `${missed} missed today. You can still mark it if you took it.`;

  return (
    <section className="dashboard-card progress-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">TODAY</p>
          <h3>Today's progress</h3>
        </div>

        <div className="card-icon">
          <CheckCircle2 size={21} />
        </div>
      </div>

      <div className="progress-numbers">
        <strong>
          {completed} of {total}
        </strong>
        <span>doses taken</span>
      </div>

      <div
        className="progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completed}
        aria-label="Doses taken today"
      >
        <div className="progress-fill" style={{ width: `${percentage}%` }} />
      </div>

      <p className="muted-text">{message}</p>
    </section>
  );
}

export default DailyProgress;
