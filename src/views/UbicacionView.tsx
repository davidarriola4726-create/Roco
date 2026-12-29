import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  MapPin,
  Pencil,
  Printer,
  Save,
  Search,
  Warehouse,
  X,
} from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { PrintHeader } from '../components/PrintHeader';
import { Product } from '../types/roco';
import { exportToCsv, formatNumber } from '../utils/format';

type LocationFilter = 'todos' | 'ubicados' | 'pendientes';

export function UbicacionView() {
  const { dataset, isAdmin, updateProduct } = useRoco();

  const [query, setQuery] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('todas');
  const [statusFilter, setStatusFilter] = useState<LocationFilter>('todos');

  // Admin registration form state
  const [selectedProductId, setSelectedProductId] = useState('');
  const [formWarehouse, setFormWarehouse] = useState('');
  const [formShelf, setFormShelf] = useState('');
  const [formError, setFormError] = useState('');

  // Inline row edit state (Admin only)
  const [inlineEdit, setInlineEdit] = useState<{
    productId: string;
    warehouse: string;
    shelf: string;
  } | null>(null);

  const sortedProducts = useMemo(
    () => [...dataset.products].sort((a, b) => a.name.localeCompare(b.name)),
    [dataset.products]
  );

  const warehouseOptions = useMemo(() => {
    const set = new Set<string>();
    dataset.products.forEach((p) => {
      const w = (p.warehouse || '').trim();
      if (w) set.add(w);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [dataset.products]);

  const shelfOptions = useMemo(() => {
    const set = new Set<string>();
    dataset.products.forEach((p) => {
      const s = (p.shelf || '').trim();
      if (s) set.add(s);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [dataset.products]);

  const metrics = useMemo(() => {
    const total = dataset.products.length;
    const located = dataset.products.filter(
      (p) => Boolean((p.warehouse || '').trim()) && Boolean((p.shelf || '').trim())
    ).length;
    const missing = total - located;
    const uniqueShelves = new Set<string>();
    dataset.products.forEach((p) => {
      const w = (p.warehouse || '').trim();
      const s = (p.shelf || '').trim();
      if (s) uniqueShelves.add(`${w}|${s}`);
    });
    return { total, located, missing, uniqueShelves: uniqueShelves.size };
  }, [dataset.products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedProducts.filter((p) => {
      const w = (p.warehouse || '').trim();
      const s = (p.shelf || '').trim();
      const isComplete = Boolean(w) && Boolean(s);

      if (warehouseFilter === '__sin_asignar__' && w) return false;
      if (
        warehouseFilter !== 'todas' &&
        warehouseFilter !== '__sin_asignar__' &&
        w !== warehouseFilter
      ) {
        return false;
      }

      if (statusFilter === 'ubicados' && !isComplete) return false;
      if (statusFilter === 'pendientes' && isComplete) return false;

      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          w.toLowerCase().includes(q) ||
          s.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sortedProducts, query, warehouseFilter, statusFilter]);

  const handleSelectProduct = (productId: string) => {
    setSelectedProductId(productId);
    setFormError('');
    const prod = dataset.products.find((p) => p.id === productId);
    if (prod) {
      setFormWarehouse(prod.warehouse || '');
      setFormShelf(prod.shelf || '');
    } else {
      setFormWarehouse('');
      setFormShelf('');
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) {
      setFormError('Selecciona un producto para asignar su ubicación.');
      return;
    }
    const w = formWarehouse.trim();
    const s = formShelf.trim();
    if (!w && !s) {
      setFormError('Ingresa al menos la bodega o el anaquel.');
      return;
    }
    const res = updateProduct(selectedProductId, { warehouse: w, shelf: s });
    if (!res.ok) {
      setFormError(res.error || 'No se pudo guardar la ubicación.');
      return;
    }
    setFormError('');
  };

  const startInlineEdit = (p: Product) => {
    if (!isAdmin) return;
    setInlineEdit({
      productId: p.id,
      warehouse: p.warehouse || '',
      shelf: p.shelf || '',
    });
  };

  const saveInlineEdit = () => {
    if (!inlineEdit) return;
    updateProduct(inlineEdit.productId, {
      warehouse: inlineEdit.warehouse.trim(),
      shelf: inlineEdit.shelf.trim(),
    });
    setInlineEdit(null);
  };

  const handleExport = () => {
    exportToCsv(
      'sistema_roco_ubicacion_y_seccion',
      ['SKU', 'Producto', 'Categoría', 'Unidad', 'Stock', 'Bodega', 'Anaquel', 'Estado ubicación'],
      filtered.map((p) => {
        const w = (p.warehouse || '').trim();
        const s = (p.shelf || '').trim();
        const estado = w && s ? 'Ubicado' : w || s ? 'Parcial' : 'Sin asignar';
        return [
          p.sku,
          p.name,
          p.category,
          p.unit,
          p.stock,
          w || 'Sin asignar',
          s || 'Sin asignar',
          estado,
        ];
      })
    );
  };

  return (
    <div className="space-y-5">
      <PrintHeader
        title="Ubicación y Sección"
        subtitle={`${filtered.length} productos · ${warehouseOptions.length} bodegas · ${metrics.uniqueShelves} anaqueles`}
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Ubicación y Sección</h1>
          <p className="text-sm text-slate-600 mt-1">
            Registra y consulta la bodega y el anaquel de cada producto para localizarlo rápidamente
            dentro del almacén.
          </p>
        </div>
        <div className="no-print flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Productos ubicados</p>
            <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
              {metrics.located} / {metrics.total}
            </p>
            <p className="text-[11px] text-slate-500">
              {metrics.missing > 0
                ? `${metrics.missing} pendiente${metrics.missing === 1 ? '' : 's'} de ubicar`
                : 'Todos los artículos asignados'}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Warehouse className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Bodegas registradas</p>
            <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
              {warehouseOptions.length}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {warehouseOptions.length > 0
                ? warehouseOptions.slice(0, 3).join(', ')
                : 'Sin bodegas aún'}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Check className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Anaqueles activos</p>
            <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
              {metrics.uniqueShelves}
            </p>
            <p className="text-[11px] text-slate-500">
              Secciones con artículos asignados
            </p>
          </div>
        </div>
      </div>

      {/* Registration / Assignment Form (Admin only) */}
      {isAdmin && (
        <form
          onSubmit={handleSaveForm}
          className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900">Registrar o actualizar ubicación</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Selecciona un artículo e indica su bodega y anaquel. Los cambios se reflejan de
              inmediato en Inventario General y Consultas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">Producto</label>
              <select
                value={selectedProductId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                <option value="">Seleccionar producto...</option>
                {sortedProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} ({formatNumber(p.stock)} {p.unit})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Bodega</label>
              <input
                type="text"
                list="ubicacion-bodegas"
                value={formWarehouse}
                onChange={(e) => setFormWarehouse(e.target.value)}
                placeholder="Ej. Bodega A"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Anaquel</label>
              <input
                type="text"
                list="ubicacion-anaqueles"
                value={formShelf}
                onChange={(e) => setFormShelf(e.target.value)}
                placeholder="Ej. Anaquel A-1"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                Guardar
              </button>
            </div>
          </div>

          {formError && <p className="text-xs text-red-600 font-medium">{formError}</p>}
        </form>
      )}

      {/* Shared datalists for Bodega and Anaquel suggestions */}
      <datalist id="ubicacion-bodegas">
        {warehouseOptions.map((w) => (
          <option key={w} value={w} />
        ))}
      </datalist>
      <datalist id="ubicacion-anaqueles">
        {shelfOptions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* Filters toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto, SKU, bodega o anaquel..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900"
          >
            <option value="todas">Todas las bodegas</option>
            {warehouseOptions.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
            <option value="__sin_asignar__">Sin bodega asignada</option>
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'ubicados', label: 'Ubicados' },
              { id: 'pendientes', label: 'Sin ubicar' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Location Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="text-left font-semibold px-5 py-3">SKU</th>
                <th className="text-left font-semibold px-4 py-3">Producto</th>
                <th className="text-left font-semibold px-4 py-3">Categoría</th>
                <th className="text-right font-semibold px-4 py-3">Stock actual</th>
                <th className="text-left font-semibold px-4 py-3">Bodega</th>
                <th className="text-left font-semibold px-4 py-3">Anaquel</th>
                <th className="text-left font-semibold px-4 py-3">Estado</th>
                {isAdmin && (
                  <th className="no-print text-right font-semibold px-5 py-3">Acciones</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 8 : 7}
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    No se encontraron productos con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const w = (p.warehouse || '').trim();
                  const s = (p.shelf || '').trim();
                  const isEditingRow = inlineEdit?.productId === p.id;
                  const statusLabel =
                    w && s ? 'Ubicado' : w || s ? 'Parcial' : 'Sin ubicar';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.unit}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.category}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatNumber(p.stock)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isEditingRow ? (
                          <input
                            type="text"
                            list="ubicacion-bodegas"
                            autoFocus
                            value={inlineEdit.warehouse}
                            onChange={(e) =>
                              setInlineEdit({ ...inlineEdit, warehouse: e.target.value })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlineEdit();
                              if (e.key === 'Escape') setInlineEdit(null);
                            }}
                            placeholder="Bodega"
                            className="w-36 px-2.5 py-1 text-xs border border-blue-500 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                          />
                        ) : w ? (
                          <span className="font-medium text-slate-900">{w}</span>
                        ) : (
                          <span className="text-xs text-slate-400">Sin asignar</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isEditingRow ? (
                          <input
                            type="text"
                            list="ubicacion-anaqueles"
                            value={inlineEdit.shelf}
                            onChange={(e) =>
                              setInlineEdit({ ...inlineEdit, shelf: e.target.value })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlineEdit();
                              if (e.key === 'Escape') setInlineEdit(null);
                            }}
                            placeholder="Anaquel"
                            className="w-36 px-2.5 py-1 text-xs border border-blue-500 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                          />
                        ) : s ? (
                          <span className="font-mono text-xs font-semibold text-slate-800">{s}</span>
                        ) : (
                          <span className="text-xs text-slate-400">Sin asignar</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            statusLabel === 'Ubicado'
                              ? 'text-emerald-700'
                              : statusLabel === 'Parcial'
                              ? 'text-amber-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="no-print px-5 py-3 text-right whitespace-nowrap">
                          {isEditingRow ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={saveInlineEdit}
                                title="Guardar ubicación"
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineEdit(null)}
                                title="Cancelar"
                                className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-md"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(p)}
                              title="Editar bodega y anaquel"
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
