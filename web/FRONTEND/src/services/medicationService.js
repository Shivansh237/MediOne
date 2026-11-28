import { api } from './api';

const STORAGE_MEDICATIONS_KEY = 'medione_medications_data';
const STORAGE_DOSES_KEY = 'medione_doses_data';
const STORAGE_HISTORY_KEY = 'medione_adherence_history';

// Realistic sample baseline for immediate demo & offline operation
const DEFAULT_MEDICATIONS = [
  {
    id: 'med-1',
    name: 'Metformin',
    strength: '500 mg',
    instructions: 'Take 1 tablet with or right after morning meal',
    quantityRemaining: 18,
    refillThreshold: 10,
    active: true,
    times: ['08:00'],
    days: ['EVERY_DAY'],
  },
  {
    id: 'med-2',
    name: 'Atorvastatin',
    strength: '20 mg',
    instructions: 'Take 1 tablet at night with water',
    quantityRemaining: 6,
    refillThreshold: 7,
    active: true,
    times: ['20:00'],
    days: ['EVERY_DAY'],
  },
  {
    id: 'med-3',
    name: 'Lisinopril',
    strength: '10 mg',
    instructions: 'Take 1 tablet every morning on an empty stomach',
    quantityRemaining: 24,
    refillThreshold: 8,
    active: true,
    times: ['08:00'],
    days: ['EVERY_DAY'],
  },
  {
    id: 'med-4',
    name: 'Calcium + Vitamin D3',
    strength: '500 mg / 400 IU',
    instructions: 'Take 1 chewable tablet after lunch',
    quantityRemaining: 4,
    refillThreshold: 5,
    active: true,
    times: ['13:00'],
    days: ['EVERY_DAY'],
  },
];

function getStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('LocalStorage error:', err);
  }
}

// Generate today's dose instances based on medications list
function generateTodayDoses(medications) {
  const doses = [];
  const todayStr = new Date().toISOString().split('T')[0];

  medications.forEach((med) => {
    if (!med.active) return;
    (med.times || []).forEach((time, index) => {
      const doseId = `${med.id}_${todayStr}_${time.replace(':', '')}_${index}`;
      doses.push({
        id: doseId,
        medicationId: med.id,
        name: med.name,
        strength: med.strength,
        instructions: med.instructions,
        time,
        status: 'PENDING', // PENDING | TAKEN | SKIPPED
        scheduledFor: `${todayStr}T${time}:00`,
        loggedAt: null,
      });
    });
  });

  doses.sort((a, b) => a.time.localeCompare(b.time));
  return doses;
}

