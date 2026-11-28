import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { medicationService } from '../services/medicationService';

const MedicationContext = createContext(null);

export function MedicationProvider({ children }) {
  const [medications, setMedications] = useState([]);
  const [todayDoses, setTodayDoses] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [meds, doses, hist] = await Promise.all([
        medicationService.getMedications(),
        medicationService.getTodayDoses(),
        medicationService.getAdherenceHistory(),
      ]);
      setMedications(meds);
      setTodayDoses(doses);
      setHistory(hist);
    } catch (err) {
      console.error('Failed to load medication data:', err);
      setError(err?.message || 'Could not load medications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addMedication = async (medData) => {
    const created = await medicationService.addMedication(medData);
    await loadData();
    return created;
  };

  const updateMedication = async (id, medData) => {
    const updated = await medicationService.updateMedication(id, medData);
    await loadData();
    return updated;
  };

  const deleteMedication = async (id) => {
    const res = await medicationService.deleteMedication(id);
    await loadData();
    return res;
  };

  const recordDose = async (doseId, status, note = '') => {
    const updated = await medicationService.recordDoseStatus(doseId, status, note);
    // Optimistically update todayDoses
    setTodayDoses((prev) =>
      prev.map((d) => (d.id === doseId ? { ...d, status, loggedAt: new Date().toISOString() } : d))
    );
    // Reload full state in background to update stock & history
    await loadData();
    return updated;
  };

  const refillMedication = async (medicationId, count = 30) => {
    const updated = await medicationService.refillMedication(medicationId, count);
    await loadData();
    return updated;
  };

  // Derived: Refill alerts (items whose supply is <= threshold)
  const refillAlerts = useMemo(() => {
    return medications.filter(
      (m) =>
        m.active &&
        m.quantityRemaining !== null &&
        m.quantityRemaining !== undefined &&
        m.quantityRemaining <= (m.refillThreshold || 7)
    );
  }, [medications]);

  // Derived: Adherence stats
  const adherenceStats = useMemo(() => {
    const totalToday = todayDoses.length;
    const completedToday = todayDoses.filter((d) => d.status === 'TAKEN').length;
    const skippedToday = todayDoses.filter((d) => d.status === 'SKIPPED').length;
    const pendingToday = todayDoses.filter((d) => d.status === 'PENDING').length;
    const percentToday = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 100;

    // 7-day overall calculation from history
    const totalHistory = history.length;
    const takenHistory = history.filter((h) => h.status === 'TAKEN').length;
    const rate7Days = totalHistory > 0 ? Math.round((takenHistory / totalHistory) * 100) : 92;

    return {
      totalToday,
      completedToday,
      skippedToday,
      pendingToday,
      percentToday,
      rate7Days,
      totalHistory,
    };
  }, [todayDoses, history]);

  // Derived: Next upcoming dose
  const nextDose = useMemo(() => {
    const pending = todayDoses.filter((d) => d.status === 'PENDING');
    if (!pending.length) return null;
    return pending[0];
  }, [todayDoses]);

  const value = {
    medications,
    todayDoses,
    history,
    loading,
    error,
    nextDose,
    refillAlerts,
    adherenceStats,
    loadData,
    addMedication,
    updateMedication,
    deleteMedication,
    recordDose,
    refillMedication,
  };

  return (
    <MedicationContext.Provider value={value}>
      {children}
    </MedicationContext.Provider>
  );
}

export function useMedications() {
  const ctx = useContext(MedicationContext);
  if (!ctx) {
    throw new Error('useMedications must be used within a MedicationProvider');
  }
  return ctx;
}
