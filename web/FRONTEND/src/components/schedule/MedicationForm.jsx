import { useState, useEffect } from 'react';
import { Plus, Trash2, Clock, Calendar } from 'lucide-react';
import Button from '../ui/Button';

const PRESET_TIMES = ['08:00', '13:00', '18:00', '20:00'];

export default function MedicationForm({ initialData = null, onSubmit, onCancel }) {
  const [name, setName] = useState('');
  const [strength, setStrength] = useState('');
  const [instructions, setInstructions] = useState('');
  const [quantityRemaining, setQuantityRemaining] = useState(30);
  const [refillThreshold, setRefillThreshold] = useState(7);
  const [times, setTimes] = useState(['08:00']);
  const [newTime, setNewTime] = useState('12:00');
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialData) {
      setName(initialData.name || '');
      setStrength(initialData.strength || '');
      setInstructions(initialData.instructions || '');
      setQuantityRemaining(initialData.quantityRemaining ?? 30);
      setRefillThreshold(initialData.refillThreshold ?? 7);
      setTimes(initialData.times?.length ? initialData.times : ['08:00']);
    }
  }, [initialData]);

  const handleAddTime = (timeToAdd) => {
    if (!timeToAdd) return;
    if (!times.includes(timeToAdd)) {
      setTimes([...times, timeToAdd].sort());
    }
  };

  const handleRemoveTime = (timeToRemove) => {
    if (times.length <= 1) {
      setError('At least one dose time is required.');
      return;
    }
    setError('');
    setTimes(times.filter((t) => t !== timeToRemove));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter the medicine name.');
      return;
    }
    if (times.length === 0) {
      setError('Please add at least one scheduled dose time.');
      return;
    }
    setError('');

    onSubmit({
      name: name.trim(),
      strength: strength.trim(),
      instructions: instructions.trim() || 'Take as prescribed by doctor',
      quantityRemaining: Number(quantityRemaining) || 0,
      refillThreshold: Number(refillThreshold) || 7,
      times,
      days: ['EVERY_DAY'],
    });
  };

  return (
    <form className="med-form" onSubmit={handleSubmit}>
      {error && <div className="form-error-banner">{error}</div>}

      <div className="form-group">
        <label htmlFor="med-name">Medicine Name *</label>
        <input
          id="med-name"
          type="text"
          placeholder="e.g. Metformin, Lisinopril"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>

      <div className="form-row">
        <div className="form-group">
          <label htmlFor="med-strength">Strength / Dosage</label>
          <input
            id="med-strength"
            type="text"
            placeholder="e.g. 500 mg, 1 tablet"
            value={strength}
            onChange={(e) => setStrength(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label htmlFor="med-quantity">Pills Available (Stock)</label>
          <input
            id="med-quantity"
            type="number"
            min="0"
            value={quantityRemaining}
            onChange={(e) => setQuantityRemaining(e.target.value)}
          />
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="med-instructions">Instructions for Senior</label>
        <textarea
          id="med-instructions"
          rows={2}
          placeholder="e.g. Take 1 tablet with or right after breakfast with water"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label>Scheduled Dose Times *</label>
        <div className="preset-times-bar">
          <span className="preset-label">Quick add:</span>
          {PRESET_TIMES.map((pt) => (
            <button
              key={pt}
              type="button"
              className={`preset-pill ${times.includes(pt) ? 'selected' : ''}`}
              onClick={() => handleAddTime(pt)}
            >
              {pt === '08:00' ? 'Morning 8 AM' : pt === '13:00' ? 'Afternoon 1 PM' : pt === '18:00' ? 'Evening 6 PM' : 'Night 8 PM'}
            </button>
          ))}
        </div>

        <div className="selected-times-list">
          {times.map((t) => (
            <div key={t} className="time-badge">
              <Clock size={14} />
              <span>{t}</span>
              <button
                type="button"
                onClick={() => handleRemoveTime(t)}
                className="remove-time-btn"
                title="Remove time"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>

        <div className="custom-time-row">
          <input
            type="time"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
          />
          <button
            type="button"
            className="secondary-button"
            onClick={() => handleAddTime(newTime)}
          >
            <Plus size={16} /> Add Time
          </button>
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="med-threshold">Refill Alert Threshold</label>
        <p className="field-hint">Warn me when remaining pills fall to or below this number:</p>
        <input
          id="med-threshold"
          type="number"
          min="1"
          max="100"
          value={refillThreshold}
          onChange={(e) => setRefillThreshold(e.target.value)}
        />
      </div>

      <div className="form-actions">
        {onCancel && (
          <button type="button" className="secondary-button" onClick={onCancel}>
            Cancel
          </button>
        )}
        <Button type="submit" variant="primary">
          {initialData ? 'Save Changes' : 'Add Medication'}
        </Button>
      </div>
    </form>
  );
}
