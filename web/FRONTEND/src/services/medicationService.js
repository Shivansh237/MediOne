import { api } from './api';

const STORAGE_MEDICATIONS_KEY = 'medione_medications_data';
const STORAGE_DOSES_KEY = 'medione_doses_data';
const STORAGE_HISTORY_KEY = 'medione_adherence_history';
const STORAGE_ELDERS_KEY = 'medione_caregiver_elders';

// Initial default elders for caregiver monitoring
const DEFAULT_ELDERS = [
  {
    id: 'elder-1',
    name: 'Eleanor Vance (Grandma)',
    age: 78,
    relationship: 'Mother',
    emergencyPhone: '+91 98765 43210',
    notes: 'Hypertension and joint care. Prefers morning doses with warm breakfast.',
    medications: [
      {
        id: 'med-1-1',
        name: 'Metformin',
        strength: '500 mg',
        instructions: 'Take 1 tablet with morning meal',
        quantityRemaining: 18,
        refillThreshold: 10,
        active: true,
        times: ['08:00'],
        days: ['EVERY_DAY'],
      },
      {
        id: 'med-1-2',
        name: 'Atorvastatin',
        strength: '20 mg',
        instructions: 'Take 1 tablet at night with water',
        quantityRemaining: 5,
        refillThreshold: 7,
        active: true,
        times: ['20:00'],
        days: ['EVERY_DAY'],
      },
      {
        id: 'med-1-3',
        name: 'Lisinopril',
        strength: '10 mg',
        instructions: 'Take 1 tablet every morning on an empty stomach',
        quantityRemaining: 24,
        refillThreshold: 8,
        active: true,
        times: ['08:00'],
        days: ['EVERY_DAY'],
      },
    ],
  },
  {
    id: 'elder-2',
    name: 'Arthur Vance (Grandpa)',
    age: 82,
    relationship: 'Father',
    emergencyPhone: '+91 98765 43211',
    notes: 'Cardiology routine. Ensure plenty of fluids with dinner dose.',
    medications: [
      {
        id: 'med-2-1',
        name: 'Amlodipine',
        strength: '5 mg',
        instructions: 'Take 1 tablet after breakfast',
        quantityRemaining: 14,
        refillThreshold: 7,
        active: true,
        times: ['09:00'],
        days: ['EVERY_DAY'],
      },
      {
        id: 'med-2-2',
        name: 'Glimepiride',
        strength: '2 mg',
        instructions: 'Take 1 tablet 15 mins before dinner',
        quantityRemaining: 3,
        refillThreshold: 6,
        active: true,
        times: ['19:30'],
        days: ['EVERY_DAY'],
      },
      {
        id: 'med-2-3',
        name: 'Aspirin Cardio',
        strength: '75 mg',
        instructions: 'Take 1 tablet post dinner with water',
        quantityRemaining: 28,
        refillThreshold: 7,
        active: true,
        times: ['21:00'],
        days: ['EVERY_DAY'],
      },
    ],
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
        status: 'PENDING',
        scheduledFor: `${todayStr}T${time}:00`,
        loggedAt: null,
      });
    });
  });

  doses.sort((a, b) => a.time.localeCompare(b.time));
  return doses;
}

