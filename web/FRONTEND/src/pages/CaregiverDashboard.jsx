import { useState } from 'react';
import {
  UserCheck,
  ShieldCheck,
  HeartPulse,
  AlertTriangle,
  Pill,
  Clock3,
  Plus,
  Phone,
  FileText,
  UserPlus,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { useMedications } from '../context/MedicationContext';
import { useAuth } from '../context/AuthContext';
import { formatTime } from '../utils/formatTime';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';

export default function CaregiverDashboard() {
  const { user } = useAuth();
  const {
    elders,
    selectedElder,
    selectElder,
    addElder,
    todayDoses,
    refillAlerts,
    adherenceStats,
    recordDose,
    refillMedication,
  } = useMedications();

  const [isAddElderModalOpen, setIsAddElderModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Parent');
  const [age, setAge] = useState(76);
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [firstMedName, setFirstMedName] = useState('');
  const [firstMedStrength, setFirstMedStrength] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const handleCreateElder = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide the senior person’s name.');
      return;
    }
    setError('');

    await addElder({
      name: name.trim(),
      relationship,
      age: Number(age) || 75,
      emergencyPhone: emergencyPhone.trim() || '+91 98765 00000',
      firstMedName: firstMedName.trim() || 'Daily Multivitamin',
      firstMedStrength: firstMedStrength.trim() || '1 tablet',
      notes: notes.trim() || 'Monitored routine by caregiver.',
    });

    // Reset and close
    setName('');
    setEmergencyPhone('');
    setFirstMedName('');
    setFirstMedStrength('');
    setNotes('');
    setIsAddElderModalOpen(false);
  };

  return (
    <div className="caregiver-dashboard">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">CAREGIVER MONITORING PORTAL</p>
          <h1>Caregiver Hub</h1>
          <p className="muted-text">
            Oversee adherence, dose schedules, and prescription supplies for your linked seniors.
          </p>
        </div>

        <div className="welcome-actions">
          <Button
            variant="primary"
            icon={UserPlus}
            size="lg"
            onClick={() => setIsAddElderModalOpen(true)}
          >
            Add Senior Person
          </Button>
        </div>
      </section>

      {/* Senior Switcher Bar */}
      <div className="elder-selector-bar">
        <span className="selector-label">Currently Monitoring:</span>
        <div className="elder-pills-list">
          {elders.map((elder) => (
            <button
              key={elder.id}
              type="button"
              className={`elder-pill-btn ${selectedElder?.id === elder.id ? 'active' : ''}`}
              onClick={() => selectElder(elder.id)}
            >
              <UserCheck size={16} />
              <span>{elder.name}</span>
            </button>
          ))}

          <button
            type="button"
            className="add-elder-pill-btn"
            onClick={() => setIsAddElderModalOpen(true)}
            title="Link and monitor another senior"
          >
            <Plus size={15} />
            <span>Link Another Senior</span>
          </button>
        </div>
      </div>

      {/* Selected Senior Profile Card */}
      {selectedElder && (
        <div className="dashboard-card elder-summary-card">
          <div className="elder-avatar">
            <UserCheck size={32} />
          </div>

          <div className="elder-details">
            <div className="elder-name-row">
              <h3>{selectedElder.name}</h3>
              <span className="relationship-tag">{selectedElder.relationship} ({selectedElder.age} yrs)</span>
              <span className="active-badge">
                <ShieldCheck size={14} /> Linked & Protected
              </span>
            </div>

            <div className="elder-info-row">
              {selectedElder.emergencyPhone && (
                <div className="info-chip">
                  <Phone size={13} />
                  <span>Emergency: {selectedElder.emergencyPhone}</span>
                </div>
              )}
              {selectedElder.notes && (
                <div className="info-chip notes">
                  <FileText size={13} />
                  <span>Notes: {selectedElder.notes}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Metrics for the selected senior */}
      <div className="caregiver-metrics-grid">
        <div className="dashboard-card caregiver-metric">
          <HeartPulse size={24} className="metric-icon adherence" />
          <div>
            <p className="eyebrow">7-DAY ADHERENCE</p>
            <h2>{adherenceStats.rate7Days}%</h2>
            <span className="metric-hint">Routine consistency</span>
          </div>
        </div>

        <div className="dashboard-card caregiver-metric">
          <Clock3 size={24} className="metric-icon doses" />
          <div>
            <p className="eyebrow">TODAY'S DOSES</p>
            <h2>
              {adherenceStats.completedToday} / {adherenceStats.totalToday}
            </h2>
            <span className="metric-hint">
              {adherenceStats.completedToday === adherenceStats.totalToday && adherenceStats.totalToday > 0
                ? 'All complete for today'
                : 'In progress today'}
            </span>
          </div>
        </div>

        <div className="dashboard-card caregiver-metric">
          <AlertTriangle size={24} className="metric-icon refills" />
          <div>
            <p className="eyebrow">REFILL WARNINGS</p>
            <h2>{refillAlerts.length}</h2>
            <span className="metric-hint">
              {refillAlerts.length ? 'Attention needed' : 'All stocks adequate'}
            </span>
          </div>
        </div>
      </div>

      {/* Low Stock Refill Warnings */}
      {refillAlerts.length > 0 && (
        <div className="dashboard-card urgent-caregiver-alert">
          <div className="alert-header">
            <AlertTriangle size={20} className="warning-icon" />
            <div>
              <h4>Prescription Supplies Running Low for {selectedElder?.name}</h4>
              <p className="muted-text">The following medications have reached low levels:</p>
            </div>
          </div>
          <div className="urgent-meds-list">
            {refillAlerts.map((med) => (
              <div key={med.id} className="urgent-med-item">
                <strong>{med.name} ({med.strength})</strong>
                <div className="urgent-right">
                  <span>Only {med.quantityRemaining} pills left</span>
                  <button
                    type="button"
                    className="refill-action-btn"
                    onClick={() => refillMedication(med.id, 30)}
                  >
                    + Refill +30
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Today's Schedule for the selected senior */}
      <section className="dashboard-card caregiver-routine-card">
        <div className="card-heading">
          <div>
            <p className="eyebrow">DAILY ROUTINE</p>
            <h3>Scheduled Medication Events for {selectedElder?.name}</h3>
          </div>
        </div>

        <div className="caregiver-dose-list">
          {todayDoses.length === 0 ? (
            <div className="empty-routine">
              <Calendar size={28} className="muted-icon" />
              <p>No medications scheduled today for this senior.</p>
            </div>
          ) : (
            todayDoses.map((dose) => (
              <div key={dose.id} className={`caregiver-dose-row ${dose.status.toLowerCase()}`}>
                <div className="dose-time-col">
                  <strong>{formatTime(dose.time)}</strong>
                </div>

                <div className="dose-info-col">
                  <strong>{dose.name} {dose.strength}</strong>
                  <p>{dose.instructions}</p>
                </div>

                <div className="dose-status-col">
                  <span className={`status-pill ${dose.status.toLowerCase()}`}>
                    {dose.status}
                  </span>
                  {dose.status === 'PENDING' && (
                    <button
                      type="button"
                      className="quick-take-btn"
                      onClick={() => recordDose(dose.id, 'TAKEN')}
                      title="Mark as taken on behalf of senior"
                    >
                      <CheckCircle2 size={14} /> Log Taken
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Add Senior Modal */}
      <Modal
        isOpen={isAddElderModalOpen}
        onClose={() => setIsAddElderModalOpen(false)}
        title="Link & Monitor Another Senior Person"
      >
        <form className="med-form" onSubmit={handleCreateElder}>
          {error && <div className="form-error-banner">{error}</div>}

          <div className="form-group">
            <label htmlFor="elder-name">Senior's Full Name *</label>
            <input
              id="elder-name"
              type="text"
              placeholder="e.g. Robert Wilson, Grandma Mary"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="elder-rel">Relationship</label>
              <select
                id="elder-rel"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
              >
                <option value="Mother">Mother</option>
                <option value="Father">Father</option>
                <option value="Grandmother">Grandmother</option>
                <option value="Grandfather">Grandfather</option>
                <option value="Spouse">Spouse</option>
                <option value="Relative / Ward">Relative / Ward</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="elder-age">Age</label>
              <input
                id="elder-age"
                type="number"
                min="50"
                max="120"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="elder-phone">Emergency Contact Phone</label>
            <input
              id="elder-phone"
              type="tel"
              placeholder="e.g. +91 98765 43210"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="med-initial">Initial Medication</label>
              <input
                id="med-initial"
                type="text"
                placeholder="e.g. Amlodipine, Vitamin D3"
                value={firstMedName}
                onChange={(e) => setFirstMedName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="med-strength-init">Dosage</label>
              <input
                id="med-strength-init"
                type="text"
                placeholder="e.g. 5 mg, 1 tablet"
                value={firstMedStrength}
                onChange={(e) => setFirstMedStrength(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="elder-notes">Health & Medical Notes</label>
            <textarea
              id="elder-notes"
              rows={2}
              placeholder="e.g. Cardiac history, needs reminder calls before dinner"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setIsAddElderModalOpen(false)}
            >
              Cancel
            </button>
            <Button type="submit" variant="primary">
              Link & Start Monitoring
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
