import { Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useMedications } from "../context/MedicationContext";
import { getCurrentTimeSlot } from "../utils/formatTime";

import DailyProgress from "../components/dashboard/DailyProgress";
import NextDose from "../components/dashboard/NextDose";
import MedicationTimeline from "../components/dashboard/MedicationTimeline";
import RefillAlerts from "../components/dashboard/RefillAlerts";

export default function Dashboard() {
  const { user } = useAuth();
  const {
    todayDoses,
    nextDose,
    refillAlerts,
    adherenceStats,
    recordDose,
    refillMedication,
    loading,
  } = useMedications();

  const timeSlot = getCurrentTimeSlot();
  const displayName = user?.displayName || "Friend";

  const handleTakeDose = async (doseId) => {
    await recordDose(doseId, "TAKEN");
  };

  const handleSkipDose = async (doseId) => {
    await recordDose(doseId, "SKIPPED");
  };

  const handleRefill = async (medId) => {
    await refillMedication(medId, 30);
  };

  return (
    <div className="dashboard">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">GOOD {timeSlot.toUpperCase()}, {displayName.toUpperCase()}</p>
          <h1>
            Your Daily Health Routine <span>☀️</span>
          </h1>
          <p className="muted-text">
            Stay consistent with your medications today. Simple, safe, and on time.
          </p>
        </div>

        <div className="welcome-decoration">
          <Sparkles size={25} />
        </div>
      </section>

      {loading ? (
        <div className="dashboard-loading">Loading your health schedule...</div>
      ) : (
        <>
          <div className="dashboard-grid">
            <DailyProgress
              completed={adherenceStats.completedToday}
              total={adherenceStats.totalToday}
            />

            <NextDose
              dose={nextDose}
              onTake={handleTakeDose}
              onSkip={handleSkipDose}
            />
          </div>

          <div className="dashboard-lower-grid">
            <MedicationTimeline
              doses={todayDoses}
              onTakeDose={handleTakeDose}
            />
            <RefillAlerts
              items={refillAlerts}
              onRefill={handleRefill}
            />
          </div>
        </>
      )}
    </div>
  );
}
