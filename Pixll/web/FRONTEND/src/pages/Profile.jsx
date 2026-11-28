import { useEffect, useState } from "react";
import { UserRound, Clock, Palette, Bell, Fingerprint, Mic, LogOut, Phone } from "lucide-react";

import ProfileSection from "../components/profile/ProfileSection";
import FamilySection from "../components/profile/FamilySection";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { refreshReminders, useDashboard, useElderId } from "../hooks/useMedications";
import { askForReminders, remindersAllowed, sendTestReminder, stopAllReminders } from "../services/native/notifications";
import { confirmIdentity, fingerprintAvailable } from "../services/native/biometric";
import { isNative } from "../services/native/platform";

const ROUTINE = [
  ["wake", "Wake up"],
  ["breakfast", "Breakfast"],
  ["lunch", "Lunch"],
  ["dinner", "Dinner"],
  ["bed", "Bedtime"],
];

function Profile() {
  const { user, logout, updateProfile } = useAuth();
  const { preference, setPreference, textSize, setTextSize } = useTheme();
  const toast = useToast();
  const elderId = useElderId();
  const { data: dashboard } = useDashboard();
  const isElder = user?.role === "ELDER";

  const [details, setDetails] = useState({
    displayName: user?.displayName ?? "",
    phone: user?.phone ?? "",
    emergencyContactName: user?.emergencyContactName ?? "",
    emergencyContactPhone: user?.emergencyContactPhone ?? "",
  });
  const [routine, setRoutine] = useState(user?.routine ?? {});
  const [remindersOn, setRemindersOn] = useState(false);
  const [canFingerprint, setCanFingerprint] = useState(false);
  const settings = user?.settings ?? {};

  useEffect(() => {
    remindersAllowed().then(setRemindersOn);
    fingerprintAvailable().then(setCanFingerprint);
  }, []);

  const save = async (changes, message = "Saved.") => {
    try {
      await updateProfile(changes);
      toast({ message, tone: "success" });
    } catch (e) {
      toast({ message: e.message, tone: "error" });
    }
  };

  const chooseTheme = (value) => {
    setPreference(value);
    save({ settings: { theme: value } }, "Display updated.");
  };
  const chooseSize = (value) => {
    setTextSize(value);
    save({ settings: { textSize: value } }, "Text size updated.");
  };

  const toggleReminders = async (on) => {
    if (on) {
      const granted = await askForReminders();
      setRemindersOn(granted);
      if (!granted) return toast({ message: "Please allow notifications for MediOne in your phone settings.", tone: "error" });
      await refreshReminders(elderId, dashboard?.date);
      save({ settings: { reminders: true } }, "Reminders are on.");
    } else {
      await stopAllReminders();
      setRemindersOn(false);
      save({ settings: { reminders: false } }, "Reminders are off on this phone.");
    }
  };

  const toggleLock = async (key, on, label) => {
    if (!(await confirmIdentity(`Confirm to change ${label}`))) return;
    save({ settings: { [key]: on } }, on ? `${label} is on.` : `${label} is off.`);
  };

  const test = async () => {
    const ok = await sendTestReminder(10);
    toast({
      message: ok ? "A test reminder will appear in 10 seconds." : "Notifications are blocked. Allow them in your phone settings.",
      tone: ok ? "success" : "error",
    });
  };

  return (
    <div className="profile-page">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">YOUR ACCOUNT</p>
          <h1>Profile and settings</h1>
          <p className="muted-text">{user?.email}</p>
        </div>
      </section>

      <div className="profile-grid">
        <ProfileSection icon={UserRound} title="About you">
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              save(details, "Your details are saved.");
            }}
          >
            <label className="field">
              Your name
              <input value={details.displayName} onChange={(e) => setDetails({ ...details, displayName: e.target.value })} />
            </label>
            <label className="field">
              Phone
              <input type="tel" value={details.phone} onChange={(e) => setDetails({ ...details, phone: e.target.value })} />
            </label>
            <label className="field">
              Emergency contact
              <input
                value={details.emergencyContactName}
                onChange={(e) => setDetails({ ...details, emergencyContactName: e.target.value })}
                placeholder="Name"
              />
            </label>
            <label className="field">
              Their phone
              <input
                type="tel"
                value={details.emergencyContactPhone}
                onChange={(e) => setDetails({ ...details, emergencyContactPhone: e.target.value })}
              />
            </label>
            <div className="form-actions wide">
              <button className="primary-button" type="submit">Save details</button>
              {user?.emergencyContactPhone && (
                <a className="secondary-button" href={`tel:${user.emergencyContactPhone.replace(/\s/g, "")}`}>
                  <Phone size={17} /> Call {user.emergencyContactName?.split(" ")[0] || "contact"}
                </a>
              )}
            </div>
          </form>
        </ProfileSection>

        {isElder && (
          <ProfileSection
            icon={Clock}
            title="Your daily routine"
            description="Used to suggest times like 'after breakfast'. You always confirm them."
          >
            <form
              className="routine-grid"
              onSubmit={(e) => {
                e.preventDefault();
                save({ routine }, "Routine saved.");
              }}
            >
              {ROUTINE.map(([key, label]) => (
                <label key={key} className="field">
                  {label}
                  <input type="time" value={routine[key] ?? ""} onChange={(e) => setRoutine({ ...routine, [key]: e.target.value })} />
                </label>
              ))}
              <button className="primary-button" type="submit">Save routine</button>
            </form>
          </ProfileSection>
        )}

        {isElder && <FamilySection elderId={elderId} />}

        <ProfileSection icon={Palette} title="Display">
          <p className="setting-label">Colours</p>
          <div className="choice-row">
            {[["system", "Same as phone"], ["light", "Light"], ["dark", "Dark"]].map(([v, l]) => (
              <button key={v} className={`filter-chip ${preference === v ? "active" : ""}`} aria-pressed={preference === v} onClick={() => chooseTheme(v)}>
                {l}
              </button>
            ))}
          </div>
          <p className="setting-label">Text size</p>
          <div className="choice-row">
            {[["normal", "Normal"], ["large", "Large"], ["xlarge", "Extra large"]].map(([v, l]) => (
              <button key={v} className={`filter-chip ${textSize === v ? "active" : ""}`} aria-pressed={textSize === v} onClick={() => chooseSize(v)}>
                {l}
              </button>
            ))}
          </div>
        </ProfileSection>

        {isElder && (
          <ProfileSection
            icon={Bell}
            title="Reminders"
            description="Reminders are set on this phone, so they work even without internet. The lock screen never shows medicine names."
          >
            <label className="toggle-row">
              <input type="checkbox" checked={remindersOn} onChange={(e) => toggleReminders(e.target.checked)} />
              <span>Remind me when a medicine is due</span>
            </label>
            <button className="secondary-button" onClick={test}>Send a test reminder</button>
          </ProfileSection>
        )}

        {isElder && (
          <ProfileSection icon={Mic} title="Voice">
            <p className="setting-label">Language for speaking to the assistant</p>
            <div className="choice-row">
              {[["en-IN", "English"], ["hi-IN", "हिन्दी"]].map(([v, l]) => (
                <button
                  key={v}
                  className={`filter-chip ${(settings.voiceLanguage || "en-IN") === v ? "active" : ""}`}
                  onClick={() => save({ settings: { voiceLanguage: v } }, "Voice language saved.")}
                >
                  {l}
                </button>
              ))}
            </div>
          </ProfileSection>
        )}

        {isNative && canFingerprint && (
          <ProfileSection icon={Fingerprint} title="Fingerprint">
            <label className="toggle-row">
              <input type="checkbox" checked={Boolean(settings.biometricLock)} onChange={(e) => toggleLock("biometricLock", e.target.checked, "Fingerprint unlock")} />
              <span>Ask for my fingerprint when MediOne opens</span>
            </label>
            {isElder && (
              <label className="toggle-row">
                <input type="checkbox" checked={Boolean(settings.caregiverLock)} onChange={(e) => toggleLock("caregiverLock", e.target.checked, "Caregiver lock")} />
                <span>Caregiver lock: ask for a fingerprint before medicines are changed</span>
              </label>
            )}
          </ProfileSection>
        )}
      </div>

      <button className="danger-button logout" onClick={logout}>
        <LogOut size={18} /> Sign out
      </button>
    </div>
  );
}

export default Profile;
