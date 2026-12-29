import { useMemo, useState } from 'react';
import { Printer, RotateCcw, Search } from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { PrintHeader } from '../components/PrintHeader';
import { CreditStatus } from '../types/roco';
import {
  formatCurrency,
  formatDateES,
  formatDiscount,
  formatNumber,
  getCreditStatusLabel,
  round2,
} from '../utils/format';

type ResultTab = 'pedidos' | 'facturas' | 'creditos' | 'ingresos' | 'ubicacion';

export function ConsultasView() {
  const { dataset } = useRoco();
  const sym = dataset.settings.currencySymbol;

  const [productQuery, setProductQuery] = useState('');
  const [routeId, setRouteId] = useState('todas');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [creditStatus, setCreditStatus] = useState<'todos' | CreditStatus>('todos');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [tab, setTab] = useState<ResultTab>('pedidos');

  const clearFilters = () => {
    setProductQuery('');
    setRouteId('todas');
    setDateFrom('');
    setDateTo('');
    setCreditStatus('todos');
    setInvoiceNumber('');
  };

  const results = useMemo(() => {
    const pq = productQuery.trim().toLowerCase();
    const invQ = invoiceNumber.trim().toLowerCase();

    const orders = dataset.orders.filter((o) => {
      if (routeId !== 'todas' && String(o.routeId) !== routeId) return false;
      if (dateFrom && o.date < dateFrom) return false;
      if (dateTo && o.date > dateTo) return false;
      if (invQ && !(o.invoiceNumber || '').toLowerCase().includes(invQ) && !o.orderNumber.toLowerCase().includes(invQ)) {
        return false;
      }
      if (pq) {
        const matchProd = o.items.some(
          (i) => i.productName.toLowerCase().includes(pq) || i.sku.toLowerCase().includes(pq)
        );
        if (!matchProd && !o.customerName.toLowerCase().includes(pq)) return false;
      }
      return true;
    });

    const invoices = dataset.invoices.filter((inv) => {
      if (routeId !== 'todas' && String(inv.routeId) !== routeId) return false;
      if (dateFrom && inv.date < dateFrom) return false;
      if (dateTo && inv.date > dateTo) return false;
      if (invQ && !inv.invoiceNumber.toLowerCase().includes(invQ)) return false;
      if (pq) {
        const matchProd = inv.items.some(
          (i) => i.description.toLowerCase().includes(pq) || i.sku.toLowerCase().includes(pq)
        );
        if (!matchProd && !inv.customerName.toLowerCase().includes(pq)) return false;
      }
      return true;
    });

    const credits = dataset.credits.filter((c) => {
      if (routeId !== 'todas' && String(c.routeId || '') !== routeId) return false;
      if (creditStatus !== 'todos' && c.status !== creditStatus) return false;
      if (dateFrom && c.issueDate < dateFrom) return false;
      if (dateTo && c.issueDate > dateTo) return false;
      if (invQ && !c.referenceNumber.toLowerCase().includes(invQ)) return false;
      if (pq) {
        if (
          !c.entityName.toLowerCase().includes(pq) &&
          !c.description.toLowerCase().includes(pq)
        ) {
          return false;
        }
      }
      return true;
    });

    const entries = dataset.entries.filter((e) => {
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (invQ && !e.reference.toLowerCase().includes(invQ)) return false;
      if (pq) {
        if (
          !e.productName.toLowerCase().includes(pq) &&
          !e.supplier.toLowerCase().includes(pq)
        ) {
          return false;
        }
      }
      return true;
    });

    const products = dataset.products
      .filter((p) => {
        if (!pq) return true;
        return (
          p.name.toLowerCase().includes(pq) ||
          p.sku.toLowerCase().includes(pq) ||
          p.category.toLowerCase().includes(pq) ||
          (p.warehouse || '').toLowerCase().includes(pq) ||
          (p.shelf || '').toLowerCase().includes(pq)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return { orders, invoices, credits, entries, products };
  }, [dataset, productQuery, routeId, dateFrom, dateTo, creditStatus, invoiceNumber]);

  return (
    <div className="space-y-6">
      <PrintHeader
        title="Consultas y filtros"
        subtitle={`Vista: ${tab.toUpperCase()} · Ruta: ${routeId === 'todas' ? 'Todas (12)' : `Ruta ${routeId}`}`}
      />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Consultas y filtros</h1>
          <p className="text-sm text-slate-600 mt-1">
            Búsqueda cruzada por producto, ruta (1 a 12), rango de fechas, estado de crédito y número
            de factura (GTQ).
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          Imprimir consulta
        </button>
      </div>

      {/* Unified Filter Panel */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="xl:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Producto / Cliente / Ubicación
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productQuery}
                onChange={(e) => setProductQuery(e.target.value)}
                placeholder="Ej. Agua, RC-101, Bodega A, A-1..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ruta</label>
            <select
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="todas">Todas (12)</option>
              {dataset.settings.routes.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">N.º Factura / Ref.</label>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="Ej. FAC-000002"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Estado crédito</label>
            <select
              value={creditStatus}
              onChange={(e) => setCreditStatus(e.target.value as 'todos' | CreditStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="todos">Todos</option>
              <option value="pendiente">Pendiente</option>
              <option value="parcial">Abono parcial</option>
              <option value="vencido">Vencido</option>
              <option value="pagado">Pagado</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={clearFilters}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Limpiar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha desde</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha hasta</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Results tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start inline-flex flex-wrap">
        {(
          [
            { id: 'pedidos', label: 'Pedidos', count: results.orders.length },
            { id: 'facturas', label: 'Facturas', count: results.invoices.length },
            { id: 'creditos', label: 'Créditos y deudas', count: results.credits.length },
            { id: 'ingresos', label: 'Ingresos', count: results.entries.length },
            { id: 'ubicacion', label: 'Ubicación / Inventario', count: results.products.length },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label} <span className="font-mono ml-1">({t.count})</span>
          </button>
        ))}
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'pedidos' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Pedido</th>
                  <th className="text-left font-semibold px-4 py-3">Fecha</th>
                  <th className="text-left font-semibold px-4 py-3">Ruta</th>
                  <th className="text-left font-semibold px-4 py-3">Cliente / Productos</th>
                  <th className="text-right font-semibold px-4 py-3">Unidades</th>
                  <th className="text-right font-semibold px-5 py-3">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Sin pedidos que coincidan con la búsqueda.
                    </td>
                  </tr>
                ) : (
                  results.orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {o.orderNumber}
                        {o.invoiceNumber && (
                          <span className="block text-[11px] text-blue-600">{o.invoiceNumber}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateES(o.date)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {o.routeName}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{o.customerName}</p>
                        <p className="text-xs text-slate-500">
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
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatNumber(o.totalUnits)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-bold">
                        {formatCurrency(o.totalAmount, sym)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'facturas' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">N.º Factura</th>
                  <th className="text-left font-semibold px-4 py-3">Fecha</th>
                  <th className="text-left font-semibold px-4 py-3">Ruta</th>
                  <th className="text-left font-semibold px-4 py-3">Cliente</th>
                  <th className="text-left font-semibold px-4 py-3">Estado</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Descuento</th>
                  <th className="text-right font-semibold px-5 py-3">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      Sin facturas que coincidan con la búsqueda.
                    </td>
                  </tr>
                ) : (
                  results.invoices.map((inv) => {
                    const lineDisc = inv.items.reduce(
                      (acc, it) => acc + (it.discountAmount || 0),
                      0
                    );
                    const totalDisc = round2(lineDisc + (inv.discount || 0));
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-xs font-bold text-slate-900">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">
                          {formatDateES(inv.date)}
                        </td>
                        <td className="px-4 py-3">{inv.routeName}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{inv.customerName}</td>
                        <td className="px-4 py-3 text-xs capitalize font-medium text-slate-700">
                          {inv.status}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                          {totalDisc > 0 ? (
                            <span className="text-blue-700 font-semibold">
                              −{formatCurrency(totalDisc, sym)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums font-bold">
                          {formatCurrency(inv.total, sym)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'creditos' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Ref.</th>
                  <th className="text-left font-semibold px-4 py-3">Tipo</th>
                  <th className="text-left font-semibold px-4 py-3">Cliente / Proveedor</th>
                  <th className="text-left font-semibold px-4 py-3">Vence</th>
                  <th className="text-left font-semibold px-4 py-3">Estado</th>
                  <th className="text-right font-semibold px-5 py-3">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.credits.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      Sin créditos o deudas que coincidan con la búsqueda.
                    </td>
                  </tr>
                ) : (
                  results.credits.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900">
                        {c.referenceNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {c.kind === 'cliente' ? 'Crédito cliente' : 'Deuda proveedor'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{c.entityName}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {formatDateES(c.dueDate)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {getCreditStatusLabel(c.status)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-bold">
                        {formatCurrency(c.balance, sym)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'ingresos' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Fecha</th>
                  <th className="text-left font-semibold px-4 py-3">Referencia</th>
                  <th className="text-left font-semibold px-4 py-3">Producto</th>
                  <th className="text-left font-semibold px-4 py-3">Proveedor</th>
                  <th className="text-right font-semibold px-5 py-3">Cantidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.entries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                      Sin ingresos que coincidan con la búsqueda.
                    </td>
                  </tr>
                ) : (
                  results.entries.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 tabular-nums text-slate-600">
                        {formatDateES(e.date)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">{e.reference}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{e.productName}</td>
                      <td className="px-4 py-3 text-slate-700">{e.supplier}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        +{formatNumber(e.quantity)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'ubicacion' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">SKU</th>
                  <th className="text-left font-semibold px-4 py-3">Producto</th>
                  <th className="text-left font-semibold px-4 py-3">Categoría</th>
                  <th className="text-left font-semibold px-4 py-3">Bodega</th>
                  <th className="text-left font-semibold px-4 py-3">Anaquel</th>
                  <th className="text-right font-semibold px-4 py-3">Stock</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">P. Costo</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">P. Venta</th>
                  <th className="text-right font-semibold px-5 py-3 whitespace-nowrap">Descuento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.products.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-10 text-center text-slate-500">
                      Sin productos que coincidan con la búsqueda.
                    </td>
                  </tr>
                ) : (
                  results.products.map((p) => {
                    const w = (p.warehouse || '').trim();
                    const s = (p.shelf || '').trim();
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {p.sku}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{p.name}</td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.category}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {w ? (
                            <span className="font-medium text-slate-900">{w}</span>
                          ) : (
                            <span className="text-xs text-slate-400">Sin asignar</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {s ? (
                            <span className="font-mono text-xs font-semibold text-slate-800">{s}</span>
                          ) : (
                            <span className="text-xs text-slate-400">Sin asignar</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                          {formatNumber(p.stock)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatCurrency(p.costPrice, sym)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(p.salePrice, sym)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              (p.discountValue || 0) > 0
                                ? 'text-blue-700 font-semibold'
                                : 'text-slate-400'
                            }
                          >
                            {formatDiscount(p.discountValue, p.discountType, sym)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
