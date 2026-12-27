import { useMemo } from 'react';
import {
  ArrowRight,
  BarChart3,
  FileText,
  PackagePlus,
  Printer,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useRoco } from '../context/RocoContext';
import { PrintHeader } from '../components/PrintHeader';
import { AppSection } from '../types/roco';
import { formatCurrency, formatDateES, formatNumber, getWeekBounds } from '../utils/format';

interface ResumenViewProps {
  onNavigate: (section: AppSection) => void;
}

export function ResumenView({ onNavigate }: ResumenViewProps) {
  const { dataset, lowStockProducts, isAdmin } = useRoco();
  const sym = dataset.settings.currencySymbol;
  const currentWeek = useMemo(() => getWeekBounds(0), []);

  const stats = useMemo(() => {
    const totalUnits = dataset.products.reduce((acc, p) => acc + p.stock, 0);
    const inventoryValue = dataset.products.reduce((acc, p) => acc + p.stock * p.costPrice, 0);

    const weekOrders = dataset.orders.filter(
      (o) => o.date >= currentWeek.start && o.date <= currentWeek.end
    );
    const weekSalesTotal = weekOrders.reduce((acc, o) => acc + o.totalAmount, 0);
    const weekUnitsOut = weekOrders.reduce((acc, o) => acc + o.totalUnits, 0);

    const pendingClientCredits = dataset.credits
      .filter((c) => c.kind === 'cliente' && c.status !== 'pagado')
      .reduce((acc, c) => acc + c.balance, 0);

    const pendingSupplierDebts = dataset.credits
      .filter((c) => c.kind === 'proveedor' && c.status !== 'pagado')
      .reduce((acc, c) => acc + c.balance, 0);

    // Best and worst selling product this week (or overall orders if week empty)
    const sourceOrders = weekOrders.length > 0 ? weekOrders : dataset.orders;
    const byProd = new Map<string, { name: string; sku: string; units: number; revenue: number }>();
    for (const p of dataset.products) {
      byProd.set(p.id, { name: p.name, sku: p.sku, units: 0, revenue: 0 });
    }
    for (const ord of sourceOrders) {
      for (const item of ord.items) {
        const cur = byProd.get(item.productId) || {
          name: item.productName,
          sku: item.sku,
          units: 0,
          revenue: 0,
        };
        cur.units += item.quantity;
        cur.revenue += item.subtotal;
        byProd.set(item.productId, cur);
      }
    }
    const ranked = Array.from(byProd.values()).sort((a, b) => b.units - a.units);
    const best = ranked[0] || null;
    const worst = ranked.length > 0 ? ranked[ranked.length - 1] : null;

    // Route performance chart (all 12 routes)
    const routeData = dataset.settings.routes.map((r) => {
      const rOrders = dataset.orders.filter((o) => o.routeId === r.id);
      return {
        code: r.code,
        name: r.name,
        unidades: rOrders.reduce((acc, o) => acc + o.totalUnits, 0),
        monto: Number(rOrders.reduce((acc, o) => acc + o.totalAmount, 0).toFixed(2)),
      };
    });

    return {
      totalUnits,
      inventoryValue,
      weekOrdersCount: weekOrders.length,
      weekSalesTotal,
      weekUnitsOut,
      pendingClientCredits,
      pendingSupplierDebts,
      best,
      worst,
      routeData,
    };
  }, [dataset, currentWeek]);

  const recentOrders = dataset.orders.slice(0, 6);

  return (
    <div className="space-y-7">
      <PrintHeader
        title="Resumen operativo"
        subtitle={`Semana ${currentWeek.label} · 12 rutas de distribución`}
      />
      {/* Header + Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Resumen operativo</h1>
          <p className="text-sm text-slate-600 mt-1">
            Semana actual ({currentWeek.label}) · {dataset.products.length} productos activos · 12
            rutas · Montos en quetzales (GTQ)
          </p>
        </div>
        <div className="no-print flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pedidos')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Truck className="w-4 h-4" />
            Nuevo pedido
          </button>
          <button
            type="button"
            onClick={() => onNavigate('facturacion')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            Nueva factura
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('ingresos')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <PackagePlus className="w-4 h-4" />
              Registrar ingreso
            </button>
          )}
        </div>
      </div>

      {/* 4 Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">Unidades en inventario</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2.5">
            {formatNumber(stats.totalUnits)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            Costo estimado: {formatCurrency(stats.inventoryValue, sym)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">Alertas stock mínimo (≤ 500)</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-2.5 ${
              lowStockProducts.length > 0 ? 'text-red-600' : 'text-emerald-600'
            }`}
          >
            {lowStockProducts.length}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {lowStockProducts.length > 0
              ? 'Requieren reposición inmediata'
              : 'Todos los productos en nivel óptimo'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">Pedidos de esta semana</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2.5">
            {formatCurrency(stats.weekSalesTotal, sym)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {stats.weekOrdersCount} pedidos · {formatNumber(stats.weekUnitsOut)} u. despachadas
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <p className="text-xs font-medium text-slate-500">Créditos por cobrar</p>
          <p className="text-2xl font-bold text-amber-600 font-mono tabular-nums mt-2.5">
            {formatCurrency(stats.pendingClientCredits, sym)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            Por pagar a proveedores: {formatCurrency(stats.pendingSupplierDebts, sym)}
          </p>
        </div>
      </div>

      {/* Top & Lowest Selling Highlights + Route Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Pulso de productos</h2>
            <button
              type="button"
              onClick={() => onNavigate('informes')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              Ver informe
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold">
              <TrendingUp className="w-4 h-4 shrink-0" />
              Producto que más se vende
            </div>
            <p className="text-sm font-bold text-slate-900 mt-2">
              {stats.best ? stats.best.name : 'Sin ventas aún'}
            </p>
            {stats.best && (
              <p className="text-xs text-slate-600 font-mono tabular-nums mt-1">
                {formatNumber(stats.best.units)} u. · {formatCurrency(stats.best.revenue, sym)}
              </p>
            )}
          </div>

          <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200/80">
            <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold">
              <TrendingDown className="w-4 h-4 shrink-0" />
              Producto con menor venta
            </div>
            <p className="text-sm font-bold text-slate-900 mt-2">
              {stats.worst ? stats.worst.name : 'Sin datos'}
            </p>
            {stats.worst && (
              <p className="text-xs text-slate-600 font-mono tabular-nums mt-1">
                {formatNumber(stats.worst.units)} u. · {formatCurrency(stats.worst.revenue, sym)}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('consultas')}
            className="mt-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <BarChart3 className="w-4 h-4" />
            Abrir consultas y filtros avanzados
          </button>
        </div>

        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Despacho acumulado por ruta</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Unidades solicitadas en las 12 rutas registradas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pedidos')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              Ver pedidos
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.routeData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  formatter={(value: unknown) => [`${formatNumber(Number(value))} u.`, 'Unidades']}
                  labelFormatter={(label) => {
                    const found = stats.routeData.find((d) => d.code === label);
                    return found ? `${found.name} (${found.code})` : String(label);
                  }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="unidades" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Route Orders */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Últimas solicitudes de pedido</h2>
          <button
            type="button"
            onClick={() => onNavigate('pedidos')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
          >
            Ver todas
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="text-left font-semibold px-5 py-3">Pedido</th>
                <th className="text-left font-semibold px-4 py-3">Fecha</th>
                <th className="text-left font-semibold px-4 py-3">Ruta</th>
                <th className="text-left font-semibold px-4 py-3">Cliente</th>
                <th className="text-right font-semibold px-4 py-3">Unidades</th>
                <th className="text-right font-semibold px-4 py-3">Total</th>
                <th className="text-left font-semibold px-5 py-3">Tipo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    Aún no hay pedidos registrados.
                  </td>
                </tr>
              ) : (
                recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {ord.orderNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateES(ord.date)}
                    </td>
                    <td className="px-4 py-3 text-slate-900 font-medium whitespace-nowrap">
                      {ord.routeName}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{ord.customerName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatNumber(ord.totalUnits)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(ord.totalAmount, sym)}
                    </td>
                    <td className="px-5 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          ord.saleType === 'credito'
                            ? 'text-amber-700 font-medium'
                            : 'text-emerald-700 font-medium'
                        }
                      >
                        {ord.saleType === 'credito'
                          ? 'Crédito'
                          : `Contado · ${ord.paymentMethod === 'transaccion' ? 'Transacción' : 'Efectivo'}`}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
