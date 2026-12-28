import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  TrendingDown,
  TrendingUp,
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
import { DiscountType } from '../types/roco';
import {
  exportToCsv,
  formatCurrency,
  formatDiscount,
  formatNumber,
  getWeekBounds,
} from '../utils/format';

export function InformesView() {
  const { dataset } = useRoco();
  const sym = dataset.settings.currencySymbol;

  const [scope, setScope] = useState<'semana' | 'todo'>('semana');
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, 1 = last week...

  const week = useMemo(() => getWeekBounds(weekOffset), [weekOffset]);

  const report = useMemo(() => {
    const filteredOrders =
      scope === 'todo'
        ? dataset.orders
        : dataset.orders.filter((o) => o.date >= week.start && o.date <= week.end);

    const byProd = new Map<
      string,
      {
        id: string;
        sku: string;
        name: string;
        category: string;
        costPrice: number;
        unitPrice: number;
        discountType: DiscountType;
        discountValue: number;
        units: number;
        revenue: number;
      }
    >();

    for (const p of dataset.products) {
      byProd.set(p.id, {
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        costPrice: p.costPrice,
        unitPrice: p.salePrice,
        discountType: p.discountType === 'monto' ? 'monto' : 'porcentaje',
        discountValue: p.discountValue || 0,
        units: 0,
        revenue: 0,
      });
    }

    for (const ord of filteredOrders) {
      for (const item of ord.items) {
        const cur = byProd.get(item.productId) || {
          id: item.productId,
          sku: item.sku,
          name: item.productName,
          category: 'Otros',
          costPrice: item.costPrice ?? 0,
          unitPrice: item.unitPrice,
          discountType: item.discountType === 'monto' ? 'monto' : 'porcentaje',
          discountValue: item.discountValue || 0,
          units: 0,
          revenue: 0,
        };
        cur.units += item.quantity;
        cur.revenue += item.subtotal;
        byProd.set(item.productId, cur);
      }
    }

    const ranking = Array.from(byProd.values()).sort((a, b) => {
      if (b.units !== a.units) return b.units - a.units;
      return b.revenue - a.revenue;
    });

    const totalUnits = ranking.reduce((acc, r) => acc + r.units, 0);
    const totalRevenue = ranking.reduce((acc, r) => acc + r.revenue, 0);

    const bestProduct = ranking.length > 0 ? ranking[0] : null;
    const worstProduct = ranking.length > 0 ? ranking[ranking.length - 1] : null;

    const routeBreakdown = dataset.settings.routes.map((r) => {
      const rOrders = filteredOrders.filter((o) => o.routeId === r.id);
      return {
        code: r.code,
        name: r.name,
        pedidos: rOrders.length,
        unidades: rOrders.reduce((acc, o) => acc + o.totalUnits, 0),
        monto: Number(rOrders.reduce((acc, o) => acc + o.totalAmount, 0).toFixed(2)),
      };
    });

    const chartProducts = ranking.map((r) => ({
      shortName: r.sku,
      name: r.name,
      unidades: r.units,
      ingresos: Number(r.revenue.toFixed(2)),
    }));

    return {
      ordersCount: filteredOrders.length,
      totalUnits,
      totalRevenue,
      ranking,
      bestProduct,
      worstProduct,
      routeBreakdown,
      chartProducts,
    };
  }, [dataset, scope, week]);

  const handleExportCsv = () => {
    exportToCsv(
      `informe_semanal_roco_${scope === 'todo' ? 'acumulado' : week.start}`,
      [
        'Posición',
        'SKU',
        'Producto',
        'Categoría',
        'Precio de Costo',
        'Precio de Venta',
        'Descuento',
        'Unidades Vendidas',
        'Ingresos',
        '% del Total',
      ],
      report.ranking.map((r, i) => [
        i + 1,
        r.sku,
        r.name,
        r.category,
        r.costPrice.toFixed(2),
        r.unitPrice.toFixed(2),
        r.discountValue > 0 ? formatDiscount(r.discountValue, r.discountType, sym) : '0%',
        r.units,
        r.revenue.toFixed(2),
        report.totalUnits > 0 ? ((r.units / report.totalUnits) * 100).toFixed(1) + '%' : '0%',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        title="Informe semanal de ventas"
        subtitle={scope === 'todo' ? 'Acumulado general · 12 rutas' : `Semana ${week.label} · 12 rutas`}
      />
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Informes semanales</h1>
          <p className="text-sm text-slate-600 mt-1">
            Análisis automático del producto con mayor y menor rotación en las 12 rutas (GTQ).
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setScope('semana')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scope === 'semana' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Por semana
            </button>
            <button
              type="button"
              onClick={() => setScope('todo')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scope === 'todo' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Acumulado general
            </button>
          </div>

          {scope === 'semana' && (
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="p-2 hover:bg-slate-50 text-slate-600"
                title="Semana anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                {week.label}
              </span>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
                disabled={weekOffset === 0}
                className="p-2 hover:bg-slate-50 text-slate-600 disabled:opacity-40"
                title="Semana siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir informe
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Primary Required Insights: Best & Worst Selling Product */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-emerald-200 rounded-xl p-6">
          <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold">
            <TrendingUp className="w-4 h-4 shrink-0" />
            Producto que más se vende (general)
          </div>
          {report.bestProduct ? (
            <div className="mt-3">
              <p className="text-xl font-bold text-slate-900">{report.bestProduct.name}</p>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {report.bestProduct.sku} · {report.bestProduct.category}
              </p>
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 mt-4 pt-4 border-t border-slate-100">
                <div>
                  <span className="text-xs text-slate-500 block">Unidades vendidas</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
                    {formatNumber(report.bestProduct.units)} u.
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Ingresos generados</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(report.bestProduct.revenue, sym)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Participación</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {report.totalUnits > 0
                      ? `${((report.bestProduct.units / report.totalUnits) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 mt-3">No hay ventas en este periodo.</p>
          )}
        </div>

        <div className="bg-white border border-amber-200 rounded-xl p-6">
          <div className="flex items-center gap-2 text-amber-700 text-xs font-bold">
            <TrendingDown className="w-4 h-4 shrink-0" />
            Producto con menor venta
          </div>
          {report.worstProduct ? (
            <div className="mt-3">
              <p className="text-xl font-bold text-slate-900">{report.worstProduct.name}</p>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {report.worstProduct.sku} · {report.worstProduct.category}
              </p>
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 mt-4 pt-4 border-t border-slate-100">
                <div>
                  <span className="text-xs text-slate-500 block">Unidades vendidas</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-amber-700">
                    {formatNumber(report.worstProduct.units)} u.
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Ingresos generados</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(report.worstProduct.revenue, sym)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Participación</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {report.totalUnits > 0
                      ? `${((report.worstProduct.units / report.totalUnits) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 mt-3">No hay productos registrados.</p>
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-bold text-slate-900">Unidades vendidas por producto</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Total periodo: {formatNumber(report.totalUnits)} u. ·{' '}
            {formatCurrency(report.totalRevenue, sym)} ({report.ordersCount} pedidos)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.chartProducts} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="shortName" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(v: unknown) => [`${formatNumber(Number(v))} u.`, 'Unidades']}
                  labelFormatter={(sku) => {
                    const f = report.chartProducts.find((c) => c.shortName === sku);
                    return f ? f.name : String(sku);
                  }}
                  contentStyle={{ borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
                />
                <Bar dataKey="unidades" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-bold text-slate-900">Ventas por ruta (12 rutas)</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Monto total solicitado en el periodo seleccionado
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.routeBreakdown} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(v: unknown) => [formatCurrency(Number(v), sym), 'Monto']}
                  labelFormatter={(code) => {
                    const f = report.routeBreakdown.find((c) => c.code === code);
                    return f ? `${f.name} (${f.pedidos} pedidos)` : String(code);
                  }}
                  contentStyle={{ borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
                />
                <Bar dataKey="monto" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Product ranking table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Ranking completo de ventas</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="text-left font-semibold px-5 py-3">#</th>
                <th className="text-left font-semibold px-4 py-3">SKU</th>
                <th className="text-left font-semibold px-4 py-3">Producto</th>
                <th className="text-left font-semibold px-4 py-3">Categoría</th>
                <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Precio de Costo</th>
                <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Precio de Venta</th>
                <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Descuento</th>
                <th className="text-right font-semibold px-4 py-3">Unidades</th>
                <th className="text-right font-semibold px-4 py-3">Ingresos</th>
                <th className="text-right font-semibold px-5 py-3">Participación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.ranking.map((item, idx) => {
                const share = report.totalUnits > 0 ? (item.units / report.totalUnits) * 100 : 0;
                const isBest = idx === 0 && item.units > 0;
                const isWorst = idx === report.ranking.length - 1 && report.ranking.length > 1;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{item.sku}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {item.name}
                      {isBest && (
                        <span className="ml-2 text-[11px] font-semibold text-emerald-700">
                          · Más vendido
                        </span>
                      )}
                      {isWorst && (
                        <span className="ml-2 text-[11px] font-semibold text-amber-700">
                          · Menor venta
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{item.category}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrency(item.costPrice, sym)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.unitPrice, sym)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          item.discountValue > 0 ? 'text-blue-700 font-semibold' : 'text-slate-500'
                        }
                      >
                        {formatDiscount(item.discountValue, item.discountType, sym)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatNumber(item.units)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(item.revenue, sym)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600">
                      {share.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
