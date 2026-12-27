import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useRoco } from '../context/RocoContext';

export function ToastStack() {
  const { toasts, dismissToast } = useRoco();
  if (toasts.length === 0) return null;

  return (
    <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const tone =
          toast.type === 'success'
            ? 'bg-white border-emerald-200 text-slate-900'
            : toast.type === 'error'
              ? 'bg-white border-red-300 text-slate-900'
              : toast.type === 'warning'
                ? 'bg-red-600 border-red-700 text-white'
                : 'bg-slate-900 border-slate-800 text-white';

        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : toast.type === 'error' ? (
            <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          ) : toast.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-white shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg border shadow-lg transition-all ${tone}`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-snug">{toast.title}</p>
              {toast.detail && (
                <p
                  className={`text-xs mt-0.5 leading-snug ${
                    toast.type === 'warning' || toast.type === 'info'
                      ? 'text-white/90'
                      : 'text-slate-600'
                  }`}
                >
                  {toast.detail}
                </p>
              )}
            </div>
            <button
              onClick={() => dismissToast(toast.id)}
              aria-label="Cerrar aviso"
              className="opacity-70 hover:opacity-100 transition-opacity shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
