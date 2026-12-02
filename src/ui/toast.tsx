import { useEffect, useState, useSyncExternalStore } from 'react';

/** Small confirmation messages for actions that otherwise finish silently. */
type Toast = { id: number; message: string; action?: { label: string; run: () => void }; leaving?: boolean };

let toasts: Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (next: Toast[]) => {
  toasts = next;
  emit();
};

function dismiss(id: number) {
  set(toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  setTimeout(() => set(toasts.filter((t) => t.id !== id)), 180);
}

export function toast(message: string, action?: Toast['action']) {
  const id = ++seq;
  set([...toasts.slice(-2), { id, message, action }]);
  setTimeout(() => dismiss(id), action ? 5000 : 2800);
}

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="toasts" role="status" aria-live="polite" aria-atomic="false">
      {list.map((t) => (
        <ToastItem key={t.id} t={t} />
      ))}
    </div>
  );
}

function ToastItem({ t }: { t: Toast }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className={`toast${shown && !t.leaving ? ' toast-in' : ''}${t.leaving ? ' toast-out' : ''}`}>
      <span>{t.message}</span>
      {t.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            t.action!.run();
            dismiss(t.id);
          }}
        >
          {t.action.label}
        </button>
      )}
    </div>
  );
}
