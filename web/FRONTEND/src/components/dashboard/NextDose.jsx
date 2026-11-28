import { Clock3, Check, BellRing, PartyPopper } from "lucide-react";
import { formatTime } from "../../utils/formatTime";
import { FOOD_TIMING } from "../../utils/constants";

function NextDose({ dose, onTaken, onSnooze, onSkip, busy }) {
  if (!dose) {
    return (
      <section className="dashboard-card next-dose-card">
        <p className="eyebrow">NEXT MEDICINE</p>
        <div className="next-dose-empty">
          <PartyPopper size={28} />
          <h3>Nothing else due today</h3>
          <p className="muted-text">Your next reminder will come on time.</p>
        </div>
      </section>
    );
  }

  const late = new Date(dose.scheduledForUtc) < new Date();

  return (
    <section className="dashboard-card next-dose-card">
      <p className="eyebrow">{late ? "DUE NOW" : "NEXT MEDICINE"}</p>

      <div className="next-dose-time">
        <Clock3 size={18} />
        <span>{formatTime(dose.time)}</span>
      </div>

      <h3>
        {dose.name} {dose.strength && <span className="strength">{dose.strength}</span>}
      </h3>
      <p className="muted-text">
        {dose.dose}
        {dose.foodTiming !== "any" && ` · ${FOOD_TIMING[dose.foodTiming]}`}
      </p>
      {dose.instructions && <p className="dose-instructions">“{dose.instructions}”</p>}

      <div className="dose-actions">
        <button className="primary-button big" onClick={() => onTaken(dose)} disabled={busy}>
          <Check size={20} />
          I took it
        </button>

        <button className="secondary-button" onClick={() => onSnooze(dose)} disabled={busy}>
          <BellRing size={18} />
          Remind me in 10 min
        </button>
      </div>
      <button className="link-button" onClick={() => onSkip(dose)} disabled={busy}>
        Skip this dose
      </button>
    </section>
  );
}

export default NextDose;
