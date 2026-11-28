import { useState } from 'react';
import { Clock3, Check, SkipForward, AlertCircle, Sparkles } from 'lucide-react';
import { formatTime } from '../../utils/formatTime';

export default function NextDose({ dose, onTake, onSkip }) {
  const [submitting, setSubmitting] = useState(false);

  if (!dose) {
    return (
      <section className="dashboard-card next-dose-card empty-next-dose">
        <div className="all-done-badge">
          <Sparkles size={28} />
        </div>
        <h3>All caught up for today!</h3>
        <p className="muted-text">
          You have taken or handled all your scheduled doses for today. Rest well!
        </p>
      </section>
    );
  }

  const handleTake = async () => {
    try {
      setSubmitting(true);
      await onTake(dose.id);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    try {
      setSubmitting(true);
      await onSkip(dose.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="dashboard-card next-dose-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">UPCOMING MEDICATION</p>
          <div className="next-dose-time">
            <Clock3 size={18} />
            <span>{formatTime(dose.time)}</span>
          </div>
        </div>
      </div>

      <div className="next-dose-content">
        <h3>{dose.name}</h3>
        {dose.strength && (
          <span className="dose-strength-badge">{dose.strength}</span>
        )}
        <p className="dose-instruction-text">{dose.instructions}</p>
      </div>

      <div className="dose-actions">
        <button
          className="primary-button take-dose-btn"
          onClick={handleTake}
          disabled={submitting}
        >
          <Check size={18} />
          <span>Mark as Taken</span>
        </button>

        <button
          className="secondary-button skip-dose-btn"
          onClick={handleSkip}
          disabled={submitting}
        >
          <SkipForward size={17} />
          <span>Skip Dose</span>
        </button>
      </div>

      <div className="safety-disclaimer-micro">
        <AlertCircle size={13} />
        <span>Take only with water as instructed. Missed doses should never be doubled.</span>
      </div>
    </section>
  );
}
