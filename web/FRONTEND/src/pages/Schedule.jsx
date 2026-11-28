import { useState } from 'react';
import { Plus, Search, Pill, ShieldAlert, Sparkles, Filter } from 'lucide-react';
import { useMedications } from '../context/MedicationContext';
import MedicationCard from '../components/schedule/MedicationCard';
import MedicationForm from '../components/schedule/MedicationForm';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';

export default function Schedule() {
  const { medications, addMedication, updateMedication, deleteMedication, refillMedication, loading } =
    useMedications();

  const [search, setSearch] = useState('');
  const [filterLowStock, setFilterLowStock] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMedication, setEditingMedication] = useState(null);

  const filteredMeds = medications.filter((m) => {
    const matchesSearch =
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.strength && m.strength.toLowerCase().includes(search.toLowerCase())) ||
      (m.instructions && m.instructions.toLowerCase().includes(search.toLowerCase()));

    const isLow =
      m.quantityRemaining !== null &&
      m.quantityRemaining !== undefined &&
      m.quantityRemaining <= (m.refillThreshold || 7);

    return matchesSearch && (!filterLowStock || isLow);
  });

  const handleOpenAdd = () => {
    setEditingMedication(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (med) => {
    setEditingMedication(med);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (formData) => {
    if (editingMedication) {
      await updateMedication(editingMedication.id, formData);
    } else {
      await addMedication(formData);
    }
    setIsModalOpen(false);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to remove this medication from your active routine?')) {
      await deleteMedication(id);
    }
  };

  const handleRefill = async (id) => {
    await refillMedication(id, 30);
  };

  return (
    <div className="schedule-page">
      <section className="welcome-section">
        <div>
          <p className="eyebrow">MEDICATION ROUTINE</p>
          <h1>Your Medications</h1>
          <p className="muted-text">
            Add, review, and organize all active prescriptions and scheduled dose times.
          </p>
        </div>
        <div className="welcome-actions">
          <Button variant="primary" icon={Plus} onClick={handleOpenAdd} size="lg">
            Add Medicine
          </Button>
        </div>
      </section>

      {/* Senior Safety Banner */}
      <div className="safety-alert-banner">
        <ShieldAlert size={20} className="safety-icon" />
        <div className="safety-text">
          <strong>Medical Safety Guideline:</strong> Only take medications according to your verified doctor or pharmacist label. Never change dose timings without professional consultation.
        </div>
      </div>

      {/* Search and Filter Bar */}
      <div className="meds-toolbar">
        <div className="search-input-wrapper">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Search by medicine name or strength..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <button
          type="button"
          className={`filter-toggle-btn ${filterLowStock ? 'active' : ''}`}
          onClick={() => setFilterLowStock(!filterLowStock)}
        >
          <Filter size={16} />
          <span>Low Stock Only</span>
        </button>
      </div>

      {/* Medication List */}
      <div className="medications-grid">
        {loading ? (
          <div className="loading-state">Loading your medications...</div>
        ) : filteredMeds.length === 0 ? (
          <div className="empty-meds-card">
            <Pill size={36} className="empty-icon" />
            <h3>No medications found</h3>
            <p className="muted-text">
              {search || filterLowStock
                ? 'Try clearing your search or filter.'
                : 'Click "Add Medicine" above to set up your first medication routine.'}
            </p>
            {!search && !filterLowStock && (
              <Button variant="primary" icon={Plus} onClick={handleOpenAdd} style={{ marginTop: '14px' }}>
                Add First Medicine
              </Button>
            )}
          </div>
        ) : (
          filteredMeds.map((med) => (
            <MedicationCard
              key={med.id}
              medication={med}
              onEdit={handleOpenEdit}
              onDelete={handleDelete}
              onRefill={handleRefill}
            />
          ))
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingMedication ? 'Edit Medication' : 'Add New Medication'}
      >
        <MedicationForm
          initialData={editingMedication}
          onSubmit={handleFormSubmit}
          onCancel={() => setIsModalOpen(false)}
        />
      </Modal>
    </div>
  );
}