export const medicationService = {
  async getMedications() {
    try {
      const res = await api.get('/api/medications');
      if (res && Array.isArray(res.medications)) {
        setStored(STORAGE_MEDICATIONS_KEY, res.medications);
        return res.medications;
      }
    } catch {
      // Fallback to local storage for offline / seamless testing
    }
    let local = getStored(STORAGE_MEDICATIONS_KEY, null);
    if (!local || !Array.isArray(local) || local.length === 0) {
      local = DEFAULT_MEDICATIONS;
      setStored(STORAGE_MEDICATIONS_KEY, local);
    }
    return local;
  },

  async addMedication(medData) {
    try {
      const res = await api.post('/api/medications', medData);
      if (res && res.medication) {
        return res.medication;
      }
    } catch {
      // Local fallback
    }

    const current = await this.getMedications();
    const newMed = {
      id: `med-${Date.now()}`,
      name: medData.name,
      strength: medData.strength || '',
      instructions: medData.instructions || 'As prescribed by physician',
      quantityRemaining: Number(medData.quantityRemaining) || 30,
      refillThreshold: Number(medData.refillThreshold) || 7,
      active: true,
      times: medData.times && medData.times.length ? medData.times : ['08:00'],
      days: medData.days || ['EVERY_DAY'],
      createdAt: new Date().toISOString(),
    };
    const updated = [newMed, ...current];
    setStored(STORAGE_MEDICATIONS_KEY, updated);

    // Refresh today doses
    const todayDoses = generateTodayDoses(updated);
    setStored(STORAGE_DOSES_KEY, todayDoses);
    return newMed;
  },

  async updateMedication(id, medData) {
    try {
      const res = await api.patch(`/api/medications/${id}`, medData);
      if (res && res.medication) return res.medication;
    } catch {
      // Local fallback
    }

    const current = await this.getMedications();
    const updated = current.map((m) => (m.id === id ? { ...m, ...medData } : m));
    setStored(STORAGE_MEDICATIONS_KEY, updated);
    return updated.find((m) => m.id === id);
  },

  async deleteMedication(id) {
    try {
      await api.delete(`/api/medications/${id}`);
    } catch {
      // Local fallback
    }

    const current = await this.getMedications();
    const updated = current.filter((m) => m.id !== id);
    setStored(STORAGE_MEDICATIONS_KEY, updated);

    const doses = getStored(STORAGE_DOSES_KEY, []);
    setStored(STORAGE_DOSES_KEY, doses.filter((d) => d.medicationId !== id));
    return true;
  },

  async getTodayDoses() {
    try {
      const res = await api.get('/api/doses/today');
      if (res && Array.isArray(res.doses)) {
        setStored(STORAGE_DOSES_KEY, res.doses);
        return res.doses;
      }
    } catch {
      // Local fallback
    }

    let doses = getStored(STORAGE_DOSES_KEY, null);
    if (!doses || doses.length === 0) {
      const meds = await this.getMedications();
      doses = generateTodayDoses(meds);
      // Mark a couple as taken for realistic demo timeline
      if (doses.length >= 2) {
        doses[0].status = 'TAKEN';
        doses[0].loggedAt = new Date().toISOString();
      }
      setStored(STORAGE_DOSES_KEY, doses);
    }
    return doses;
  },

  async recordDoseStatus(doseId, status, note = '') {
    try {
      const res = await api.patch(`/api/doses/${doseId}/status`, { status, note });
      if (res && res.dose) {
        return res.dose;
      }
    } catch {
      // Local fallback
    }

    const doses = await this.getTodayDoses();
    let updatedDose = null;
    const updated = doses.map((d) => {
      if (d.id === doseId) {
        updatedDose = {
          ...d,
          status,
          note,
          loggedAt: new Date().toISOString(),
        };
        return updatedDose;
      }
      return d;
    });

    setStored(STORAGE_DOSES_KEY, updated);

    // If taken, decrement medicine stock
    if (status === 'TAKEN' && updatedDose) {
      const meds = await this.getMedications();
      const nextMeds = meds.map((m) => {
        if (m.id === updatedDose.medicationId && m.quantityRemaining > 0) {
          return { ...m, quantityRemaining: m.quantityRemaining - 1 };
        }
        return m;
      });
      setStored(STORAGE_MEDICATIONS_KEY, nextMeds);
    }

    // Append to adherence history log
    if (updatedDose) {
      const history = getStored(STORAGE_HISTORY_KEY, []);
      history.unshift({
        id: `log-${Date.now()}`,
        doseId,
        medicationName: updatedDose.name,
        strength: updatedDose.strength,
        time: updatedDose.time,
        status,
        date: new Date().toISOString(),
        note,
      });
      setStored(STORAGE_HISTORY_KEY, history.slice(0, 100));
    }

    return updatedDose;
  },

  async refillMedication(medicationId, addedQuantity = 30) {
    const meds = await this.getMedications();
    const updated = meds.map((m) => {
      if (m.id === medicationId) {
        return { ...m, quantityRemaining: (m.quantityRemaining || 0) + addedQuantity };
      }
      return m;
    });
    setStored(STORAGE_MEDICATIONS_KEY, updated);
    return updated.find((m) => m.id === medicationId);
  },

  async getAdherenceHistory() {
    const history = getStored(STORAGE_HISTORY_KEY, null);
    if (history && history.length > 0) return history;

    // Seed mock 7-day adherence history for demo
    const seed = [
      { id: 'h-1', medicationName: 'Metformin', strength: '500 mg', time: '08:00', status: 'TAKEN', date: new Date().toISOString(), note: 'With breakfast' },
      { id: 'h-2', medicationName: 'Lisinopril', strength: '10 mg', time: '08:00', status: 'TAKEN', date: new Date().toISOString(), note: '' },
      { id: 'h-3', medicationName: 'Atorvastatin', strength: '20 mg', time: '20:00', status: 'TAKEN', date: new Date(Date.now() - 86400000).toISOString(), note: '' },
      { id: 'h-4', medicationName: 'Calcium + Vitamin D3', strength: '500 mg', time: '13:00', status: 'SKIPPED', date: new Date(Date.now() - 86400000).toISOString(), note: 'Out of town for lunch' },
      { id: 'h-5', medicationName: 'Metformin', strength: '500 mg', time: '08:00', status: 'TAKEN', date: new Date(Date.now() - 86400000).toISOString(), note: '' },
      { id: 'h-6', medicationName: 'Lisinopril', strength: '10 mg', time: '08:00', status: 'TAKEN', date: new Date(Date.now() - 86400000).toISOString(), note: '' },
      { id: 'h-7', medicationName: 'Metformin', strength: '500 mg', time: '08:00', status: 'TAKEN', date: new Date(Date.now() - 172800000).toISOString(), note: '' },
      { id: 'h-8', medicationName: 'Atorvastatin', strength: '20 mg', time: '20:00', status: 'TAKEN', date: new Date(Date.now() - 172800000).toISOString(), note: '' },
    ];
    setStored(STORAGE_HISTORY_KEY, seed);
    return seed;
  },
};
