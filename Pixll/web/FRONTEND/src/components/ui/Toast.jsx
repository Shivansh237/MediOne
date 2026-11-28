import { createContext, useCallback, useContext, useRef, useState } from "react";

const ToastContext = createContext(() => {});

// One message at a time at the bottom of the screen. Success messages fade
// after 8 seconds (long enough to press Undo); errors stay until closed.
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);

  const close = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback(
    ({ message, tone = "info", actionLabel, onAction, duration = 8000 }) => {
      clearTimeout(timer.current);
      setToast({ message, tone, actionLabel, onAction });
      if (tone !== "error") timer.current = setTimeout(() => setToast(null), duration);
    },
    []
  );

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.actionLabel && (
            <button
              className="toast-action"
              onClick={() => {
                toast.onAction?.();
                close();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          <button className="toast-close" onClick={close} aria-label="Close message">
            ×
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
