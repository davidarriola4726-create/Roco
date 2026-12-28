import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Download,
  Eye,
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { useConfirm } from '../components/ConfirmModal';
import { PrintHeader } from '../components/PrintHeader';
import { RocoHeaderBanner } from '../components/RocoHeaderBanner';
import { usePrintModal } from '../hooks/usePrintModal';
import { DiscountType, Invoice, PaymentMethod } from '../types/roco';
import { downloadInvoicePdf } from '../utils/invoicePdf';
import {
  computeLineDiscount,
  formatCorrelative,
  formatCurrency,
  formatDateES,
  formatDiscount,
  round2,
  todayISO,
} from '../utils/format';

interface DraftInvoiceItem {
  productId: string;
  sku: string;
  description: string;
  quantity: string;
  costPrice: string;
  unitPrice: string;
  discountType: DiscountType;
  discountValue: string;
}

export function FacturacionView() {
  const { dataset, isAdmin, activeRouteId, addInvoice, updateInvoiceStatus, deleteInvoice } =
    useRoco();
  const confirm = useConfirm();
  const sym = dataset.settings.currencySymbol;
  const isRouteLocked = activeRouteId !== null;
  const nextNumber = formatCorrelative(
    dataset.settings.invoicePrefix,
    dataset.settings.nextInvoiceCorrelative
  );

  // Form state
  const [date, setDate] = useState(todayISO());
  const [routeId, setRouteId] = useState<number>(activeRouteId ?? 1);

  useEffect(() => {
    if (activeRouteId !== null) {
      setRouteId(activeRouteId);
    }
  }, [activeRouteId]);
  const [customerName, setCustomerName] = useState('');
  const [customerTaxId, setCustomerTaxId] = useState('CF');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [taxRate, setTaxRate] = useState(String(dataset.settings.defaultTaxRate || 0));
  const [discount, setDiscount] = useState('0');
  const [saleType, setSaleType] = useState<'contado' | 'credito'>('contado');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [deductStock, setDeductStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DraftInvoiceItem[]>([
    {
      productId: dataset.products[0]?.id || '',
      sku: dataset.products[0]?.sku || '',
      description: dataset.products[0]?.name || '',
      quantity: '10',
      costPrice: String(dataset.products[0]?.costPrice ?? 0),
      unitPrice: String(dataset.products[0]?.salePrice ?? 0),
      discountType: dataset.products[0]?.discountType === 'monto' ? 'monto' : 'porcentaje',
      discountValue: String(dataset.products[0]?.discountValue ?? 0),
    },
  ]);
  const [formError, setFormError] = useState('');

  // List filter & preview modal
  const [query, setQuery] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  usePrintModal(Boolean(previewInvoice));

  const updateItem = (idx: number, patch: Partial<DraftInvoiceItem>) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (patch.productId) {
          const p = dataset.products.find((prod) => prod.id === patch.productId);
          if (p) {
            next.sku = p.sku;
            next.description = p.name;
            next.costPrice = String(p.costPrice);
            next.unitPrice = String(p.salePrice);
            next.discountType = p.discountType === 'monto' ? 'monto' : 'porcentaje';
            next.discountValue = String(p.discountValue ?? 0);
          }
        }
        return next;
      })
    );
  };

  const addItemLine = () => {
    const first = dataset.products[0];
    setItems((prev) => [
      ...prev,
      {
        productId: first?.id || '',
        sku: first?.sku || '',
        description: first?.name || '',
        quantity: '1',
        costPrice: String(first?.costPrice ?? 0),
        unitPrice: String(first?.salePrice ?? 0),
        discountType: first?.discountType === 'monto' ? 'monto' : 'porcentaje',
        discountValue: String(first?.discountValue ?? 0),
      },
    ]);
  };

  const lineDiscountsTotal = round2(
    items.reduce(
      (acc, i) =>
        acc +
        computeLineDiscount(
          Number(i.unitPrice) || 0,
          Number(i.quantity) || 0,
          i.discountType,
          Number(i.discountValue) || 0
        ),
      0
    )
  );
  const subtotal = round2(
    items.reduce((acc, i) => {
      const gross = (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0);
      const disc = computeLineDiscount(
        Number(i.unitPrice) || 0,
        Number(i.quantity) || 0,
        i.discountType,
        Number(i.discountValue) || 0
      );
      return acc + Math.max(0, gross - disc);
    }, 0)
  );
  const discVal = round2(Math.min(subtotal, Math.max(0, Number(discount) || 0)));
  const taxPct = Math.max(0, Math.min(30, Number(taxRate) || 0));
  const taxVal = round2((subtotal - discVal) * (taxPct / 100));
  const grandTotal = round2(subtotal - discVal + taxVal);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = addInvoice({
      date,
      routeId,
      customerName,
      customerTaxId,
      customerPhone,
      customerAddress,
      items: items.map((i) => ({
        productId: i.productId,
        sku: i.sku,
        description: i.description,
        quantity: Number(i.quantity),
        costPrice: Number(i.costPrice) || 0,
        unitPrice: Number(i.unitPrice),
        discountType: i.discountType,
        discountValue: Number(i.discountValue) || 0,
      })),
      taxRate: Number(taxRate),
      discount: Number(discount),
      saleType,
      paymentMethod: saleType === 'contado' ? paymentMethod : undefined,
      deductStock,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'No se pudo emitir la factura.');
      return;
    }
    setCustomerName('');
    setCustomerTaxId('CF');
    setCustomerPhone('');
    setCustomerAddress('');
    setDiscount('0');
    setNotes('');
  };

  const filteredInvoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.invoices.filter((inv) => {
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerTaxId.toLowerCase().includes(q) ||
        inv.routeName.toLowerCase().includes(q)
      );
    });
  }, [dataset.invoices, query]);

  const handlePrint = (inv: Invoice) => {
    setPreviewInvoice(inv);
    window.setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className="space-y-7">
      <PrintHeader
        title="Listado de facturas emitidas"
        subtitle={`${filteredInvoices.length} facturas · Próximo correlativo: ${nextNumber}`}
      />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Sistema de facturación
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Emisión en quetzales (GTQ) con correlativo automático, impresión directa y descarga en
            PDF.
          </p>
        </div>
        <div className="no-print flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-1.5 text-right shrink-0">
            <p className="text-[11px] text-slate-500">Próximo correlativo</p>
            <p className="font-mono text-sm font-bold text-blue-700">{nextNumber}</p>
          </div>
        </div>
      </div>

      {/* Create invoice form (Admin & Vendedor) */}
      <form
        onSubmit={handleSubmit}
        className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            Emitir factura {nextNumber}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="xl:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre del cliente
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Razón social o nombre completo"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">NIT / ID Fiscal</label>
            <input
              type="text"
              value={customerTaxId}
              onChange={(e) => setCustomerTaxId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Opcional"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="xl:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Dirección</label>
            <input
              type="text"
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="Dirección de entrega o fiscal"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ruta {isRouteLocked ? '(asignada)' : ''}
            </label>
            <select
              value={routeId}
              onChange={(e) => setRouteId(Number(e.target.value))}
              disabled={isRouteLocked}
              className={`w-full px-3 py-2 text-sm border border-slate-300 rounded-lg ${
                isRouteLocked ? 'bg-slate-100 text-slate-700 cursor-not-allowed' : 'bg-white'
              }`}
            >
              {dataset.settings.routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — {r.zone}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Invoice lines */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Detalle de productos</span>
            <button
              type="button"
              onClick={addItemLine}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar producto
            </button>
          </div>

          <div className="space-y-2">
            <div className="hidden md:grid md:grid-cols-12 gap-2 px-3 text-[11px] font-semibold text-slate-500">
              <span className="md:col-span-3">Producto</span>
              <span className="md:col-span-1 text-right">Cant.</span>
              <span className="md:col-span-2 text-right">Precio de Costo</span>
              <span className="md:col-span-2 text-right">Precio de Venta</span>
              <span className="md:col-span-2 text-right">Descuento (%/{sym})</span>
              <span className="md:col-span-2 text-right">Subtotal</span>
            </div>
            {items.map((item, idx) => {
              const lineGross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
              const lineDisc = computeLineDiscount(
                Number(item.unitPrice) || 0,
                Number(item.quantity) || 0,
                item.discountType,
                Number(item.discountValue) || 0
              );
              const lineSub = round2(Math.max(0, lineGross - lineDisc));
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-3 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <div className="md:col-span-3">
                    <select
                      value={item.productId}
                      onChange={(e) => updateItem(idx, { productId: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {dataset.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {p.name} (Stock: {p.stock})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                      aria-label="Cantidad"
                      className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums text-right"
                      required
                    />
                  </div>
                  <div className="md:col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.costPrice}
                      onChange={(e) => updateItem(idx, { costPrice: e.target.value })}
                      aria-label="Precio de Costo"
                      className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums text-right text-slate-700"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(e) => updateItem(idx, { unitPrice: e.target.value })}
                      aria-label="Precio de Venta"
                      className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums text-right"
                      required
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1">
                    <select
                      value={item.discountType}
                      onChange={(e) =>
                        updateItem(idx, { discountType: e.target.value as DiscountType })
                      }
                      aria-label="Tipo de descuento"
                      className="px-1.5 py-2 text-xs border border-slate-300 rounded-lg bg-white shrink-0"
                    >
                      <option value="porcentaje">%</option>
                      <option value="monto">{sym}</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      max={item.discountType === 'porcentaje' ? 100 : undefined}
                      step="0.01"
                      value={item.discountValue}
                      onChange={(e) => updateItem(idx, { discountValue: e.target.value })}
                      aria-label="Descuento"
                      className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums text-right"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center justify-end gap-2">
                    <div className="text-right">
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 block">
                        {formatCurrency(lineSub, sym)}
                      </span>
                      {lineDisc > 0 && (
                        <span className="text-[10px] font-mono text-blue-700 block">
                          −{formatCurrency(lineDisc, sym)}
                        </span>
                      )}
                    </div>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Totals & Payment terms */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-slate-100">
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Condición</label>
                <select
                  value={saleType}
                  onChange={(e) => setSaleType(e.target.value as 'contado' | 'credito')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="contado">Contado</option>
                  <option value="credito">Crédito (15 días)</option>
                </select>
              </div>
              {saleType === 'contado' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pago</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="efectivo">Efectivo</option>
                    <option value="transaccion">Transacción</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Impuesto %</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Descuento ({sym})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Observaciones</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notas impresas en la factura"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Descontar automáticamente estas unidades del inventario general
            </label>
          </div>

          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4">
            <div className="space-y-1.5 text-sm">
              {lineDiscountsTotal > 0 && (
                <div className="flex justify-between text-blue-700 text-xs">
                  <span>Desc. en productos</span>
                  <span className="font-mono tabular-nums">
                    −{formatCurrency(lineDiscountsTotal, sym)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(subtotal, sym)}</span>
              </div>
              {discVal > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Descuento adicional</span>
                  <span className="font-mono tabular-nums">−{formatCurrency(discVal, sym)}</span>
                </div>
              )}
              {taxVal > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Impuesto ({taxPct}%)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(taxVal, sym)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                <span className="font-bold text-slate-900">Total factura</span>
                <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                  {formatCurrency(grandTotal, sym)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              Generar factura {nextNumber}
            </button>
          </div>
        </div>

        {formError && <p className="text-xs text-red-600 font-medium">{formError}</p>}
      </form>

      {/* Issued Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Facturas emitidas ({filteredInvoices.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar FAC-, cliente, NIT..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="text-left font-semibold px-5 py-3">N.º Factura</th>
                <th className="text-left font-semibold px-4 py-3">Fecha</th>
                <th className="text-left font-semibold px-4 py-3">Cliente</th>
                <th className="text-left font-semibold px-4 py-3">Ruta</th>
                <th className="text-right font-semibold px-4 py-3">Total</th>
                <th className="text-left font-semibold px-4 py-3">Estado</th>
                <th className="text-right font-semibold px-5 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    No se encontraron facturas.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateES(inv.date)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{inv.customerName}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        NIT: {inv.customerTaxId || 'CF'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{inv.routeName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatCurrency(inv.total, sym)}
                      {(() => {
                        const lineDisc = inv.items.reduce(
                          (acc, it) => acc + (it.discountAmount || 0),
                          0
                        );
                        const totalDisc = round2(lineDisc + (inv.discount || 0));
                        return totalDisc > 0 ? (
                          <span className="block text-[10px] font-normal text-blue-700">
                            Desc: −{formatCurrency(totalDisc, sym)}
                          </span>
                        ) : null;
                      })()}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          inv.status === 'pagada'
                            ? 'text-emerald-700 font-semibold'
                            : inv.status === 'anulada'
                              ? 'text-red-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                        }
                      >
                        {inv.status === 'pagada'
                          ? 'Pagada'
                          : inv.status === 'anulada'
                            ? 'Anulada'
                            : 'Emitida (Crédito)'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(inv)}
                          title="Ver factura"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint(inv)}
                          title="Imprimir factura"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoicePdf(inv, dataset.settings)}
                          title="Descargar PDF"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {isAdmin && inv.status !== 'anulada' && (
                          <button
                            type="button"
                            onClick={() => {
                              confirm(
                                {
                                  title: 'Anular factura',
                                  message: `¿Anular la factura ${inv.invoiceNumber}?`,
                                  confirmLabel: 'Anular',
                                },
                                () => updateInvoiceStatus(inv.id, 'anulada')
                              );
                            }}
                            title="Anular factura"
                            className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-md"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              confirm(
                                {
                                  title: 'Eliminar factura',
                                  message: `¿Eliminar permanentemente la factura ${inv.invoiceNumber}?`,
                                  confirmLabel: 'Eliminar',
                                },
                                () => deleteInvoice(inv.id)
                              );
                            }}
                            title="Eliminar factura"
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Invoice Preview Modal */}
      {previewInvoice && (
        <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl print-sheet my-auto">
            <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900 font-mono">
                {previewInvoice.invoiceNumber}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(previewInvoice, dataset.settings)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="space-y-3">
                <RocoHeaderBanner compact rounded />
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-3 border-b-2 border-slate-900">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      {dataset.settings.companyName || 'Distribuidora ROCO'}
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      NIT/ID: {dataset.settings.companyTaxId} · Tel: {dataset.settings.companyPhone}
                    </p>
                    <p className="text-[11px] text-slate-600">{dataset.settings.companyAddress}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-xs font-semibold text-slate-500">FACTURA</p>
                    <p className="text-lg font-bold font-mono text-slate-900">
                      {previewInvoice.invoiceNumber}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      Fecha: {formatDateES(previewInvoice.date)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">Cliente: {previewInvoice.customerName}</p>
                  <p className="text-slate-600 font-mono">
                    NIT / ID: {previewInvoice.customerTaxId || 'CF'}
                  </p>
                  {previewInvoice.customerPhone && (
                    <p className="text-slate-600">Tel: {previewInvoice.customerPhone}</p>
                  )}
                  {previewInvoice.customerAddress && (
                    <p className="text-slate-600">{previewInvoice.customerAddress}</p>
                  )}
                </div>
                <div className="sm:text-right space-y-1">
                  <p className="text-slate-700 font-medium">Ruta: {previewInvoice.routeName}</p>
                  <p className="text-slate-600">
                    Condición:{' '}
                    {previewInvoice.saleType === 'credito'
                      ? 'Crédito'
                      : `Contado (${previewInvoice.paymentMethod === 'transaccion' ? 'Transacción' : 'Efectivo'})`}
                  </p>
                  <p className="font-semibold text-slate-800">
                    Estado: {previewInvoice.status.toUpperCase()}
                  </p>
                </div>
              </div>

              <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Código</th>
                    <th className="text-left px-3 py-2 font-semibold">Descripción</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Cant.</th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">P. Costo</th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">P. Venta</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Descuento</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewInvoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-2.5 py-2 font-mono text-xs text-slate-600">{item.sku}</td>
                      <td className="px-2.5 py-2 text-slate-900">{item.description}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatCurrency(
                          item.costPrice ??
                            dataset.products.find((p) => p.id === item.productId)?.costPrice ??
                            0,
                          sym
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCurrency(item.unitPrice, sym)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-xs text-blue-700">
                        {(item.discountValue || 0) > 0 ? (
                          <>
                            {formatDiscount(item.discountValue, item.discountType, sym)}
                            {(item.discountAmount || 0) > 0 && (
                              <span className="block text-[10px] text-slate-500">
                                −{formatCurrency(item.discountAmount || 0, sym)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                        {formatCurrency(item.subtotal, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex flex-col sm:flex-row justify-between gap-4 pt-2">
                <p className="text-xs text-slate-500 max-w-xs">
                  {previewInvoice.notes || 'Documento emitido por SISTEMA ROCO.'}
                </p>
                <div className="w-full sm:w-60 space-y-1.5 text-sm">
                  {(() => {
                    const lineDiscSum = previewInvoice.items.reduce(
                      (acc, it) => acc + (it.discountAmount || 0),
                      0
                    );
                    return lineDiscSum > 0 ? (
                      <div className="flex justify-between text-blue-700 text-xs">
                        <span>Desc. en productos</span>
                        <span className="font-mono tabular-nums">
                          −{formatCurrency(lineDiscSum, sym)}
                        </span>
                      </div>
                    ) : null;
                  })()}
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewInvoice.subtotal, sym)}
                    </span>
                  </div>
                  {previewInvoice.discount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Descuento</span>
                      <span className="font-mono tabular-nums">
                        −{formatCurrency(previewInvoice.discount, sym)}
                      </span>
                    </div>
                  )}
                  {previewInvoice.taxAmount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Impuesto ({previewInvoice.taxRate}%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(previewInvoice.taxAmount, sym)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-900 font-bold text-base text-slate-900">
                    <span>TOTAL</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewInvoice.total, sym)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
