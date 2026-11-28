import { useState } from "react";
import { Link } from "react-router-dom";
import { Clock3, Pencil, PackagePlus, Pause, Play, Archive, CircleCheck, Sparkles, Trash2 } from "lucide-react";
import { formatTime } from "../../utils/formatTime";
import { FOOD_TIMING, MED_STATUS } from "../../utils/constants";

function supplyText(med) {
  if (med.quantityRemaining === null || med.quantityRemaining === undefined) return "Stock not tracked";
  const unit = `${med.doseUnit}${med.quantityRemaining === 1 ? "" : "s"}`;
  const days = med.supply.daysLeft;
  return days === null
    ? `${med.quantityRemaining} ${unit} left`
    : `${med.quantityRemaining} ${unit} left · about ${days} ${days === 1 ? "day" : "days"}`;
}

function MedicationCard({ med, onStatus, onRefill, onDelete, readOnly = false }) {
  const [refilling, setRefilling] = useState(false);
  const [amount, setAmount] = useState(30);
  const days = med.schedule?.daysOfWeek?.includes("EVERY_DAY")
    ? "Every day"
    : med.schedule?.daysOfWeek?.map((d) => d[0] + d.slice(1).toLowerCase()).join(", ");

  return (
    <article className={`med-card status-${med.status.toLowerCase()}`}>
      <header className="med-card-header">
        <div>
          <h3>
            {med.name} {med.strength && <span className="strength">{med.strength}</span>}
          </h3>
          <p className="muted-text">
            {med.doseQuantity} {med.doseUnit}
            {med.doseQuantity === 1 ? "" : "s"} · {days}
            {med.foodTiming !== "any" && ` · ${FOOD_TIMING[med.foodTiming]}`}
          </p>
        </div>
        <div className="med-card-badges">
          {med.status !== "ACTIVE" && <span className="chip muted">{MED_STATUS[med.status]}</span>}
          {med.source === "ai_draft" && (
            <span className="chip" title="Added from an approved assistant suggestion">
              <Sparkles size={14} /> From assistant
            </span>
          )}
        </div>
      </header>

      <ul className="time-chips" aria-label="Times">
        {med.schedule?.times?.map((t) => (
          <li key={t} className="time-chip">
            <Clock3 size={15} /> {formatTime(t)}
          </li>
        ))}
      </ul>

      {med.instructions && <p className="dose-instructions">“{med.instructions}”</p>}

      <p className={`supply ${med.supply.refillAlert ? "low" : ""}`}>
        {med.supply.refillAlert && <strong>Running low · </strong>}
        {supplyText(med)}
      </p>

      {refilling && (
        <form
          className="refill-form"
          onSubmit={(e) => {
            e.preventDefault();
            onRefill(med, Number(amount));
            setRefilling(false);
          }}
        >
          <label>
            How many {med.doseUnit}s did you get?
            <input type="number" min="1" max="10000" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <button className="primary-button" type="submit">Add to stock</button>
          <button className="secondary-button" type="button" onClick={() => setRefilling(false)}>
            Cancel
          </button>
        </form>
      )}

      {!readOnly && !refilling && (
        <footer className="med-card-actions">
          <Link className="secondary-button" to={`/elder/medicines/${med.id}/edit`}>
            <Pencil size={17} /> Edit
          </Link>
          {med.status === "ACTIVE" && (
            <button className="secondary-button" onClick={() => setRefilling(true)}>
              <PackagePlus size={17} /> Refill
            </button>
          )}
          {med.status === "ACTIVE" ? (
            <button className="secondary-button" onClick={() => onStatus(med, "PAUSED")}>
              <Pause size={17} /> Pause
            </button>
          ) : (
            <button className="secondary-button" onClick={() => onStatus(med, "ACTIVE")}>
              <Play size={17} /> {med.status === "PAUSED" ? "Resume" : "Start again"}
            </button>
          )}
          {med.status === "ACTIVE" && (
            <button className="secondary-button" onClick={() => onStatus(med, "COMPLETED")}>
              <CircleCheck size={17} /> Finished course
            </button>
          )}
          {med.status !== "ARCHIVED" && (
            <button className="secondary-button quiet" onClick={() => onStatus(med, "ARCHIVED")}>
              <Archive size={17} /> Remove
            </button>
          )}
          {/* Only for mistakes: the server refuses once any dose is recorded. */}
          {med.canDelete && onDelete && (
            <button className="small-button delete-button" onClick={() => onDelete(med)}>
              <Trash2 size={16} /> Delete
            </button>
          )}
        </footer>
      )}
    </article>
  );
}

export default MedicationCard;
