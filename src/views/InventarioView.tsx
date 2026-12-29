import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { useConfirm } from '../components/ConfirmModal';
import { PrintHeader } from '../components/PrintHeader';
import { DiscountType, Product } from '../types/roco';
import {
  computeEffectiveUnitPrice,
  exportToCsv,
  findMatchingProduct,
  formatCurrency,
  formatDiscount,
  formatNumber,
} from '../utils/format';

export function InventarioView() {
  const { dataset, isAdmin, addProduct, updateProduct, deleteProduct } = useRoco();
  const confirm = useConfirm();
  const sym = dataset.settings.currencySymbol;

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('todas');
  const [stockFilter, setStockFilter] = useState<'todos' | 'bajo' | 'optimo'>('todos');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    category: 'Bebidas',
    unit: 'Unidad',
    stock: '0',
    minStock: String(dataset.settings.globalMinStockAlert || 500),
    costPrice: '0',
    salePrice: '0',
    discountType: 'porcentaje' as DiscountType,
    discountValue: '0',
    warehouse: '',
    shelf: '',
  });
  const [formError, setFormError] = useState('');

  // Inline quick-edit state for Precio de Costo, Precio de Venta, and Descuento directly in the table
  const [inlineEdit, setInlineEdit] = useState<{
    productId: string;
    field: 'cost' | 'price' | 'discount';
    value: string;
    discountType: DiscountType;
  } | null>(null);

  const startInlineCost = (p: Product) => {
    if (!isAdmin) return;
    setInlineEdit({
      productId: p.id,
      field: 'cost',
      value: String(p.costPrice),
      discountType: p.discountType === 'monto' ? 'monto' : 'porcentaje',
    });
  };

  const startInlinePrice = (p: Product) => {
    if (!isAdmin) return;
    setInlineEdit({
      productId: p.id,
      field: 'price',
      value: String(p.salePrice),
      discountType: p.discountType === 'monto' ? 'monto' : 'porcentaje',
    });
  };

  const startInlineDiscount = (p: Product) => {
    if (!isAdmin) return;
    setInlineEdit({
      productId: p.id,
      field: 'discount',
      value: String(p.discountValue ?? 0),
      discountType: p.discountType === 'monto' ? 'monto' : 'porcentaje',
    });
  };

  const saveInlineEdit = () => {
    if (!inlineEdit) return;
    const numeric = Math.max(0, Number(inlineEdit.value) || 0);
    if (inlineEdit.field === 'cost') {
      updateProduct(inlineEdit.productId, { costPrice: numeric });
    } else if (inlineEdit.field === 'price') {
      updateProduct(inlineEdit.productId, { salePrice: numeric });
    } else {
      const clamped =
        inlineEdit.discountType === 'porcentaje' ? Math.min(100, numeric) : numeric;
      updateProduct(inlineEdit.productId, {
        discountType: inlineEdit.discountType,
        discountValue: clamped,
      });
    }
    setInlineEdit(null);
  };

  // Compute total entries and total exits per product for live transparency
  const movementsMap = useMemo(() => {
    const map = new Map<string, { entries: number; exits: number }>();
    for (const e of dataset.entries) {
      const cur = map.get(e.productId) || { entries: 0, exits: 0 };
      cur.entries += e.quantity;
      map.set(e.productId, cur);
    }
    for (const o of dataset.orders) {
      for (const item of o.items) {
        const cur = map.get(item.productId) || { entries: 0, exits: 0 };
        cur.exits += item.quantity;
        map.set(item.productId, cur);
      }
    }
    return map;
  }, [dataset.entries, dataset.orders]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    dataset.products.forEach((p) => set.add(p.category || 'General'));
    return ['todas', ...Array.from(set)];
  }, [dataset.products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.products
      .filter((p) => {
        if (categoryFilter !== 'todas' && p.category !== categoryFilter) return false;
        const isLow = p.stock <= (p.minStock || 500);
        if (stockFilter === 'bajo' && !isLow) return false;
        if (stockFilter === 'optimo' && isLow) return false;
        if (q) {
          return (
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            (p.warehouse || '').toLowerCase().includes(q) ||
            (p.shelf || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [dataset.products, query, categoryFilter, stockFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      sku: `RC-${Math.floor(100 + Math.random() * 899)}`,
      name: '',
      category: 'Bebidas',
      unit: 'Unidad',
      stock: '600',
      minStock: String(dataset.settings.globalMinStockAlert || 500),
      costPrice: '0',
      salePrice: '0',
      discountType: 'porcentaje',
      discountValue: '0',
      warehouse: '',
      shelf: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      stock: String(p.stock),
      minStock: String(p.minStock),
      costPrice: String(p.costPrice),
      salePrice: String(p.salePrice),
      discountType: p.discountType === 'monto' ? 'monto' : 'porcentaje',
      discountValue: String(p.discountValue ?? 0),
      warehouse: p.warehouse || '',
      shelf: p.shelf || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      sku: form.sku,
      name: form.name,
      category: form.category || 'General',
      unit: form.unit || 'Unidad',
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      costPrice: Number(form.costPrice),
      salePrice: Number(form.salePrice),
      discountType: form.discountType,
      discountValue: Number(form.discountValue) || 0,
      warehouse: form.warehouse,
      shelf: form.shelf,
    };
    const res = editing ? updateProduct(editing.id, payload) : addProduct(payload);
    if (!res.ok) {
      setFormError(res.error || 'Verifica los datos ingresados.');
      return;
    }
    setModalOpen(false);
  };

  const matchedExisting = useMemo(() => {
    if (editing) return undefined;
    if (!form.sku.trim() && !form.name.trim()) return undefined;
    return findMatchingProduct(dataset.products, form.sku, form.name);
  }, [editing, form.sku, form.name, dataset.products]);

  const handleExport = () => {
    exportToCsv(
      'sistema_roco_inventario',
      [
        'SKU',
        'Producto',
        'Categoría',
        'Unidad',
        'Bodega',
        'Anaquel',
        'Ingresos',
        'Salidas',
        'Existencia',
        'Mínimo',
        'Precio de Costo',
        'Precio de Venta',
        'Descuento',
        'Precio Neto Unit.',
        'Valor Total',
        'Estado',
      ],
      filtered.map((p) => {
        const mv = movementsMap.get(p.id) || { entries: 0, exits: 0 };
        const isLow = p.stock <= p.minStock;
        const discType: DiscountType = p.discountType === 'monto' ? 'monto' : 'porcentaje';
        const discVal = p.discountValue || 0;
        const netUnit = computeEffectiveUnitPrice(p.salePrice, discType, discVal);
        return [
          p.sku,
          p.name,
          p.category,
          p.unit,
          (p.warehouse || '').trim() || 'Sin asignar',
          (p.shelf || '').trim() || 'Sin asignar',
          mv.entries,
          mv.exits,
          p.stock,
          p.minStock,
          p.costPrice.toFixed(2),
          p.salePrice.toFixed(2),
          discVal > 0 ? formatDiscount(discVal, discType, sym) : '0%',
          netUnit.toFixed(2),
          (p.stock * netUnit).toFixed(2),
          isLow ? 'BAJO MÍNIMO' : 'Óptimo',
        ];
      })
    );
  };

  const totalUnitsFiltered = filtered.reduce((acc, p) => acc + p.stock, 0);
  const totalValueFiltered = filtered.reduce(
    (acc, p) =>
      acc + p.stock * computeEffectiveUnitPrice(p.salePrice, p.discountType, p.discountValue),
    0
  );
  const lowCount = filtered.filter((p) => p.stock <= p.minStock).length;

  return (
    <div className="space-y-5">
      <PrintHeader
        title="Inventario general"
        subtitle={`${filtered.length} productos listados · Alerta mínima 500 unidades`}
      />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Inventario general</h1>
          <p className="text-sm text-slate-600 mt-1">
            Existencias actualizadas automáticamente con cada ingreso y cada pedido por ruta (GTQ).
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
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nuevo producto
            </button>
          )}
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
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
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'todas' ? 'Todas las categorías' : cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'bajo', label: 'Bajo mínimo' },
              { id: 'optimo', label: 'Óptimos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStockFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                stockFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary line */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 px-1">
        <span>
          <strong className="font-semibold text-slate-900">{filtered.length}</strong> productos
        </span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">
          Total existencias: <strong className="font-semibold text-slate-900">{formatNumber(totalUnitsFiltered)} u.</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">
          Valor de venta: <strong className="font-semibold text-slate-900">{formatCurrency(totalValueFiltered, sym)}</strong>
        </span>
        {lowCount > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-red-600 font-semibold">
              {lowCount} en alerta crítica (≤ 500 u.)
            </span>
          </>
        )}
      </div>

      {/* Main Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="text-left font-semibold px-5 py-3">SKU</th>
                <th className="text-left font-semibold px-4 py-3">Producto</th>
                <th className="text-left font-semibold px-4 py-3">Categoría</th>
                <th className="text-right font-semibold px-4 py-3">Ingresos (+)</th>
                <th className="text-right font-semibold px-4 py-3">Salidas (−)</th>
                <th className="text-right font-semibold px-4 py-3">Stock actual</th>
                <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Precio de Costo</th>
                <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Precio de Venta</th>
                <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">Descuento</th>
                <th className="text-left font-semibold px-4 py-3">Estado</th>
                {isAdmin && <th className="no-print text-right font-semibold px-5 py-3">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 11 : 10} className="px-5 py-10 text-center text-slate-500">
                    No se encontraron productos con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const mv = movementsMap.get(p.id) || { entries: 0, exits: 0 };
                  const isLow = p.stock <= (p.minStock || 500);
                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        isLow ? 'bg-red-50/70 hover:bg-red-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {p.unit} · Mínimo: <span className="font-mono">{formatNumber(p.minStock)}</span>
                        </p>
                        {(p.warehouse || '').trim() || (p.shelf || '').trim() ? (
                          <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>
                              {(p.warehouse || '').trim() || 'Sin bodega'} ·{' '}
                              <span className="font-mono">{(p.shelf || '').trim() || 'Sin anaquel'}</span>
                            </span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>Sin ubicación</span>
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{p.category}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                        +{formatNumber(mv.entries)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        −{formatNumber(mv.exits)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-bold ${
                          isLow ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {formatNumber(p.stock)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {isAdmin &&
                        inlineEdit?.productId === p.id &&
                        inlineEdit.field === 'cost' ? (
                          <div className="no-print inline-flex items-center justify-end gap-1">
                            <span className="text-xs text-slate-500">{sym}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              autoFocus
                              value={inlineEdit.value}
                              onChange={(e) =>
                                setInlineEdit({ ...inlineEdit, value: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveInlineEdit();
                                if (e.key === 'Escape') setInlineEdit(null);
                              }}
                              className="w-20 px-2 py-1 text-right text-xs border border-blue-500 rounded-md bg-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                            <button
                              type="button"
                              onClick={saveInlineEdit}
                              title="Guardar precio de costo"
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              title="Cancelar"
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            onClick={() => startInlineCost(p)}
                            title="Clic para editar Precio de Costo"
                            className="font-mono tabular-nums text-slate-700 border-b border-dashed border-slate-300 hover:border-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
                          >
                            {formatCurrency(p.costPrice, sym)}
                          </button>
                        ) : (
                          formatCurrency(p.costPrice, sym)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {isAdmin &&
                        inlineEdit?.productId === p.id &&
                        inlineEdit.field === 'price' ? (
                          <div className="no-print inline-flex items-center justify-end gap-1">
                            <span className="text-xs text-slate-500">{sym}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              autoFocus
                              value={inlineEdit.value}
                              onChange={(e) =>
                                setInlineEdit({ ...inlineEdit, value: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveInlineEdit();
                                if (e.key === 'Escape') setInlineEdit(null);
                              }}
                              className="w-20 px-2 py-1 text-right text-xs border border-blue-500 rounded-md bg-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                            <button
                              type="button"
                              onClick={saveInlineEdit}
                              title="Guardar precio de venta"
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              title="Cancelar"
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            onClick={() => startInlinePrice(p)}
                            title="Clic para editar Precio de Venta"
                            className="font-mono tabular-nums text-slate-900 border-b border-dashed border-slate-300 hover:border-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
                          >
                            {formatCurrency(p.salePrice, sym)}
                          </button>
                        ) : (
                          formatCurrency(p.salePrice, sym)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {isAdmin &&
                        inlineEdit?.productId === p.id &&
                        inlineEdit.field === 'discount' ? (
                          <div className="no-print inline-flex items-center justify-end gap-1">
                            <select
                              value={inlineEdit.discountType}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  discountType: e.target.value as DiscountType,
                                })
                              }
                              aria-label="Tipo de descuento"
                              className="px-1.5 py-1 text-xs border border-blue-500 rounded-md bg-white text-slate-800"
                            >
                              <option value="porcentaje">%</option>
                              <option value="monto">{sym}</option>
                            </select>
                            <input
                              type="number"
                              min="0"
                              max={inlineEdit.discountType === 'porcentaje' ? 100 : undefined}
                              step="0.01"
                              autoFocus
                              value={inlineEdit.value}
                              onChange={(e) =>
                                setInlineEdit({ ...inlineEdit, value: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveInlineEdit();
                                if (e.key === 'Escape') setInlineEdit(null);
                              }}
                              className="w-16 px-2 py-1 text-right text-xs border border-blue-500 rounded-md bg-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                            <button
                              type="button"
                              onClick={saveInlineEdit}
                              title="Guardar descuento"
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              title="Cancelar"
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            onClick={() => startInlineDiscount(p)}
                            title="Clic para editar Descuento (% o monto)"
                            className={`font-mono tabular-nums border-b border-dashed transition-colors cursor-pointer ${
                              (p.discountValue || 0) > 0
                                ? 'text-blue-700 font-semibold border-blue-300 hover:border-blue-600'
                                : 'text-slate-500 border-slate-300 hover:border-blue-600 hover:text-blue-700'
                            }`}
                          >
                            {formatDiscount(p.discountValue, p.discountType, sym)}
                          </button>
                        ) : (
                          <span className={(p.discountValue || 0) > 0 ? 'text-blue-700 font-semibold' : 'text-slate-500'}>
                            {formatDiscount(p.discountValue, p.discountType, sym)}
                          </span>
                        )}
                        {(p.discountValue || 0) > 0 && !(inlineEdit?.productId === p.id && inlineEdit.field === 'discount') && (
                          <span className="block text-[10px] font-sans text-slate-500">
                            Neto: {formatCurrency(computeEffectiveUnitPrice(p.salePrice, p.discountType, p.discountValue), sym)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isLow ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Reponer (≤ {p.minStock})
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700">Óptimo</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="no-print px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              title="Editar producto"
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                confirm(
                                  {
                                    title: 'Eliminar producto',
                                    message: `¿Eliminar "${p.name}" del inventario general?`,
                                    confirmLabel: 'Eliminar',
                                  },
                                  () => deleteProduct(p.id)
                                );
                              }}
                              title="Eliminar producto"
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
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

      {/* Product create/edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Editar producto' : 'Nuevo producto en inventario'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SKU</label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nombre del producto
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Ej. Aceite Vegetal 900 ml"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Categoría</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unidad de medida
                  </label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="Unidad, Caja, Bolsa..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bodega</label>
                  <input
                    type="text"
                    list="inv-bodegas"
                    value={form.warehouse}
                    onChange={(e) => setForm({ ...form, warehouse: e.target.value })}
                    placeholder="Ej. Bodega A"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <datalist id="inv-bodegas">
                    {Array.from(
                      new Set(
                        dataset.products
                          .map((p) => (p.warehouse || '').trim())
                          .filter(Boolean)
                      )
                    )
                      .sort((a, b) => a.localeCompare(b))
                      .map((w) => (
                        <option key={w} value={w} />
                      ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Anaquel</label>
                  <input
                    type="text"
                    list="inv-anaqueles"
                    value={form.shelf}
                    onChange={(e) => setForm({ ...form, shelf: e.target.value })}
                    placeholder="Ej. Anaquel A-1"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <datalist id="inv-anaqueles">
                    {Array.from(
                      new Set(
                        dataset.products
                          .map((p) => (p.shelf || '').trim())
                          .filter(Boolean)
                      )
                    )
                      .sort((a, b) => a.localeCompare(b))
                      .map((s) => (
                        <option key={s} value={s} />
                      ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mín. alerta</label>
                  <input
                    type="number"
                    min="0"
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Precio de Costo ({sym})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Precio de Venta ({sym})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.salePrice}
                    onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tipo de descuento
                  </label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({ ...form, discountType: e.target.value as DiscountType })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="porcentaje">Porcentaje (%)</option>
                    <option value="monto">Monto ({sym} / u.)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Descuento ({form.discountType === 'porcentaje' ? '%' : sym})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={form.discountType === 'porcentaje' ? 100 : undefined}
                    step="0.01"
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <span className="text-[11px] text-slate-500">Precio neto / unidad</span>
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900 py-2">
                    {formatCurrency(
                      computeEffectiveUnitPrice(
                        Number(form.salePrice) || 0,
                        form.discountType,
                        Number(form.discountValue) || 0
                      ),
                      sym
                    )}
                  </span>
                </div>
              </div>

              {matchedExisting && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 space-y-0.5">
                  <p className="font-semibold">
                    Producto ya existente en inventario ({matchedExisting.sku})
                  </p>
                  <p className="text-blue-800">
                    Para evitar duplicados, únicamente se sumará la cantidad ingresada a{' '}
                    <strong>{matchedExisting.name}</strong> (Stock actual:{' '}
                    <span className="font-mono font-semibold">{formatNumber(matchedExisting.stock)}</span> u. → Nuevo:{' '}
                    <span className="font-mono font-semibold">
                      {formatNumber(matchedExisting.stock + Math.max(0, Math.floor(Number(form.stock) || 0)))}
                    </span>{' '}
                    u.).
                  </p>
                </div>
              )}

              {formError && <p className="text-xs text-red-600 font-medium">{formError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  {editing
                    ? 'Guardar cambios'
                    : matchedExisting
                    ? 'Sumar cantidad al existente'
                    : 'Crear producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
