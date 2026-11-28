import { Check, Clock3, AlertTriangle, MinusCircle } from "lucide-react";
import { DOSE_STATUS } from "../../utils/constants";

const ICONS = { TAKEN: Check, PENDING: Clock3, MISSED: AlertTriangle, SKIPPED: MinusCircle };

// Icon + word + colour, so the status never depends on colour alone.
function StatusBadge({ status }) {
  const Icon = ICONS[status] ?? Clock3;
  const { label, tone } = DOSE_STATUS[status] ?? DOSE_STATUS.PENDING;
  return (
    <span className={`status-badge ${tone}`}>
      <Icon size={16} aria-hidden="true" />
      {label}
    </span>
  );
}

export default StatusBadge;
