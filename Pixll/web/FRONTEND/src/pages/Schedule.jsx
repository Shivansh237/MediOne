import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pill } from "lucide-react";

import MedicationCard from "../components/schedule/MedicationCard";
import Modal from "../components/ui/Modal";
import { Loading, ErrorState, EmptyState } from "../components/ui/PageState";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../context/AuthContext";
import { useElderId, useMedicationList, useRefreshEverything } from "../hooks/useMedications";
import { medicationService as svc } from "../services/medicationService";
import { confirmIdentity } from "../services/native/biometric";

const FILTERS = [
  ["ACTIVE", "Taking now"],
  ["PAUSED", "Paused"],
  ["COMPLETED", "Finished"],
  ["ARCHIVED", "Archived"],
  ["all", "All"],
];

const CONFIRM = {
  PAUSED: { title: "Pause this medicine?", button: "Yes, pause", text: "Reminders stop until you resume it. Only pause if your doctor said so." },
  COMPLETED: { title: "Mark the course as finished?", button: "Yes, finished", text: "Reminders stop. You can start it again later." },
  ARCHIVED: {
    title: "Remove this medicine?",
    button: "Yes, remove",
    text: "Reminders stop and it moves to Archived. Your history stays, so your doctor can still see it.",
  },
};

function Schedule() {
  const [status, setStatus] = useState("ACTIVE");
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const { user } = useAuth();
  const elderId = useElderId();
  const toast = useToast();
  const queryClient = useQueryClient();
  const refreshEverything = useRefreshEverything();
  const { data, isLoading, error, refetch } = useMedicationList({ status, search: search.trim() });

  const lockOn = user?.settings?.caregiverLock;

  const changeStatus = async (med, next) => {
    if (lockOn && !(await confirmIdentity("Confirm to change a medicine"))) return;
    setBusy(true);
    try {
      await svc.setStatus(elderId, med.id, next);
      await refreshEverything();
      toast({ message: next === "ACTIVE" ? `${med.name} is back on your list.` : `${med.name} updated.`, tone: "success" });
    } catch (e) {
      toast({ message: e.message, tone: "error" });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const deleteMedicine = async () => {
    const med = deleting;
    if (lockOn && !(await confirmIdentity("Confirm to delete a medicine"))) return;
    setBusy(true);
    try {
      await svc.remove(elderId, med.id);
      await refreshEverything();
      toast({ message: `${med.name} was deleted.`, tone: "success" });
    } catch (e) {
      toast({ message: e.message, tone: "error" });
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  const askStatus = (med, next) => (next === "ACTIVE" ? changeStatus(med, next) : setPending({ med, next }));

  const refill = async (med, amount) => {
    try {
      await svc.refill(elderId, med.id, amount);
      queryClient.invalidateQueries();
      toast({ message: `Added ${amount} to ${med.name}.`, tone: "success" });
    } catch (e) {
      toast({ message: e.message, tone: "error" });
    }
  };

  return (
    <div className="schedule-page">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">YOUR MEDICINES</p>
          <h1>Medicines</h1>
          <p className="muted-text">Everything you take, when you take it, and how much is left.</p>
        </div>
        <Link className="primary-button big" to="/elder/medicines/new">
          <Plus size={20} /> Add medicine
        </Link>
      </section>

      <div className="list-tools">
        <label className="search-box">
          <Search size={19} aria-hidden="true" />
          <span className="sr-only">Search medicines</span>
          <input
            type="search"
            placeholder="Search by name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="filter-chips" role="group" aria-label="Show">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              className={`filter-chip ${status === value ? "active" : ""}`}
              aria-pressed={status === value}
              onClick={() => setStatus(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {isLoading && <Loading label="Loading your medicines…" />}
      {error && <ErrorState error={error} onRetry={refetch} />}

      {data && data.length === 0 && (
        <EmptyState icon={Pill} title={search ? "No medicines match that name" : "Nothing here yet"}>
          {!search && status === "ACTIVE" && (
            <p className="muted-text">
              Add a medicine yourself, or <Link to="/elder/assistant">let the assistant read your prescription</Link>.
            </p>
          )}
        </EmptyState>
      )}

      <div className="med-list">
        {data?.map((med) => (
          <MedicationCard key={med.id} med={med} onStatus={askStatus} onRefill={refill} onDelete={setDeleting} />
        ))}
      </div>

      <Modal
        open={Boolean(pending)}
        title={pending ? CONFIRM[pending.next].title : ""}
        confirmLabel={pending ? CONFIRM[pending.next].button : ""}
        tone={pending?.next === "ARCHIVED" ? "danger" : "primary"}
        busy={busy}
        onConfirm={() => changeStatus(pending.med, pending.next)}
        onCancel={() => setPending(null)}
      >
        <p>
          <strong>{pending?.med.name}</strong>: {pending ? CONFIRM[pending.next].text : ""}
        </p>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        title={`Delete ${deleting?.name ?? ""}?`}
        confirmLabel="Delete"
        tone="danger"
        busy={busy}
        onConfirm={deleteMedicine}
        onCancel={() => setDeleting(null)}
      >
        <p>
          Use this only if it was added by mistake. It is removed completely and can't be undone. Nothing has been
          recorded for it yet, so no history is lost.
        </p>
      </Modal>
    </div>
  );
}

export default Schedule;
