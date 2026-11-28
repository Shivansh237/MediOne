import { Check, Clock3, Circle, SkipForward } from 'lucide-react';
import { formatTime } from '../../utils/formatTime';

export default function MedicationTimeline({ doses = [], onTakeDose }) {
  const getStatusBadge = (status) => {
    switch (status) {
      case 'TAKEN':
        return { icon: Check, label: 'Taken', className: 'done' };
      case 'SKIPPED':
        return { icon: SkipForward, label: 'Skipped', className: 'skipped' };
      default:
        return { icon: Clock3, label: 'Upcoming', className: 'upcoming' };
    }
  };

  return (
    <section className="dashboard-card timeline-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">MEDICATION SCHEDULE</p>
          <h3>Today's Timeline</h3>
        </div>
      </div>

      <div className="timeline">
        {doses.length === 0 ? (
          <div className="empty-timeline-state">
            <p className="muted-text">No medications scheduled for today.</p>
          </div>
        ) : (
          doses.map((item) => {
            const { icon: Icon, label, className } = getStatusBadge(item.status);

            return (
              <div className={`timeline-item ${className}`} key={item.id}>
                <span className={`timeline-status ${className}`} title={label}>
                  <Icon size={16} />
                </span>

                <div className="timeline-details">
                  <div className="timeline-name-row">
                    <strong>{item.name}</strong>
                    {item.strength && <span className="timeline-strength">{item.strength}</span>}
                  </div>
                  <p>{item.instructions}</p>
                </div>

                <div className="timeline-right-col">
                  <span className="timeline-time">{formatTime(item.time)}</span>
                  {item.status === 'PENDING' && onTakeDose && (
                    <button
                      type="button"
                      className="timeline-take-quick-btn"
                      onClick={() => onTakeDose(item.id)}
                      title="Quick mark as taken"
                    >
                      <Check size={14} /> Take
                    </button>
                  )}
                  {item.status === 'TAKEN' && (
                    <span className="timeline-done-pill">Done</span>
                  )}
                  {item.status === 'SKIPPED' && (
                    <span className="timeline-skipped-pill">Skipped</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
