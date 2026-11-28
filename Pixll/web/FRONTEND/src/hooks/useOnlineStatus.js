import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { medicationService as svc } from '../services/medicationService';
import { queuedActions, replaceQueue } from '../services/offline';

// Online/offline state, how many taps are waiting to sync, and the
// replay of those taps once the connection is back.
export default function useOnlineStatus(elderId) {
  const queryClient = useQueryClient();
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [savedAt, setSavedAt] = useState(null);

  const flush = useCallback(async () => {
    if (!elderId || !navigator.onLine) return;
    const queue = await queuedActions();
    if (!queue.length) return;
    try {
      const { results } = await svc.syncDoses(elderId, queue);
      const done = new Set(results.map((r) => r.idempotencyKey));
      await replaceQueue(queue.filter((a) => !done.has(a.idempotencyKey)));
      setPending(0);
      setSavedAt(null);
      queryClient.invalidateQueries();
    } catch {
      // still offline; try again later
    }
  }, [elderId, queryClient]);

  useEffect(() => {
    queuedActions().then((q) => setPending(q.length));
    const goOnline = () => {
      setOnline(true);
      flush();
    };
    const goOffline = () => setOnline(false);
    const onQueue = (e) => setPending(e.detail);
    const onSaved = (e) => setSavedAt(e.detail);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('medione:outbox', onQueue);
    window.addEventListener('medione:showing-saved', onSaved);
    document.addEventListener('visibilitychange', flush);
    flush();
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('medione:outbox', onQueue);
      window.removeEventListener('medione:showing-saved', onSaved);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [flush]);

  return { online, pending, savedAt: online ? null : savedAt, flush };
}
