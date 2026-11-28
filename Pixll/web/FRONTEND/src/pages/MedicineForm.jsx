import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

import MedicationForm, { toFormValues, toPayload } from "../components/schedule/MedicationForm";
import { Loading, ErrorState } from "../components/ui/PageState";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../context/AuthContext";
import { useElderId, useMedication, useRefreshEverything } from "../hooks/useMedications";
import { medicationService as svc } from "../services/medicationService";
import { confirmIdentity } from "../services/native/biometric";
import { todayIso } from "../utils/formatDate";

function MedicineForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user } = useAuth();
  const elderId = useElderId();
  const navigate = useNavigate();
  const toast = useToast();
  const refreshEverything = useRefreshEverything();
  const [saving, setSaving] = useState(false);
  const { data: med, isLoading, error } = useMedication(id);

  const save = async (values) => {
    if (user?.settings?.caregiverLock && !(await confirmIdentity("Confirm to save this medicine"))) return;
    setSaving(true);
    try {
      const payload = toPayload(values);
      if (editing) await svc.update(elderId, id, payload);
      else await svc.create(elderId, payload);
      await refreshEverything();
      toast({ message: editing ? "Changes saved." : `${values.name} added. Reminders are set.`, tone: "success" });
      navigate("/elder/medicines");
    } catch (e) {
      toast({ message: e.message, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (editing && isLoading) return <Loading />;
  if (editing && error) return <ErrorState error={error} />;

  return (
    <div className="form-page">
      <Link to="/elder/medicines" className="back-link">
        <ChevronLeft size={18} /> Back to medicines
      </Link>
      <section className="welcome-section">
        <div>
          <p className="eyebrow">{editing ? "EDIT" : "NEW MEDICINE"}</p>
          <h1>{editing ? `Edit ${med.name}` : "Add a medicine"}</h1>
          <p className="muted-text">
            {editing
              ? "Change only what your doctor or pharmacist told you."
              : "Copy the details from the label or prescription. Four short steps."}
          </p>
        </div>
      </section>

      <MedicationForm
        key={med?.id ?? "new"}
        initialValues={toFormValues(med, todayIso())}
        routine={user?.routine}
        onSubmit={save}
        saving={saving}
        submitLabel={editing ? "Save changes" : "Save medicine"}
      />
    </div>
  );
}

export default MedicineForm;
