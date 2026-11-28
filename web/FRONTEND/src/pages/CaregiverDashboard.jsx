import { useState } from 'react';
import { UserCheck, ShieldCheck, HeartPulse, AlertTriangle, Pill, Clock3 } from 'lucide-react';
import { useMedications } from '../context/MedicationContext';
import { useAuth } from '../context/AuthContext';
import { formatTime } from '../utils/formatTime';

export default function CaregiverDashboard() {
  const { user } = useAuth();
  const { medications, todayDoses, refillAlerts, adherenceStats } = useMedications();

  return (
    <div className="caregiver-dashboard">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">CAREGIVER PORTAL</p>
          <h1>Caregiver Monitoring Overview</h1>
          <p className="muted-text">
            Oversee your linked family member's medication adherence, dose times, and supply levels.
          </p>
        </div>
      </section>

      {/* Elder Profile Header */}
      <div className="dashboard-card elder-summary-card">
        <div className="elder-avatar">
          <UserCheck size={32} />
        </div>
        <div className="elder-details">
          <div className="elder-name-row">
            <h3>Monitoring: Senior Resident</h3>
            <span className="active-badge">
              <ShieldCheck size={14} /> Linked & Protected
            </span>
          </div>
          <p className="muted-text">
            Active timezone: {user?.timezone || 'Asia/Kolkata'} • Emergency notifications enabled
          </p>
        </div>
      </div>

      {/* Quick Metrics */}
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
            <h2>{adherenceStats.completedToday} / {adherenceStats.totalToday}</h2>
            <span className="metric-hint">Completed so far today</span>
          </div>
        </div>

        <div className="dashboard-card caregiver-metric">
          <AlertTriangle size={24} className="metric-icon refills" />
          <div>
            <p className="eyebrow">REFILL WARNINGS</p>
            <h2>{refillAlerts.length}</h2>
            <span className="metric-hint">{refillAlerts.length ? 'Action needed' : 'All stocks OK'}</span>
          </div>
        </div>
      </div>

      {/* Low Stock Urgent Section */}
      {refillAlerts.length > 0 && (
        <div className="dashboard-card urgent-caregiver-alert">
          <div className="alert-header">
            <AlertTriangle size={20} className="warning-icon" />
            <div>
              <h4>Prescription Supply Needs Attention</h4>
              <p className="muted-text">The following medications have reached low levels:</p>
            </div>
          </div>
          <div className="urgent-meds-list">
            {refillAlerts.map((med) => (
              <div key={med.id} className="urgent-med-item">
                <strong>{med.name} ({med.strength})</strong>
                <span>Only {med.quantityRemaining} pills left</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Today's Routine List for Caregiver */}
      <section className="dashboard-card caregiver-routine-card">
        <div className="card-heading">
          <div>
            <p className="eyebrow">ROUTINE CHECK</p>
            <h3>Today's Scheduled Medication Events</h3>
          </div>
        </div>

        <div className="caregiver-dose-list">
          {todayDoses.map((dose) => (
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
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
