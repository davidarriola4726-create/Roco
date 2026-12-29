import { CreditAccount, CreditStatus, DiscountType } from '../types/roco';

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysFromNowISO(days: number): string {
  return daysAgoISO(-days);
}

export function formatCurrency(amount: number, symbol = 'Q'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol} ${safe.toLocaleString('es-GT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString('es-ES');
}

export function formatDateES(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function formatCorrelative(prefix: string, num: number): string {
  return `${prefix}-${String(num).padStart(6, '0')}`;
}

export function computeCreditStatus(
  totalAmount: number,
  paidAmount: number,
  dueDate: string
): CreditStatus {
  const balance = Math.max(0, round2(totalAmount - paidAmount));
  if (balance <= 0.009) return 'pagado';
  const today = todayISO();
  if (dueDate && dueDate < today) return 'vencido';
  if (paidAmount > 0) return 'parcial';
  return 'pendiente';
}

export function recalculateCredit(credit: CreditAccount): CreditAccount {
  const balance = Math.max(0, round2(credit.totalAmount - credit.paidAmount));
  return {
    ...credit,
    balance,
    status: computeCreditStatus(credit.totalAmount, credit.paidAmount, credit.dueDate),
  };
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(','));
  }

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getCreditStatusLabel(status: CreditStatus): string {
  switch (status) {
    case 'pagado':
      return 'Pagado';
    case 'parcial':
      return 'Abono parcial';
    case 'vencido':
      return 'Vencido';
    default:
      return 'Pendiente';
  }
}

export function getWeekBounds(offsetWeeks = 0): { start: string; end: string; label: string } {
  const now = new Date();
  const day = now.getDay(); // 0 = Sun, 1 = Mon
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday - offsetWeeks * 7);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const toISO = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const start = toISO(monday);
  const end = toISO(sunday);
  return {
    start,
    end,
    label: `${formatDateES(start)} – ${formatDateES(end)}`,
  };
}

export function computeLineDiscount(
  unitPrice: number,
  quantity: number,
  discountType?: DiscountType,
  discountValue?: number
): number {
  const price = Math.max(0, Number(unitPrice) || 0);
  const qty = Math.max(0, Number(quantity) || 0);
  const val = Math.max(0, Number(discountValue) || 0);
  if (val <= 0 || price <= 0 || qty <= 0) return 0;
  const gross = price * qty;
  if (discountType === 'monto') {
    return round2(Math.min(gross, val * qty));
  }
  const pct = Math.min(100, val);
  return round2(gross * (pct / 100));
}

export function computeEffectiveUnitPrice(
  unitPrice: number,
  discountType?: DiscountType,
  discountValue?: number
): number {
  const price = Math.max(0, Number(unitPrice) || 0);
  const disc = computeLineDiscount(price, 1, discountType, discountValue);
  return round2(Math.max(0, price - disc));
}

export function formatDiscount(
  discountValue?: number,
  discountType: DiscountType = 'porcentaje',
  symbol = 'Q'
): string {
  const val = Number(discountValue) || 0;
  if (val <= 0) return '—';
  if (discountType === 'monto') {
    return formatCurrency(val, symbol);
  }
  return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(2).replace(/\.?0+$/, '')}%`;
}

export function normalizeProductKey(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function findMatchingProduct<T extends { sku: string; name: string }>(
  products: T[],
  sku: string,
  name: string
): T | undefined {
  const skuKey = normalizeProductKey(sku);
  if (skuKey) {
    const bySku = products.find((p) => normalizeProductKey(p.sku) === skuKey);
    if (bySku) return bySku;
  }
  const nameKey = normalizeProductKey(name);
  if (nameKey) {
    return products.find((p) => normalizeProductKey(p.name) === nameKey);
  }
  return undefined;
}


