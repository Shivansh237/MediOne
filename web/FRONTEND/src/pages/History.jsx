import { useState } from 'react';
import { Clock, CheckCircle2, SkipForward, Calendar, TrendingUp, Filter } from 'lucide-react';
import { useMedications } from '../context/MedicationContext';
import { formatDate, formatDateTime } from '../utils/formatDate';
import { formatTime } from '../utils/formatTime';

export default function History() {
  const { history, adherenceStats } = useMedications();
  const [filter, setFilter] = useState('ALL'); // ALL | TAKEN | SKIPPED

  const filteredHistory = history.filter((item) => {
    if (filter === 'ALL') return true;
    return item.status === filter;
  });

  return (
    <div className="history-page">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">ADHERENCE TRACKING</p>
          <h1>Dose History & Trends</h1>
          <p className="muted-text">
            Track your medication consistency and review your adherence history.
          </p>
        </div>
      </section>

      {/* Adherence Highlights */}
      <div className="history-stats-grid">
        <div className="dashboard-card stat-card">
          <div className="stat-icon-wrapper success">
            <TrendingUp size={22} />
          </div>
          <div className="stat-info">
            <p className="stat-label">Adherence Rate</p>
            <h2 className="stat-value">{adherenceStats.rate7Days}%</h2>
            <span className="stat-subtext">Past 7 days routine</span>
          </div>
        </div>

        <div className="dashboard-card stat-card">
          <div className="stat-icon-wrapper info">
            <CheckCircle2 size={22} />
          </div>
          <div className="stat-info">
            <p className="stat-label">Doses Taken Today</p>
            <h2 className="stat-value">
              {adherenceStats.completedToday} / {adherenceStats.totalToday}
            </h2>
            <span className="stat-subtext">{adherenceStats.percentToday}% completed</span>
          </div>
        </div>

        <div className="dashboard-card stat-card">
          <div className="stat-icon-wrapper warning">
            <Clock size={22} />
          </div>
          <div className="stat-info">
            <p className="stat-label">Total Logs Tracked</p>
            <h2 className="stat-value">{history.length}</h2>
            <span className="stat-subtext">Dose entries recorded</span>
          </div>
        </div>
      </div>

      {/* History Log */}
      <section className="dashboard-card history-log-card">
        <div className="card-heading">
          <div>
            <p className="eyebrow">ACTIVITY LOG</p>
            <h3>Recent Doses</h3>
          </div>

          <div className="history-filter-pills">
            <button
              type="button"
              className={`filter-pill ${filter === 'ALL' ? 'active' : ''}`}
              onClick={() => setFilter('ALL')}
            >
              All Logs
            </button>
            <button
              type="button"
              className={`filter-pill ${filter === 'TAKEN' ? 'active' : ''}`}
              onClick={() => setFilter('TAKEN')}
            >
              Taken
            </button>
            <button
              type="button"
              className={`filter-pill ${filter === 'SKIPPED' ? 'active' : ''}`}
              onClick={() => setFilter('SKIPPED')}
            >
              Skipped
            </button>
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="empty-history-state">
            <Calendar size={32} className="muted-icon" />
            <p>No dose records found for this filter.</p>
          </div>
        ) : (
          <div className="history-timeline">
            {filteredHistory.map((item) => {
              const isTaken = item.status === 'TAKEN';
              return (
                <div key={item.id} className="history-item">
                  <div className={`history-marker ${isTaken ? 'taken' : 'skipped'}`}>
                    {isTaken ? <CheckCircle2 size={16} /> : <SkipForward size={16} />}
                  </div>

                  <div className="history-body">
                    <div className="history-top-line">
                      <strong className="med-name">{item.medicationName}</strong>
                      {item.strength && (
                        <span className="med-strength-tag">{item.strength}</span>
                      )}
                      <span className={`status-badge ${isTaken ? 'taken' : 'skipped'}`}>
                        {isTaken ? 'Taken' : 'Skipped'}
                      </span>
                    </div>

                    <div className="history-meta">
                      <span>Scheduled: {formatTime(item.time)}</span>
                      <span>•</span>
                      <span>Recorded: {formatDateTime(item.date)}</span>
                    </div>

                    {item.note && <p className="history-note">Note: {item.note}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