export const medicationService = {
  // Elders management for Caregiver mode
  async getElders() {
    let elders = getStored(STORAGE_ELDERS_KEY, null);
    if (!elders || !Array.isArray(elders) || elders.length === 0) {
      elders = DEFAULT_ELDERS;
      setStored(STORAGE_ELDERS_KEY, elders);
    }
    return elders;
  },

  async addElder(data) {
    const elders = await this.getElders();
    const newElder = {
      id: `elder-${Date.now()}`,
      name: data.name,
      age: Number(data.age) || 75,
      relationship: data.relationship || 'Senior Family Member',
      emergencyPhone: data.emergencyPhone || '+91 90000 00000',
      notes: data.notes || 'Monitored via MediOne Caregiver mode',
      medications: [
        {
          id: `med-${Date.now()}-1`,
          name: data.firstMedName || 'Multivitamin Senior',
          strength: data.firstMedStrength || '1 tablet',
          instructions: 'Take 1 tablet daily with morning meal',
          quantityRemaining: 30,
          refillThreshold: 7,
          active: true,
          times: ['08:30'],
          days: ['EVERY_DAY'],
        },
      ],
    };
    const updated = [...elders, newElder];
    setStored(STORAGE_ELDERS_KEY, updated);
    return newElder;
  },

  async getMedications(elderId = null) {
    const elders = await this.getElders();
    if (elderId) {
      const found = elders.find((e) => e.id === elderId);
      if (found) return found.medications || [];
    }

    try {
      const res = await api.get('/api/medications');
      if (res && Array.isArray(res.medications) && res.medications.length) {
        setStored(STORAGE_MEDICATIONS_KEY, res.medications);
        return res.medications;
      }
    } catch {
      // Local fallback
    }

    // Default to the first elder's meds
    return elders[0]?.medications || [];
  },

  async addMedication(medData, elderId = null) {
    const elders = await this.getElders();
    const targetElder = elderId ? elders.find((e) => e.id === elderId) : elders[0];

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

    if (targetElder) {
      targetElder.medications = [newMed, ...(targetElder.medications || [])];
      setStored(STORAGE_ELDERS_KEY, elders);
    }

    try {
      await api.post('/api/medications', medData);
    } catch {
      // Handled
    }

    return newMed;
  },

  async updateMedication(id, medData, elderId = null) {
    const elders = await this.getElders();
    elders.forEach((el) => {
      el.medications = (el.medications || []).map((m) =>
        m.id === id ? { ...m, ...medData } : m
      );
    });
    setStored(STORAGE_ELDERS_KEY, elders);
    return true;
  },

  async deleteMedication(id) {
    const elders = await this.getElders();
    elders.forEach((el) => {
      el.medications = (el.medications || []).filter((m) => m.id !== id);
    });
    setStored(STORAGE_ELDERS_KEY, elders);
    return true;
  },

  async getTodayDoses(elderId = null) {
    const meds = await this.getMedications(elderId);
    const key = `medione_doses_${elderId || 'default'}`;
    let doses = getStored(key, null);
    if (!doses || doses.length === 0) {
      doses = generateTodayDoses(meds);
      if (doses.length >= 2) {
        doses[0].status = 'TAKEN';
        doses[0].loggedAt = new Date().toISOString();
      }
      setStored(key, doses);
    }
    return doses;
  },

  async recordDoseStatus(doseId, status, note = '', elderId = null) {
    const key = `medione_doses_${elderId || 'default'}`;
    const doses = await this.getTodayDoses(elderId);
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

    setStored(key, updated);

    // If taken, decrement stock
    if (status === 'TAKEN' && updatedDose) {
      const elders = await this.getElders();
      elders.forEach((el) => {
        el.medications = (el.medications || []).map((m) => {
          if (m.id === updatedDose.medicationId && m.quantityRemaining > 0) {
            return { ...m, quantityRemaining: m.quantityRemaining - 1 };
          }
          return m;
        });
      });
      setStored(STORAGE_ELDERS_KEY, elders);
    }

    return updatedDose;
  },

  async refillMedication(medicationId, addedQuantity = 30) {
    const elders = await this.getElders();
    elders.forEach((el) => {
      el.medications = (el.medications || []).map((m) => {
        if (m.id === medicationId) {
          return { ...m, quantityRemaining: (m.quantityRemaining || 0) + addedQuantity };
        }
        return m;
      });
    });
    setStored(STORAGE_ELDERS_KEY, elders);
    return true;
  },

  async getAdherenceHistory() {
    const history = getStored(STORAGE_HISTORY_KEY, null);
    if (history && history.length > 0) return history;

    const seed = [
      { id: 'h-1', medicationName: 'Metformin', strength: '500 mg', time: '08:00', status: 'TAKEN', date: new Date().toISOString(), note: 'With breakfast' },
      { id: 'h-2', medicationName: 'Lisinopril', strength: '10 mg', time: '08:00', status: 'TAKEN', date: new Date().toISOString(), note: '' },
      { id: 'h-3', medicationName: 'Atorvastatin', strength: '20 mg', time: '20:00', status: 'TAKEN', date: new Date(Date.now() - 86400000).toISOString(), note: '' },
      { id: 'h-4', medicationName: 'Calcium + D3', strength: '500 mg', time: '13:00', status: 'SKIPPED', date: new Date(Date.now() - 86400000).toISOString(), note: 'Family lunch' },
      { id: 'h-5', medicationName: 'Metformin', strength: '500 mg', time: '08:00', status: 'TAKEN', date: new Date(Date.now() - 86400000).toISOString(), note: '' },
      { id: 'h-6', medicationName: 'Amlodipine', strength: '5 mg', time: '09:00', status: 'TAKEN', date: new Date(Date.now() - 172800000).toISOString(), note: '' },
    ];
    setStored(STORAGE_HISTORY_KEY, seed);
    return seed;
  },
};
