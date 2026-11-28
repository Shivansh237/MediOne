import { Check, Clock3, AlertTriangle, MinusCircle } from "lucide-react";
import StatusBadge from "../ui/StatusBadge";
import { formatTime } from "../../utils/formatTime";

const ICONS = { TAKEN: Check, PENDING: Clock3, MISSED: AlertTriangle, SKIPPED: MinusCircle };
const CLASS = { TAKEN: "done", PENDING: "upcoming", MISSED: "missed", SKIPPED: "skipped" };

function MedicationTimeline({ doses, onTaken, readOnly = false }) {
  return (
    <section className="dashboard-card timeline-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">YOUR MEDICINES</p>
          <h3>Today's timeline</h3>
        </div>
      </div>

      {doses.length === 0 && <p className="muted-text">Nothing scheduled today.</p>}

      <ol className="timeline">
        {doses.map((dose) => {
          const Icon = ICONS[dose.status] || Clock3;
          const canMark = !readOnly && (dose.status === "PENDING" || dose.status === "MISSED");
          const due = new Date(dose.scheduledForUtc) <= new Date(Date.now() + 60 * 60000);

          return (
            <li className="timeline-item" key={dose.id}>
              <span className={`timeline-status ${CLASS[dose.status]}`} aria-hidden="true">
                <Icon size={16} />
              </span>

              <div className="timeline-details">
                <strong>
                  {dose.name} {dose.strength && <span className="strength">{dose.strength}</span>}
                </strong>
                <p>{dose.dose}</p>
                <StatusBadge status={dose.status} />
              </div>

              <div className="timeline-side">
                <span className="timeline-time">{formatTime(dose.time)}</span>
                {canMark && due && (
                  <button className="small-button" onClick={() => onTaken(dose)}>
                    {dose.status === "MISSED" ? "I took it late" : "Mark taken"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default MedicationTimeline;
