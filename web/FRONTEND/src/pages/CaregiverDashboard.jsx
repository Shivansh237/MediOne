import { useQuery } from "@tanstack/react-query";
import { Phone, AlertTriangle, PackageOpen, HeartHandshake } from "lucide-react";
import MedicationTimeline from "../components/dashboard/MedicationTimeline";
import { Loading, ErrorState, EmptyState } from "../components/ui/PageState";
import { medicationService as svc } from "../services/medicationService";
import { formatTime } from "../utils/formatTime";

function ElderCard({ elder }) {
  const { progress, nextDose, missed, doses } = elder.today;
  const pct = progress.total ? Math.round((progress.taken / progress.total) * 100) : 0;

  return (
    <article className="dashboard-card caregiver-card">
      <header className="caregiver-head">
        <div>
          <h2>{elder.displayName}</h2>
          <p className="muted-text">
            {progress.taken} of {progress.total} doses taken today
            {elder.adherence?.takenPercent != null && ` · ${elder.adherence.takenPercent}% this week`}
          </p>
        </div>
        {elder.phone && (
          <a className="secondary-button" href={`tel:${elder.phone.replace(/\s/g, "")}`}>
            <Phone size={17} /> Call
          </a>
        )}
      </header>

      <div className="progress-track" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>

      {missed.length > 0 && (
        <div className="caregiver-alert bad">
          <AlertTriangle size={18} />
          <span>
            Missed today: {missed.map((d) => `${d.name} (${formatTime(d.time)})`).join(", ")}
          </span>
        </div>
      )}
      {elder.refillAlerts.length > 0 && (
        <div className="caregiver-alert warn">
          <PackageOpen size={18} />
          <span>
            Running low: {elder.refillAlerts.map((r) => `${r.name}, about ${r.daysLeft} days left`).join("; ")}
          </span>
        </div>
      )}
      {nextDose && (
        <p className="muted-text">
          Next: {nextDose.name} at {formatTime(nextDose.time)}
        </p>
      )}

      <details>
        <summary>See today's timeline</summary>
        <MedicationTimeline doses={doses} readOnly />
      </details>
    </article>
  );
}

function CaregiverDashboard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["caregiver-elders"],
    queryFn: svc.caregiverElders,
    refetchInterval: 60_000,
  });

  return (
    <div className="caregiver-page">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">PEOPLE YOU CARE FOR</p>
          <h1>How everyone is doing today</h1>
          <p className="muted-text">You see what they've shared with you. They stay in charge of their medicines.</p>
        </div>
      </section>

      {isLoading && <Loading />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data?.length === 0 && (
        <EmptyState icon={HeartHandshake} title="No one has linked you yet">
          <p className="muted-text">When a family member links you as their caregiver, they'll appear here.</p>
        </EmptyState>
      )}
      <div className="caregiver-list">
        {data?.map((elder) => (
          <ElderCard key={elder.id} elder={elder} />
        ))}
      </div>
    </div>
  );
}

export default CaregiverDashboard;
