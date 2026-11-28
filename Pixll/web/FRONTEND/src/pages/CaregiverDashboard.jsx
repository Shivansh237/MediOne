import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone, AlertTriangle, PackageOpen, HeartHandshake, UserPlus } from "lucide-react";
import Modal from "../components/ui/Modal";
import { useToast } from "../components/ui/Toast";
import MedicationTimeline from "../components/dashboard/MedicationTimeline";
import { Loading, ErrorState, EmptyState } from "../components/ui/PageState";
import { medicationService as svc } from "../services/medicationService";
import { formatTime } from "../utils/formatTime";

// The elder makes a code in Profile → Family; the caregiver types it here.
function AddFamilyMember({ startOpen }) {
  const toast = useToast();
  const client = useQueryClient();
  const [open, setOpen] = useState(startOpen);
  const [code, setCode] = useState("");

  const link = useMutation({
    mutationFn: () => svc.linkElder(code),
    onSuccess: ({ displayName }) => {
      toast({ message: `You're now linked with ${displayName}.`, tone: "success" });
      setCode("");
      setOpen(false);
      client.invalidateQueries({ queryKey: ["caregiver-elders"] });
    },
    onError: (e) => toast({ message: e.message, tone: "error" }),
  });

  if (!open) {
    return (
      <button className="secondary-button" onClick={() => setOpen(true)}>
        <UserPlus size={18} /> Add a family member
      </button>
    );
  }

  return (
    <form
      className="dashboard-card link-card"
      onSubmit={(e) => {
        e.preventDefault();
        link.mutate();
      }}
    >
      <h2>Add a family member</h2>
      <p className="muted-text">
        Ask them to open MediOne, go to <strong>Profile → Family</strong> and tap <strong>Get a code for family</strong>.
      </p>
      <label className="field">
        Their 6-character code
        <input
          className="code-input"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="K7P 2QX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={9}
          required
        />
      </label>
      <div className="form-actions">
        <button className="primary-button" type="submit" disabled={link.isPending || code.replace(/\W/g, "").length < 6}>
          {link.isPending ? "Linking…" : "Link"}
        </button>
        {!startOpen && (
          <button type="button" className="secondary-button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function ElderCard({ elder, onStopFollowing }) {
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
      <button className="link-button" onClick={() => onStopFollowing(elder)}>
        Stop following {elder.displayName.split(" ")[0]}
      </button>
    </article>
  );
}

function CaregiverDashboard() {
  const toast = useToast();
  const client = useQueryClient();
  const [leaving, setLeaving] = useState(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["caregiver-elders"],
    queryFn: svc.caregiverElders,
    refetchInterval: 60_000,
  });

  const unlink = useMutation({
    mutationFn: (elderId) => svc.unlinkElder(elderId),
    onSuccess: () => {
      setLeaving(null);
      client.invalidateQueries({ queryKey: ["caregiver-elders"] });
    },
    onError: (e) => toast({ message: e.message, tone: "error" }),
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
        <EmptyState icon={HeartHandshake} title="No one is linked yet">
          <p className="muted-text">Enter the code your family member gives you, and their day will show up here.</p>
        </EmptyState>
      )}
      {data && <AddFamilyMember key={data.length === 0 ? "first" : "more"} startOpen={data.length === 0} />}
      <div className="caregiver-list">
        {data?.map((elder) => (
          <ElderCard key={elder.id} elder={elder} onStopFollowing={setLeaving} />
        ))}
      </div>

      <Modal
        open={Boolean(leaving)}
        title={`Stop following ${leaving?.displayName}?`}
        confirmLabel="Stop following"
        tone="danger"
        busy={unlink.isPending}
        onCancel={() => setLeaving(null)}
        onConfirm={() => unlink.mutate(leaving.id)}
      >
        You won't see their medicines any more. They can give you a new code if you want to link again.
      </Modal>
    </div>
  );
}

export default CaregiverDashboard;
