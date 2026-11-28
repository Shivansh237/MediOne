import { PackageOpen, AlertTriangle, PlusCircle } from 'lucide-react';

export default function RefillAlerts({ items = [], onRefill }) {
  return (
    <section className="dashboard-card refill-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">SUPPLY MONITOR</p>
          <h3>Refill Alerts</h3>
        </div>

        <PackageOpen size={21} className="muted-icon" />
      </div>

      {items.length === 0 ? (
        <div className="all-stocked-state">
          <p className="stock-ok-text">All medications are adequately stocked.</p>
          <span className="muted-text">No refills needed right now.</span>
        </div>
      ) : (
        <div className="refill-list">
          {items.map((item) => (
            <div className="refill-item urgent" key={item.id}>
              <div className="refill-info">
                <div className="refill-name-row">
                  <AlertTriangle size={15} className="refill-warning-icon" />
                  <strong>{item.name}</strong>
                </div>
                <p>
                  Only <span className="highlight-count">{item.quantityRemaining} pills</span> remaining (threshold: {item.refillThreshold || 7})
                </p>
              </div>

              {onRefill && (
                <button
                  type="button"
                  className="secondary-button refill-action-btn"
                  onClick={() => onRefill(item.id)}
                  title="Record +30 pills received"
                >
                  <PlusCircle size={15} /> Refill +30
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
