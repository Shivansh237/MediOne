import { Loader2 } from "lucide-react";

export function Loading({ label = "Loading…" }) {
  return (
    <div className="page-state" role="status">
      <Loader2 className="spin" size={28} />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="page-state error" role="alert">
      <p>{error?.message || "Something went wrong."}</p>
      {onRetry && (
        <button className="secondary-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="empty-state">
      {Icon && <Icon size={34} aria-hidden="true" />}
      <h3>{title}</h3>
      {children}
    </div>
  );
}
