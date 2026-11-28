import { PackageOpen, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

function RefillAlerts({ items, linkTo = "/elder/medicines" }) {
  return (
    <section className="dashboard-card refill-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">RUNNING LOW</p>
          <h3>Refill reminders</h3>
        </div>

        <PackageOpen size={21} className="muted-icon" />
      </div>

      {items.length === 0 && <p className="muted-text">You have enough of every medicine.</p>}

      {items.map((item) => (
        <Link className="refill-item" key={item.medicationId} to={linkTo}>
          <div>
            <strong>{item.name}</strong>
            <p>
              {item.daysLeft === 0
                ? "Runs out today. Please refill soon."
                : `About ${item.daysLeft} ${item.daysLeft === 1 ? "day" : "days"} left (${item.quantityRemaining} ${item.doseUnit}${item.quantityRemaining === 1 ? "" : "s"})`}
            </p>
          </div>

          <ChevronRight size={19} />
        </Link>
      ))}
    </section>
  );
}

export default RefillAlerts;
