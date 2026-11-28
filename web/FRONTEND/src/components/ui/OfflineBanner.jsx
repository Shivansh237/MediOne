import { WifiOff, RefreshCw } from "lucide-react";
import { formatClock } from "../../utils/formatTime";

function OfflineBanner({ online, pending, savedAt }) {
  if (online && !pending) return null;

  return (
    <div className="offline-banner" role="status">
      {online ? <RefreshCw size={18} /> : <WifiOff size={18} />}
      <span>
        {!online && "You're offline. "}
        {!online && savedAt && `Showing what was saved at ${formatClock(savedAt)}. `}
        {pending > 0
          ? `${pending} ${pending === 1 ? "change is" : "changes are"} saved on this phone and will sync when you're back online.`
          : !online && "You can still mark doses."}
      </span>
    </div>
  );
}

export default OfflineBanner;
