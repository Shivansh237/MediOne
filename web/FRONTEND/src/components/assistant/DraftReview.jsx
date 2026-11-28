import { useEffect, useState } from "react";
import { ClipboardCheck, AlertTriangle, Info, Plus, X, CheckCircle2 } from "lucide-react";
import { useElderId } from "../../hooks/useMedications";
import { useAuth } from "../../context/AuthContext";
import { medicationService as svc } from "../../services/medicationService";
import { confirmIdentity } from "../../services/native/biometric";
import { FOOD_TIMING } from "../../utils/constants";
import { formatTime } from "../../utils/formatTime";

const toEntry = (e) => ({
  index: e.index,
  include: true,
  name: e.medicineName,
  strength: e.strength || "",
  doseQuantity: e.doseQuantity ?? 1,
  doseUnit: e.doseUnit || "tablet",
  instructions: e.instructions || "",
  foodTiming: e.foodTiming || "any",
  times: e.suggestedTimes || [],
  updateExisting: true,
});

// The user checks every time before anything is saved. Suggested times come
// from their routine, not from the AI, and are labelled that way.
function DraftReview({ draft, onDone }) {
  const elderId = useElderId();
  const { user } = useAuth();
  const [entries, setEntries] = useState(() => draft.entries.map(toEntry));
  const [flags, setFlags] = useState(draft.flags || []);
  const [state, setState] = useState(draft.status === "PENDING" ? "review" : "closed");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    if (state !== "review") return;
    const timer = setTimeout(() => {
      svc
        .checkDraft(elderId, draft.id, entries)
        .then((r) => setFlags(r.flags))
        .catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [entries, elderId, draft.id, state]);

  const update = (i, changes) => setEntries((list) => list.map((e, j) => (j === i ? { ...e, ...changes } : e)));

  const approve = async () => {
    setError("");
    const missing = entries.find((e) => e.include && e.times.length === 0);
    if (missing) return setError(`Please choose a time for ${missing.name}.`);
    if (user?.settings?.caregiverLock && !(await confirmIdentity("Confirm to approve this schedule"))) return;

    setState("saving");
    try {
      const result = await svc.approveDraft(elderId, draft.id, entries);
      setSaved(result.medications);
      setState("approved");
      onDone?.(result);
    } catch (e) {
      setError(e.message);
      setState("review");
    }
  };

  const discard = async () => {
    try {
      await svc.discardDraft(elderId, draft.id);
    } catch {
      // already closed
    }
    setState("discarded");
  };

  if (state === "approved") {
    const times = [...new Set(saved.flatMap((m) => m.schedule?.times ?? []))].sort().map(formatTime);
    return (
      <div className="draft-card done">
        <CheckCircle2 size={22} />
        <div>
          <strong>Saved. Your reminders are set.</strong>
          <p>{saved.length} {saved.length === 1 ? "medicine" : "medicines"} at {times.join(", ")}.</p>
        </div>
      </div>
    );
  }
  if (state === "discarded" || state === "closed") {
    return <p className="muted-text small">This suggestion was not saved.</p>;
  }

  const draftEntry = (i) => draft.entries[i];
  // Only new medicines (nothing matched what's saved): this is an "add" offer.
  const addingNew = draft.entries.every((e) => !e.matchedMedicationId);

  return (
    <div className="draft-card">
      <div className="draft-head">
        <ClipboardCheck size={22} />
        <div>
          <strong>{addingNew ? "Add to your medicines?" : "Check this schedule before saving"}</strong>
          <p className="muted-text small">
            {addingNew
              ? "Check the dose, choose a time, then tap Add. Ask your pharmacist first if it's new for you."
              : "Nothing changes until you press Approve. You can change any time."}
          </p>
        </div>
      </div>

      {entries.map((entry, i) => {
        const original = draftEntry(i);
        return (
          <fieldset key={entry.index} className={`draft-entry ${entry.include ? "" : "excluded"}`}>
            <legend>
              <label className="toggle-row">
                <input type="checkbox" checked={entry.include} onChange={(e) => update(i, { include: e.target.checked })} />
                <span>
                  <strong>{entry.name}</strong> {entry.strength && <span className="strength">{entry.strength}</span>}
                </span>
              </label>
            </legend>

            {original.matchedMedicationId ? (
              <p className="small muted-text">
                Already in your medicines. Only the time changes. Your dose stays as saved
                {original.matchedTimes?.length ? ` (now ${original.matchedTimes.map(formatTime).join(", ")})` : ""}.
              </p>
            ) : (
              <p className="small muted-text">New medicine: {entry.doseQuantity} {entry.doseUnit} each time.</p>
            )}

            {(original.timing || original.frequency) && (
              <p className="small">
                <strong>Instruction:</strong> {[original.dosage, original.frequency, original.timing].filter(Boolean).join(", ")}
              </p>
            )}
            {original.sourceEvidence && <p className="evidence">Source: “{original.sourceEvidence}”</p>}

            {entry.include && (
              <>
                <div className="draft-times">
                  <span className="small"><strong>Times:</strong></span>
                  {entry.times.map((t, idx) => (
                    <span key={idx} className="time-chip editable">
                      <input
                        type="time"
                        value={t}
                        aria-label={`Time ${idx + 1} for ${entry.name}`}
                        onChange={(e) => update(i, { times: entry.times.map((x, k) => (k === idx ? e.target.value : x)) })}
                      />
                      <button aria-label="Remove this time" onClick={() => update(i, { times: entry.times.filter((_, k) => k !== idx) })}>
                        <X size={14} />
                      </button>
                    </span>
                  ))}
                  <button className="small-button" onClick={() => update(i, { times: [...entry.times, "12:00"] })}>
                    <Plus size={14} /> Add time
                  </button>
                </div>
                <p className="suggestion-note">{original.suggestionReason}</p>
                <label className="field inline">
                  Food
                  <select value={entry.foodTiming} onChange={(e) => update(i, { foodTiming: e.target.value })}>
                    {Object.entries(FOOD_TIMING).map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </fieldset>
        );
      })}

      {flags.length > 0 && (
        <div className="draft-flags">
          <h4>Questions for your pharmacist</h4>
          <ul>
            {flags.map((f, i) => (
              <li key={`${f.code}-${i}`} className={f.level}>
                {f.level === "caution" ? <AlertTriangle size={17} /> : <Info size={17} />}
                <span>{f.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {draft.missingInformation?.length > 0 && (
        <p className="small muted-text">Missing from the prescription: {draft.missingInformation.join("; ")}</p>
      )}

      {error && <p className="field-error" role="alert">{error}</p>}

      <div className="draft-actions">
        <button className="secondary-button" onClick={discard} disabled={state === "saving"}>
          Not now
        </button>
        <button className="primary-button big" onClick={approve} disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : addingNew ? "Add to my medicines" : "Approve and set reminders"}
        </button>
      </div>
    </div>
  );
}

export default DraftReview;
