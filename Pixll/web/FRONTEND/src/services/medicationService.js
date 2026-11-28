import { api } from './api';

const base = (elderId) => `/api/elders/${elderId}`;

export const medicationService = {
  dashboard: (elderId) => api.get(`${base(elderId)}/dashboard`),
  doses: (elderId, date) => api.get(`${base(elderId)}/doses${date ? `?date=${date}` : ''}`),
  logDose: (elderId, doseId, body) => api.post(`${base(elderId)}/doses/${doseId}`, body),
  syncDoses: (elderId, actions) => api.post(`${base(elderId)}/doses/sync`, { actions }),

  list: (elderId, { status = 'all', search = '' } = {}) => {
    const params = new URLSearchParams({ status });
    if (search) params.set('search', search);
    return api.get(`${base(elderId)}/medications?${params}`);
  },
  get: (elderId, id) => api.get(`${base(elderId)}/medications/${id}`),
  create: (elderId, body) => api.post(`${base(elderId)}/medications`, body),
  update: (elderId, id, body) => api.patch(`${base(elderId)}/medications/${id}`, body),
  setStatus: (elderId, id, status) => api.patch(`${base(elderId)}/medications/${id}/status`, { status }),
  remove: (elderId, id) => api.delete(`${base(elderId)}/medications/${id}`),
  refill: (elderId, id, quantityAdded) =>
    api.post(`${base(elderId)}/medications/${id}/refill`, { quantityAdded }),

  history: (elderId, { from, to, status } = {}) => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (status) params.set('status', status);
    return api.get(`${base(elderId)}/history?${params}`);
  },
  adherence: (elderId, days = 7) => api.get(`${base(elderId)}/adherence?days=${days}`),

  ask: (elderId, formData) => api.upload(`${base(elderId)}/assistant/chat`, formData),
  checkDraft: (elderId, draftId, entries) => api.post(`${base(elderId)}/drafts/${draftId}/check`, { entries }),
  approveDraft: (elderId, draftId, entries) =>
    api.post(`${base(elderId)}/drafts/${draftId}/approve`, { entries }),
  discardDraft: (elderId, draftId) => api.post(`${base(elderId)}/drafts/${draftId}/discard`),

  // Family access
  family: (elderId) => api.get(`${base(elderId)}/family`),
  createInvite: (elderId) => api.post(`${base(elderId)}/family/invite`),
  removeCaregiver: (elderId, caregiverId) => api.delete(`${base(elderId)}/family/${caregiverId}`),

  caregiverElders: () => api.get('/api/caregiver/elders'),
  linkElder: (code) => api.post('/api/caregiver/link', { code }),
  unlinkElder: (elderId) => api.delete(`/api/caregiver/elders/${elderId}`),
};
