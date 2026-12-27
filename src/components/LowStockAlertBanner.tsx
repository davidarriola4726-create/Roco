import { AlertTriangle, Volume2, VolumeX, ArrowRight } from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { AppSection } from '../types/roco';
import { formatNumber } from '../utils/format';

interface LowStockAlertBannerProps {
  onNavigate: (section: AppSection) => void;
}

export function LowStockAlertBanner({ onNavigate }: LowStockAlertBannerProps) {
  const { lowStockProducts, soundMuted, setSoundMuted, testAlertSound, isAdmin } = useRoco();

  if (lowStockProducts.length === 0) return null;

  return (
    <div
      role="alert"
      className="no-print critical-alert-banner bg-red-600 text-white rounded-xl px-5 py-4 border border-red-700 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <div className="p-2 rounded-lg bg-red-700/90 shrink-0 mt-0.5 lg:mt-0">
          <AlertTriangle className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-tight">
            Alerta de stock crítico: {lowStockProducts.length}{' '}
            {lowStockProducts.length === 1 ? 'producto' : 'productos'} en mínimo (≤ 500 unidades)
          </p>
          <p className="text-xs text-red-100 mt-0.5 leading-relaxed">
            Reponer pronto:{' '}
            {lowStockProducts.map((p, idx) => (
              <span key={p.id}>
                <strong className="font-semibold text-white">{p.name}</strong>{' '}
                <span className="font-mono tabular-nums">({formatNumber(p.stock)} u.)</span>
                {idx < lowStockProducts.length - 1 ? ' · ' : ''}
              </span>
            ))}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
        <button
          type="button"
          onClick={testAlertSound}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-red-700 hover:bg-red-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          title="Reproducir sonido de aviso"
        >
          <Volume2 className="w-3.5 h-3.5" />
          Probar sonido
        </button>
        <button
          type="button"
          onClick={() => setSoundMuted(!soundMuted)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-red-700 hover:bg-red-800 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          title={soundMuted ? 'Activar sonido automático' : 'Silenciar alertas'}
        >
          {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          {soundMuted ? 'Silenciado' : 'Audio activo'}
        </button>
        <button
          type="button"
          onClick={() => onNavigate(isAdmin ? 'ingresos' : 'inventario')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {isAdmin ? 'Reponer stock' : 'Ver inventario'}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
