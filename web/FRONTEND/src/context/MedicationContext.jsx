import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { medicationService } from '../services/medicationService';

const MedicationContext = createContext(null);

export function MedicationProvider({ children }) {
  const [elders, setElders] = useState([]);
  const [selectedElderId, setSelectedElderId] = useState(null);
  const [medications, setMedications] = useState([]);
  const [todayDoses, setTodayDoses] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async (elderIdOverride = null) => {
    try {
      setLoading(true);
      setError(null);
      const allElders = await medicationService.getElders();
      setElders(allElders);

      const activeElderId = elderIdOverride || selectedElderId || (allElders[0]?.id ?? null);
      if (!selectedElderId && activeElderId) {
        setSelectedElderId(activeElderId);
      }

      const [meds, doses, hist] = await Promise.all([
        medicationService.getMedications(activeElderId),
        medicationService.getTodayDoses(activeElderId),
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
  }, [selectedElderId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectElder = async (elderId) => {
    setSelectedElderId(elderId);
    await loadData(elderId);
  };

  const addElder = async (elderData) => {
    const created = await medicationService.addElder(elderData);
    await selectElder(created.id);
    return created;
  };

  const addMedication = async (medData) => {
    const created = await medicationService.addMedication(medData, selectedElderId);
    await loadData(selectedElderId);
    return created;
  };

  const updateMedication = async (id, medData) => {
    const updated = await medicationService.updateMedication(id, medData, selectedElderId);
    await loadData(selectedElderId);
    return updated;
  };

  const deleteMedication = async (id) => {
    const res = await medicationService.deleteMedication(id);
    await loadData(selectedElderId);
    return res;
  };

  const recordDose = async (doseId, status, note = '') => {
    const updated = await medicationService.recordDoseStatus(doseId, status, note, selectedElderId);
    setTodayDoses((prev) =>
      prev.map((d) => (d.id === doseId ? { ...d, status, loggedAt: new Date().toISOString() } : d))
    );
    await loadData(selectedElderId);
    return updated;
  };

  const refillMedication = async (medicationId, count = 30) => {
    const updated = await medicationService.refillMedication(medicationId, count);
    await loadData(selectedElderId);
    return updated;
  };

  const selectedElder = useMemo(() => {
    return elders.find((e) => e.id === selectedElderId) || elders[0] || null;
  }, [elders, selectedElderId]);

  const refillAlerts = useMemo(() => {
    return medications.filter(
      (m) =>
        m.active &&
        m.quantityRemaining !== null &&
        m.quantityRemaining !== undefined &&
        m.quantityRemaining <= (m.refillThreshold || 7)
    );
  }, [medications]);

  const adherenceStats = useMemo(() => {
    const totalToday = todayDoses.length;
    const completedToday = todayDoses.filter((d) => d.status === 'TAKEN').length;
    const skippedToday = todayDoses.filter((d) => d.status === 'SKIPPED').length;
    const pendingToday = todayDoses.filter((d) => d.status === 'PENDING').length;
    const percentToday = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 100;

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

  const nextDose = useMemo(() => {
    const pending = todayDoses.filter((d) => d.status === 'PENDING');
    if (!pending.length) return null;
    return pending[0];
  }, [todayDoses]);

  const value = {
    elders,
    selectedElderId,
    selectedElder,
    selectElder,
    addElder,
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
