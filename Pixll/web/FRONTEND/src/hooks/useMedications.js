import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { medicationService as svc } from '../services/medicationService';
import { newKey, queueAction } from '../services/offline';
import { syncReminders } from '../services/native/notifications';
import { addDaysIso } from '../utils/formatDate';

export function useElderId() {
  const { user } = useAuth();
  return user?.role === 'ELDER' ? user.id : null;
}

export function useDashboard() {
  const elderId = useElderId();
  return useQuery({
    queryKey: ['dashboard', elderId],
    queryFn: () => svc.dashboard(elderId),
    enabled: Boolean(elderId),
    refetchInterval: 60_000,
  });
}

export function useMedicationList(filters) {
  const elderId = useElderId();
  return useQuery({
    queryKey: ['medications', elderId, filters],
    queryFn: () => svc.list(elderId, filters),
    enabled: Boolean(elderId),
  });
}

export function useMedication(id) {
  const elderId = useElderId();
  return useQuery({
    queryKey: ['medication', elderId, id],
    queryFn: () => svc.get(elderId, id),
    enabled: Boolean(elderId && id),
  });
}

export function useHistory(filters) {
  const elderId = useElderId();
  return useQuery({
    queryKey: ['history', elderId, filters],
    queryFn: () => svc.history(elderId, filters),
    enabled: Boolean(elderId),
  });
}

export function useAdherence(days) {
  const elderId = useElderId();
  return useQuery({
    queryKey: ['adherence', elderId, days],
    queryFn: () => svc.adherence(elderId, days),
    enabled: Boolean(elderId),
  });
}

// Re-plans phone reminders for today and tomorrow from the server's doses.
export async function refreshReminders(elderId, today) {
  if (!elderId || !today) return;
  try {
    const [a, b] = await Promise.all([svc.doses(elderId, today), svc.doses(elderId, addDaysIso(today, 1))]);
    await syncReminders([...a.doses, ...b.doses]);
  } catch {
    // offline: keep whatever reminders are already scheduled
  }
}

export function useRefreshEverything() {
  const queryClient = useQueryClient();
  const elderId = useElderId();
  return async () => {
    await queryClient.invalidateQueries();
    const dash = queryClient.getQueryData(['dashboard', elderId]);
    refreshReminders(elderId, dash?.date);
  };
}

// Marks a dose. Updates the screen straight away; if the phone is offline the
// tap is queued and sent when the connection comes back.
export function useLogDose() {
  const queryClient = useQueryClient();
  const elderId = useElderId();

  return useMutation({
    mutationFn: async ({ dose, status, source = 'app' }) => {
      const body = { status, source, idempotencyKey: newKey(), loggedAt: new Date().toISOString() };
      try {
        return await svc.logDose(elderId, dose.id, body);
      } catch (error) {
        if (!error.offline) throw error;
        await queueAction({ ...body, medicationId: dose.medicationId, scheduledForUtc: dose.scheduledForUtc });
        return { ...dose, status, queued: true };
      }
    },
    onMutate: async ({ dose, status }) => {
      const key = ['dashboard', elderId];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      if (previous) {
        const doses = previous.doses.map((d) => (d.id === dose.id ? { ...d, status } : d));
        const count = (s) => doses.filter((d) => d.status === s).length;
        const nextDose = doses.find((d) => d.status === 'PENDING' && d.id !== dose.id) ?? null;
        queryClient.setQueryData(key, {
          ...previous,
          doses,
          nextDose: status === 'PENDING' ? previous.nextDose ?? { ...dose, status } : nextDose,
          progress: {
            ...previous.progress,
            taken: count('TAKEN'),
            skipped: count('SKIPPED'),
            missed: count('MISSED'),
            remaining: count('PENDING'),
          },
        });
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(['dashboard', elderId], context.previous);
    },
    onSuccess: (result) => {
      if (result?.queued) return;
      queryClient.invalidateQueries({ queryKey: ['dashboard', elderId] });
      queryClient.invalidateQueries({ queryKey: ['medications', elderId] });
      queryClient.invalidateQueries({ queryKey: ['history', elderId] });
      const dash = queryClient.getQueryData(['dashboard', elderId]);
      refreshReminders(elderId, dash?.date);
    },
  });
}
