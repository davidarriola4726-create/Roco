import { useRoco } from '../context/RocoContext';
import { formatDateES, todayISO } from '../utils/format';
import { RocoHeaderBanner } from './RocoHeaderBanner';

interface PrintHeaderProps {
  title: string;
  subtitle?: string;
}

/**
 * Clean header visible exclusively in printed documents (@media print).
 */
export function PrintHeader({ title, subtitle }: PrintHeaderProps) {
  const { dataset } = useRoco();
  return (
    <div className="print-only mb-5 space-y-3">
      <RocoHeaderBanner compact rounded />
      <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-900">
        <div>
          <p className="text-sm font-bold text-slate-900">
            {dataset.settings.companyName || 'Distribuidora ROCO'}
          </p>
          <p className="text-[11px] text-slate-600">
            NIT/ID: {dataset.settings.companyTaxId} · Tel: {dataset.settings.companyPhone}
          </p>
          <p className="text-[11px] text-slate-600">{dataset.settings.companyAddress}</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-slate-900">{title}</p>
          {subtitle && <p className="text-xs text-slate-600">{subtitle}</p>}
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Impreso: {formatDateES(todayISO())} · Moneda: Quetzales (GTQ)
          </p>
        </div>
      </div>
    </div>
  );
}
