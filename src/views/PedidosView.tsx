import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { useConfirm } from '../components/ConfirmModal';
import { PrintHeader } from '../components/PrintHeader';
import { RocoHeaderBanner } from '../components/RocoHeaderBanner';
import { usePrintModal } from '../hooks/usePrintModal';
import { DiscountType, PaymentMethod, RouteInfo, RouteOrder } from '../types/roco';
import {
  computeLineDiscount,
  formatCurrency,
  formatDateES,
  formatDiscount,
  formatNumber,
  round2,
  todayISO,
} from '../utils/format';

interface DraftLine {
  productId: string;
  quantity: string;
  costPrice: string;
  unitPrice: string;
  discountType: DiscountType;
  discountValue: string;
}

export function PedidosView() {
  const { dataset, isAdmin, activeRouteId, addOrder, updateOrderVendorName, deleteOrder } =
    useRoco();
  const confirm = useConfirm();
  const sym = dataset.settings.currencySymbol;
  const routes = dataset.settings.routes;
  const isRouteLocked = activeRouteId !== null;

  // Order sheet form state
  const [routeId, setRouteId] = useState<number>(activeRouteId ?? 1);
  const [vendorName, setVendorName] = useState<string>(
    routes.find((r) => r.id === (activeRouteId ?? 1))?.driver || ''
  );
  const [customerName, setCustomerName] = useState('');
  const [date, setDate] = useState(todayISO());
  const [saleType, setSaleType] = useState<'contado' | 'credito'>('contado');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [generateInvoice, setGenerateInvoice] = useState(true);
  const [customerTaxId, setCustomerTaxId] = useState('CF');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    {
      productId: dataset.products[0]?.id || '',
      quantity: '20',
      costPrice: String(dataset.products[0]?.costPrice ?? 0),
      unitPrice: String(dataset.products[0]?.salePrice ?? 0),
      discountType: dataset.products[0]?.discountType === 'monto' ? 'monto' : 'porcentaje',
      discountValue: String(dataset.products[0]?.discountValue ?? 0),
    },
  ]);
  const [formError, setFormError] = useState('');

  // Filters
  const [filterRoute, setFilterRoute] = useState<string>('todas');
  const [query, setQuery] = useState('');

  // Admin inline vendor edit for existing order
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [editingVendorText, setEditingVendorText] = useState('');

  // Printable preview modals (individual order sheet or entire route sheet)
  const [printOrder, setPrintOrder] = useState<RouteOrder | null>(null);
  const [printRoute, setPrintRoute] = useState<RouteInfo | null>(null);
  usePrintModal(Boolean(printOrder || printRoute));

  useEffect(() => {
    if (activeRouteId !== null) {
      setRouteId(activeRouteId);
      setFilterRoute(String(activeRouteId));
      const rt = routes.find((r) => r.id === activeRouteId);
      if (rt) setVendorName(rt.driver);
    }
  }, [activeRouteId, routes]);

  const selectRoute = (id: number) => {
    if (isRouteLocked && id !== activeRouteId) return;
    setRouteId(id);
    const rt = routes.find((r) => r.id === id);
    if (rt) setVendorName(rt.driver);
  };

  const addLine = () => {
    const firstProd = dataset.products[0];
    setLines((prev) => [
      ...prev,
      {
        productId: firstProd?.id || '',
        quantity: '10',
        costPrice: String(firstProd?.costPrice ?? 0),
        unitPrice: String(firstProd?.salePrice ?? 0),
        discountType: firstProd?.discountType === 'monto' ? 'monto' : 'porcentaje',
        discountValue: String(firstProd?.discountValue ?? 0),
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next = { ...line, ...patch };
        if (patch.productId) {
          const p = dataset.products.find((prod) => prod.id === patch.productId);
          if (p) {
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

  const removeLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const draftTotalUnits = lines.reduce((acc, l) => acc + (Number(l.quantity) || 0), 0);
  const draftTotalAmount = round2(
    lines.reduce((acc, l) => {
      const qty = Number(l.quantity) || 0;
      const price = Number(l.unitPrice) || 0;
      const disc = computeLineDiscount(
        price,
        qty,
        l.discountType,
        Number(l.discountValue) || 0
      );
      return acc + Math.max(0, qty * price - disc);
    }, 0)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!vendorName.trim()) {
      setFormError('Ingresa el nombre del vendedor.');
      return;
    }
    const res = addOrder({
      routeId,
      vendorName: vendorName.trim(),
      customerName,
      date: date || todayISO(),
      items: lines.map((l) => ({
        productId: l.productId,
        quantity: Number(l.quantity),
        costPrice: Number(l.costPrice) || 0,
        unitPrice: Number(l.unitPrice),
        discountType: l.discountType,
        discountValue: Number(l.discountValue) || 0,
      })),
      saleType,
      paymentMethod: saleType === 'contado' ? paymentMethod : undefined,
      generateInvoice,
      customerTaxId,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'No se pudo registrar el pedido.');
      return;
    }
    setCustomerName('');
    setDate(todayISO());
    setNotes('');
    setCustomerTaxId('CF');
    setLines([
      {
        productId: dataset.products[0]?.id || '',
        quantity: '20',
        costPrice: String(dataset.products[0]?.costPrice ?? 0),
        unitPrice: String(dataset.products[0]?.salePrice ?? 0),
        discountType: dataset.products[0]?.discountType === 'monto' ? 'monto' : 'porcentaje',
        discountValue: String(dataset.products[0]?.discountValue ?? 0),
      },
    ]);
  };

  const routeCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const o of dataset.orders) {
      map.set(o.routeId, (map.get(o.routeId) || 0) + 1);
    }
    return map;
  }, [dataset.orders]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.orders.filter((o) => {
      if (filterRoute !== 'todas' && String(o.routeId) !== filterRoute) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.vendorName || '').toLowerCase().includes(q) ||
        o.routeName.toLowerCase().includes(q) ||
        o.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [dataset.orders, filterRoute, query]);

  const printRouteOrders = useMemo(() => {
    if (!printRoute) return [];
    return dataset.orders.filter((o) => o.routeId === printRoute.id);
  }, [dataset.orders, printRoute]);

  const handlePrintOrderSheet = (ord: RouteOrder) => {
    setPrintRoute(null);
    setPrintOrder(ord);
    window.setTimeout(() => window.print(), 150);
  };

  const handlePrintRouteSheet = (r: RouteInfo) => {
    setPrintOrder(null);
    setPrintRoute(r);
    window.setTimeout(() => window.print(), 150);
  };

  const saveVendorEdit = (orderId: string) => {
    const res = updateOrderVendorName(orderId, editingVendorText);
    if (res.ok) {
      setEditingVendorId(null);
      setEditingVendorText('');
    }
  };

  return (
    <div className="space-y-7">
      <PrintHeader
        title="Solicitudes de pedidos — 12 Rutas"
        subtitle={
          filterRoute === 'todas'
            ? `Todas las rutas · ${filteredOrders.length} pedidos`
            : `Ruta ${filterRoute} · ${filteredOrders.length} pedidos`
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Hoja de solicitud de pedidos (12 Rutas)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Cada salida registrada descuenta automáticamente las unidades del inventario general (GTQ).
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          Imprimir listado
        </button>
      </div>

      {/* 12 Routes Selector Strip — each route has its own Imprimir button */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <p className="text-xs font-semibold text-slate-600">
            {isRouteLocked
              ? `Sesión asignada a Ruta ${activeRouteId}. Puedes imprimir la hoja de cada una de las 12 rutas.`
              : 'Las 12 rutas (selecciona una ruta para crear su pedido o imprime su hoja individual)'}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
          {routes.map((r) => {
            const selected = routeId === r.id;
            const disabledForForm = isRouteLocked && r.id !== activeRouteId;
            const count = routeCounts.get(r.id) || 0;
            return (
              <div
                key={r.id}
                className={`rounded-xl border p-3 transition-colors flex flex-col gap-2.5 ${
                  selected
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : disabledForForm
                      ? 'bg-slate-50/70 border-slate-200/80 text-slate-500'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectRoute(r.id)}
                  disabled={disabledForForm}
                  className={`text-left w-full ${disabledForForm ? 'cursor-default' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-bold">{r.name}</span>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        selected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {count} {count === 1 ? 'ped.' : 'peds.'}
                    </span>
                  </div>
                  <span
                    className={`block text-[11px] mt-0.5 truncate ${
                      selected ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {r.zone}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintRouteSheet(r)}
                  title={`Imprimir hoja de ${r.name}`}
                  className={`inline-flex items-center justify-center gap-1 py-1 px-2 rounded text-[11px] font-medium transition-colors ${
                    selected
                      ? 'bg-blue-700 hover:bg-blue-800 text-white'
                      : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <Printer className="w-3 h-3" />
                  Imprimir
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Order Request Form (Available to BOTH Admin and Vendedor) */}
      <form
        onSubmit={handleSubmit}
        className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
            <Truck className="w-4 h-4 text-blue-600" />
            Nueva solicitud · {routes.find((r) => r.id === routeId)?.name || `Ruta ${routeId}`}
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Fecha automática: <strong className="text-slate-900">{formatDateES(date)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ruta {isRouteLocked ? '(asignada)' : ''}
            </label>
            <select
              value={routeId}
              onChange={(e) => selectRoute(Number(e.target.value))}
              disabled={isRouteLocked}
              className={`w-full px-3 py-2 text-sm border border-slate-300 rounded-lg ${
                isRouteLocked ? 'bg-slate-100 text-slate-700 cursor-not-allowed' : 'bg-white'
              }`}
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — {r.zone}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre del vendedor
            </label>
            <input
              type="text"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="Ej. Carlos Méndez"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              required
            />
          </div>
          <div className="xl:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cliente / Negocio
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nombre del cliente o tienda"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fecha (automática)
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-slate-50"
              required
            />
          </div>
        </div>

        {/* Line items */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Productos solicitados</span>
            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar línea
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
            {lines.map((line, idx) => {
              const prod = dataset.products.find((p) => p.id === line.productId);
              const qty = Number(line.quantity) || 0;
              const price = Number(line.unitPrice) || 0;
              const lineDisc = computeLineDiscount(
                price,
                qty,
                line.discountType,
                Number(line.discountValue) || 0
              );
              const insufficient = prod ? qty > prod.stock : false;
              const lineSub = round2(Math.max(0, qty * price - lineDisc));
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-3 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <div className="md:col-span-3">
                    <select
                      value={line.productId}
                      onChange={(e) => updateLine(idx, { productId: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {dataset.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {p.name} (Disp: {formatNumber(p.stock)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <input
                      type="number"
                      min="1"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                      placeholder="Cant."
                      aria-label="Cantidad"
                      className={`w-full px-2 py-2 text-sm border rounded-lg font-mono tabular-nums text-right ${
                        insufficient ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-300 bg-white'
                      }`}
                      required
                    />
                  </div>
                  <div className="md:col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.costPrice}
                      onChange={(e) => updateLine(idx, { costPrice: e.target.value })}
                      placeholder="Costo"
                      aria-label="Precio de Costo"
                      className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums text-right text-slate-700"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) => updateLine(idx, { unitPrice: e.target.value })}
                      placeholder="Venta"
                      aria-label="Precio de Venta"
                      className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums text-right"
                      required
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1">
                    <select
                      value={line.discountType}
                      onChange={(e) =>
                        updateLine(idx, { discountType: e.target.value as DiscountType })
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
                      max={line.discountType === 'porcentaje' ? 100 : undefined}
                      step="0.01"
                      value={line.discountValue}
                      onChange={(e) => updateLine(idx, { discountValue: e.target.value })}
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
                          Desc. {formatDiscount(Number(line.discountValue) || 0, line.discountType, sym)}
                        </span>
                      )}
                    </div>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                        title="Quitar línea"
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

        {/* Sale type & options */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Condición de venta</label>
            <select
              value={saleType}
              onChange={(e) => setSaleType(e.target.value as 'contado' | 'credito')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="contado">Contado</option>
              <option value="credito">Crédito (15 días)</option>
            </select>
          </div>
          {saleType === 'contado' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Forma de pago</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="efectivo">Efectivo</option>
                <option value="transaccion">Transacción / Transferencia</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIT / ID Cliente</label>
              <input
                type="text"
                value={customerTaxId}
                onChange={(e) => setCustomerTaxId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          )}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Observaciones</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Horario de entrega, referencias..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={generateInvoice}
              onChange={(e) => setGenerateInvoice(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Generar factura automáticamente con correlativo
          </label>

          <div className="flex items-center gap-4">
            <div className="text-right tabular-nums">
              <p className="text-xs text-slate-500">{formatNumber(draftTotalUnits)} u. a descontar</p>
              <p className="text-base font-bold font-mono text-slate-900">
                {formatCurrency(draftTotalAmount, sym)}
              </p>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Registrar pedido
            </button>
          </div>
        </div>

        {formError && <p className="text-xs text-red-600 font-medium">{formError}</p>}
      </form>

      {/* Orders table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Solicitudes registradas ({filteredOrders.length})
          </h2>
          <div className="no-print flex flex-col sm:flex-row gap-2">
            <select
              value={filterRoute}
              onChange={(e) => setFilterRoute(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="todas">Todas las rutas (12)</option>
              {routes.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {r.name} — {r.zone}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar pedido, cliente, vendedor..."
                className="w-full sm:w-56 pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="text-left font-semibold px-5 py-3">Pedido</th>
                <th className="text-left font-semibold px-4 py-3">Fecha</th>
                <th className="text-left font-semibold px-4 py-3">Ruta / Vendedor</th>
                <th className="text-left font-semibold px-4 py-3">Cliente / Productos</th>
                <th className="text-right font-semibold px-4 py-3">Unidades</th>
                <th className="text-right font-semibold px-4 py-3">Total</th>
                <th className="text-left font-semibold px-4 py-3">Condición</th>
                <th className="no-print text-right font-semibold px-5 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                    No hay pedidos registrados para este filtro.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-slate-900">
                        {ord.orderNumber}
                      </p>
                      {ord.invoiceNumber && (
                        <p className="font-mono text-[11px] text-blue-600">{ord.invoiceNumber}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateES(ord.date)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-900">{ord.routeName}</p>
                      {editingVendorId === ord.id ? (
                        <div className="flex items-center gap-1 mt-1">
                          <input
                            type="text"
                            value={editingVendorText}
                            onChange={(e) => setEditingVendorText(e.target.value)}
                            className="px-2 py-0.5 text-xs border border-blue-400 rounded w-32 bg-white"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => saveVendorEdit(ord.id)}
                            className="p-0.5 text-emerald-700 hover:bg-emerald-50 rounded"
                            title="Guardar vendedor"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingVendorId(null)}
                            className="p-0.5 text-slate-400 hover:text-slate-700"
                            title="Cancelar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 inline-flex items-center gap-1">
                          <span>{ord.vendorName || 'Sin asignar'}</span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVendorId(ord.id);
                                setEditingVendorText(ord.vendorName || '');
                              }}
                              title="Editar nombre del vendedor"
                              className="no-print text-slate-400 hover:text-blue-600"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{ord.customerName}</p>
                      <p className="text-xs text-slate-500 truncate max-w-md">
                        {ord.items.map((i) => `${i.quantity}× ${i.productName}`).join(' · ')}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                      −{formatNumber(ord.totalUnits)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(ord.totalAmount, sym)}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          ord.saleType === 'credito'
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700 font-medium'
                        }
                      >
                        {ord.saleType === 'credito'
                          ? 'Crédito'
                          : `Contado · ${ord.paymentMethod === 'transaccion' ? 'Transacción' : 'Efectivo'}`}
                      </span>
                    </td>
                    <td className="no-print px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handlePrintOrderSheet(ord)}
                          title="Imprimir solicitud de pedido"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              confirm(
                                {
                                  title: 'Eliminar pedido',
                                  message: `¿Eliminar el pedido ${ord.orderNumber}? Se devolverán ${ord.totalUnits} unidades al inventario.`,
                                  confirmLabel: 'Eliminar',
                                },
                                () => deleteOrder(ord.id)
                              );
                            }}
                            title="Eliminar y devolver stock"
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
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

      {/* Printable Modal: Single Order Request Sheet */}
      {printOrder && (
        <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl print-sheet my-auto">
            <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900 font-mono">
                Solicitud {printOrder.orderNumber}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOrder(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 sm:p-8 space-y-5">
              <div className="space-y-3">
                <RocoHeaderBanner compact rounded />
                <div className="flex justify-between items-center gap-4 pb-3 border-b-2 border-slate-900">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      {dataset.settings.companyName || 'Distribuidora ROCO'}
                    </h3>
                    <p className="text-xs text-slate-600">Hoja de Solicitud de Pedido</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-base font-bold text-slate-900">
                      {printOrder.orderNumber}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      Fecha: {formatDateES(printOrder.date)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <p>
                  <span className="text-slate-500">Ruta:</span>{' '}
                  <strong className="text-slate-900">{printOrder.routeName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Vendedor:</span>{' '}
                  <strong className="text-slate-900">{printOrder.vendorName || '—'}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Cliente:</span>{' '}
                  <strong className="text-slate-900">{printOrder.customerName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Condición:</span>{' '}
                  <strong className="text-slate-900">
                    {printOrder.saleType === 'credito'
                      ? 'Crédito'
                      : `Contado (${printOrder.paymentMethod === 'transaccion' ? 'Transacción' : 'Efectivo'})`}
                  </strong>
                </p>
              </div>

              <table className="w-full text-sm border border-slate-200">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">SKU</th>
                    <th className="text-left px-3 py-2 font-semibold">Producto</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Cant.</th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">P. Costo</th>
                    <th className="text-right px-2.5 py-2 font-semibold whitespace-nowrap">P. Venta</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Descuento</th>
                    <th className="text-right px-2.5 py-2 font-semibold">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {printOrder.items.map((item, i) => (
                    <tr key={i}>
                      <td className="px-2.5 py-2 font-mono text-xs text-slate-600">{item.sku}</td>
                      <td className="px-2.5 py-2 text-slate-900">{item.productName}</td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">{item.quantity}</td>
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
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums text-xs text-blue-700">
                        {(item.discountValue || 0) > 0
                          ? formatDiscount(item.discountValue, item.discountType, sym)
                          : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold">
                        {formatCurrency(item.subtotal, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-between items-center pt-2 border-t border-slate-900">
                <span className="text-xs text-slate-600">
                  Total unidades: <strong className="font-mono">{formatNumber(printOrder.totalUnits)} u.</strong>
                </span>
                <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  Total: {formatCurrency(printOrder.totalAmount, sym)}
                </span>
              </div>

              {printOrder.notes && (
                <p className="text-xs text-slate-600">Observaciones: {printOrder.notes}</p>
              )}

              <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs text-slate-500">
                <div className="border-t border-slate-400 pt-1">Firma vendedor</div>
                <div className="border-t border-slate-400 pt-1">Despacho bodega</div>
                <div className="border-t border-slate-400 pt-1">Recibido cliente</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Modal: Full Route Dispatch Sheet (for any of the 12 routes) */}
      {printRoute && (
        <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl shadow-xl print-sheet my-auto">
            <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">
                Hoja de despacho · {printRoute.name} ({printRoute.zone})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir {printRoute.name}
                </button>
                <button
                  type="button"
                  onClick={() => setPrintRoute(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 sm:p-8 space-y-5">
              <div className="space-y-3">
                <RocoHeaderBanner compact rounded />
                <div className="flex justify-between items-center gap-4 pb-3 border-b-2 border-slate-900">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      {dataset.settings.companyName || 'Distribuidora ROCO'}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Reporte consolidado de {printRoute.name} · Zona: {printRoute.zone}
                    </p>
                  </div>
                  <div className="text-right text-xs text-slate-600 tabular-nums">
                    <p className="font-bold text-slate-900 text-sm">{printRoute.code}</p>
                    <p>Fecha: {formatDateES(todayISO())}</p>
                    <p>Piloto / Vendedor base: {printRoute.driver}</p>
                  </div>
                </div>
              </div>

              <table className="w-full text-xs border border-slate-200">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Pedido / Fecha</th>
                    <th className="text-left px-3 py-2 font-semibold">Vendedor</th>
                    <th className="text-left px-3 py-2 font-semibold">Cliente / Detalle</th>
                    <th className="text-right px-3 py-2 font-semibold">Unidades</th>
                    <th className="text-right px-3 py-2 font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {printRouteOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                        Sin pedidos registrados para {printRoute.name}.
                      </td>
                    </tr>
                  ) : (
                    printRouteOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="px-3 py-2 whitespace-nowrap font-mono">
                          <div className="font-semibold text-slate-900">{o.orderNumber}</div>
                          <div className="text-slate-500">{formatDateES(o.date)}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-800">{o.vendorName || '—'}</td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">{o.customerName}</div>
                          <div className="text-slate-500">
                            {o.items
                              .map((i) => {
                                const cost =
                                  i.costPrice ??
                                  dataset.products.find((p) => p.id === i.productId)?.costPrice ??
                                  0;
                                const disc =
                                  (i.discountValue || 0) > 0
                                    ? ` · Desc: ${formatDiscount(i.discountValue, i.discountType, sym)}`
                                    : '';
                                return `${i.quantity}× ${i.productName} (Costo: ${formatCurrency(cost, sym)} · Venta: ${formatCurrency(i.unitPrice, sym)}${disc})`;
                              })
                              .join(' | ')}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {formatNumber(o.totalUnits)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold">
                          {formatCurrency(o.totalAmount, sym)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div className="flex justify-end gap-8 pt-2 border-t border-slate-900 text-sm tabular-nums">
                <span>
                  Total unidades:{' '}
                  <strong className="font-mono">
                    {formatNumber(printRouteOrders.reduce((acc, o) => acc + o.totalUnits, 0))} u.
                  </strong>
                </span>
                <span>
                  Total ruta:{' '}
                  <strong className="font-mono">
                    {formatCurrency(
                      printRouteOrders.reduce((acc, o) => acc + o.totalAmount, 0),
                      sym
                    )}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
