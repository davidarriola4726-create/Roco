import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
}

interface PendingConfirm extends ConfirmOptions {
  onConfirm: () => void;
}

const ConfirmContext = createContext<((opts: ConfirmOptions, onConfirm: () => void) => void) | null>(
  null
);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const requestConfirm = useCallback((opts: ConfirmOptions, onConfirm: () => void) => {
    setPending({ ...opts, onConfirm });
  }, []);

  const handleConfirm = () => {
    if (!pending) return;
    const action = pending.onConfirm;
    setPending(null);
    action();
  };

  return (
    <ConfirmContext.Provider value={requestConfirm}>
      {children}
      {pending && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm shadow-xl">
            <div className="flex items-start justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                {pending.tone !== 'primary' && (
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <h2 className="text-sm font-bold text-slate-900">{pending.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPending(null)}
                aria-label="Cerrar"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="px-5 py-4 text-sm text-slate-600 leading-relaxed">{pending.message}</p>
            <div className="flex items-center justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100 rounded-b-xl">
              <button
                type="button"
                onClick={() => setPending(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className={`px-3.5 py-1.5 text-xs font-semibold text-white rounded-lg ${
                  pending.tone === 'primary'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {pending.confirmLabel || 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm debe usarse dentro de ConfirmProvider');
  return ctx;
}
