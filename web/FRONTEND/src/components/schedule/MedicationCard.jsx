import { Clock, AlertTriangle, Pill, Edit2, Trash2, CheckCircle2 } from 'lucide-react';
import { formatTime } from '../../utils/formatTime';

export default function MedicationCard({ medication, onEdit, onDelete, onRefill }) {
  const isLowStock =
    medication.quantityRemaining !== null &&
    medication.quantityRemaining !== undefined &&
    medication.quantityRemaining <= (medication.refillThreshold || 7);

  return (
    <div className={`medication-card ${isLowStock ? 'low-stock-border' : ''}`}>
      <div className="med-card-header">
        <div className="med-icon-badge">
          <Pill size={22} />
        </div>
        <div className="med-title-area">
          <div className="med-name-row">
            <h4>{medication.name}</h4>
            {medication.strength && (
              <span className="med-strength-tag">{medication.strength}</span>
            )}
          </div>
          <p className="med-instructions">{medication.instructions}</p>
        </div>
        <div className="med-actions">
          {onEdit && (
            <button
              className="icon-action-btn"
              onClick={() => onEdit(medication)}
              title="Edit medication"
              type="button"
            >
              <Edit2 size={16} />
            </button>
          )}
          {onDelete && (
            <button
              className="icon-action-btn danger"
              onClick={() => onDelete(medication.id)}
              title="Delete medication"
              type="button"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="med-card-details">
        <div className="med-timing-tags">
          {(medication.times || []).map((t, idx) => (
            <span key={idx} className="timing-chip">
              <Clock size={13} />
              {formatTime(t)}
            </span>
          ))}
        </div>

        <div className="med-stock-row">
          <div className="stock-info">
            <span className="stock-label">Stock:</span>
            <strong className={`stock-count ${isLowStock ? 'critical' : ''}`}>
              {medication.quantityRemaining ?? '—'} pills
            </strong>
          </div>

          {isLowStock ? (
            <div className="stock-alert-pill">
              <AlertTriangle size={14} />
              <span>Low supply</span>
              {onRefill && (
                <button
                  type="button"
                  className="quick-refill-btn"
                  onClick={() => onRefill(medication.id)}
                >
                  + Refill
                </button>
              )}
            </div>
          ) : (
            <div className="stock-ok-pill">
              <CheckCircle2 size={13} />
              <span>Adequate</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
