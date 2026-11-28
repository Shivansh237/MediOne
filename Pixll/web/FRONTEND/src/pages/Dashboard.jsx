import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mic, Sparkles, ClipboardCheck } from "lucide-react";

import DailyProgress from "../components/dashboard/DailyProgress";
import NextDose from "../components/dashboard/NextDose";
import MedicationTimeline from "../components/dashboard/MedicationTimeline";
import RefillAlerts from "../components/dashboard/RefillAlerts";
import { Loading, ErrorState } from "../components/ui/PageState";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../context/AuthContext";
import { refreshReminders, useDashboard, useElderId, useLogDose } from "../hooks/useMedications";
import { snoozeReminder } from "../services/native/notifications";
import { greeting } from "../utils/formatDate";

function Dashboard() {
  const { user } = useAuth();
  const elderId = useElderId();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, isLoading, error, refetch } = useDashboard();
  const logDose = useLogDose();

  // Keep the phone's reminders in line with today's plan.
  useEffect(() => {
    if (data?.date) refreshReminders(elderId, data.date);
  }, [elderId, data?.date]);

  if (isLoading) return <Loading label="Getting today's medicines…" />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const mark = (dose, status) =>
    logDose.mutate(
      { dose, status },
      {
        onSuccess: (result) => {
          if (status === "PENDING") return;
          toast({
            message: result?.queued
              ? `Saved on this phone. ${dose.name} will sync when you're online.`
              : status === "TAKEN"
                ? `${dose.name} marked as taken.`
                : `${dose.name} skipped.`,
            tone: "success",
            actionLabel: "Undo",
            onAction: () => logDose.mutate({ dose: { ...dose, status }, status: "PENDING" }),
          });
        },
        onError: (e) => toast({ message: e.message, tone: "error" }),
      }
    );

  const snooze = async (dose) => {
    const ok = await snoozeReminder(dose, 10);
    toast({
      message: ok
        ? "Okay, I'll remind you again in 10 minutes."
        : "Turn on reminders in Profile so I can remind you.",
      tone: ok ? "success" : "info",
    });
  };

  const firstName = user?.displayName?.split(" ")[0];

  return (
    <div className="dashboard">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">YOUR DAY</p>
          <h1>
            {greeting()}, {firstName}
          </h1>
          <p className="muted-text">
            {data.progress.remaining > 0
              ? `${data.progress.remaining} more ${data.progress.remaining === 1 ? "medicine" : "medicines"} to take today.`
              : "You're all done for today."}
          </p>
        </div>

        <button className="voice-shortcut" onClick={() => navigate("/elder/assistant?voice=1")}>
          <Mic size={22} />
          <span>Ask by voice</span>
        </button>
      </section>

      {data.pendingDrafts > 0 && (
        <Link className="draft-banner" to="/elder/assistant">
          <ClipboardCheck size={20} />
          <span>A new medicine schedule is waiting for you to check and approve.</span>
        </Link>
      )}

      <div className="dashboard-grid">
        <DailyProgress
          completed={data.progress.taken}
          total={data.progress.total}
          missed={data.progress.missed}
        />
        <NextDose
          dose={data.nextDose}
          busy={logDose.isPending}
          onTaken={(dose) => mark(dose, "TAKEN")}
          onSkip={(dose) => mark(dose, "SKIPPED")}
          onSnooze={snooze}
        />
      </div>

      <div className="dashboard-lower-grid">
        <MedicationTimeline doses={data.doses} onTaken={(dose) => mark(dose, "TAKEN")} />
        <div className="stack">
          <RefillAlerts items={data.refillAlerts} />
          {data.adherence?.takenPercent !== null && data.adherence?.takenPercent !== undefined && (
            <Link to="/elder/history" className="dashboard-card adherence-mini">
              <Sparkles size={20} />
              <div>
                <strong>{data.adherence.takenPercent}% of doses taken</strong>
                <p className="muted-text">over the last 7 days</p>
              </div>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
