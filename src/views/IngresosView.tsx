import React, { useMemo, useState } from 'react';
import { Lock, PackagePlus, Printer, Search, Trash2, X } from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { useConfirm } from '../components/ConfirmModal';
import { PrintHeader } from '../components/PrintHeader';
import { usePrintModal } from '../hooks/usePrintModal';
import { InventoryEntry } from '../types/roco';
import { daysFromNowISO, formatCurrency, formatDateES, formatNumber, todayISO } from '../utils/format';

export function IngresosView() {
  const { dataset, isAdmin, addEntry, deleteEntry } = useRoco();
  const confirm = useConfirm();
  const sym = dataset.settings.currencySymbol;

  const [productId, setProductId] = useState(dataset.products[0]?.id || '');
  const [quantity, setQuantity] = useState('500');
  const [unitCost, setUnitCost] = useState(String(dataset.products[0]?.costPrice ?? 0));
  const [supplier, setSupplier] = useState('');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [registerPayable, setRegisterPayable] = useState(false);
  const [dueDate, setDueDate] = useState(daysFromNowISO(15));
  const [formError, setFormError] = useState('');

  const [query, setQuery] = useState('');
  const [printEntry, setPrintEntry] = useState<InventoryEntry | null>(null);
  usePrintModal(Boolean(printEntry));

  const selectedProduct = dataset.products.find((p) => p.id === productId);

  const handleProductChange = (nextId: string) => {
    setProductId(nextId);
    const p = dataset.products.find((prod) => prod.id === nextId);
    if (p) setUnitCost(String(p.costPrice));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = addEntry({
      productId,
      quantity: Number(quantity),
      unitCost: Number(unitCost),
      supplier,
      reference,
      date,
      notes,
      registerPayable,
      dueDate,
    });
    if (!res.ok) {
      setFormError(res.error || 'No se pudo registrar el ingreso.');
      return;
    }
    setQuantity('500');
    setSupplier('');
    setReference('');
    setDate(todayISO());
    setNotes('');
    setRegisterPayable(false);
  };

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.entries.filter((e) => {
      if (!q) return true;
      return (
        e.productName.toLowerCase().includes(q) ||
        e.supplier.toLowerCase().includes(q) ||
        e.reference.toLowerCase().includes(q)
      );
    });
  }, [dataset.entries, query]);

  const totalCostPreview = (Number(quantity) || 0) * (Number(unitCost) || 0);

  const handlePrintSingle = (ent: InventoryEntry) => {
    setPrintEntry(ent);
    window.setTimeout(() => window.print(), 150);
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        title="Historial de ingresos al inventario"
        subtitle={`${filteredEntries.length} ingresos registrados`}
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Ingresos al inventario</h1>
          <p className="text-sm text-slate-600 mt-1">
            Cada ingreso registrado se suma automáticamente a las existencias del inventario general (GTQ).
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          Imprimir
        </button>
      </div>

      {/* Registration Form */}
      {isAdmin ? (
        <form
          onSubmit={handleSubmit}
          className="no-print bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
              <PackagePlus className="w-4 h-4 text-blue-600" />
              Registrar nuevo ingreso
            </h2>
            {selectedProduct && (
              <span className="text-xs text-slate-500 tabular-nums">
                Stock actual: <strong className="text-slate-900">{formatNumber(selectedProduct.stock)} u.</strong>{' '}
                → Nuevo: <strong className="text-emerald-700">{formatNumber(selectedProduct.stock + (Number(quantity) || 0))} u.</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="xl:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Producto</label>
              <select
                value={productId}
                onChange={(e) => handleProductChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                required
              >
                {dataset.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Stock: {p.stock})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cantidad a ingresar
              </label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Costo unitario ({sym})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Proveedor</label>
              <input
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Ej. Embotelladora del Valle"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Orden / Referencia
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej. OC-8860"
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Notas</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observaciones del lote..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={registerPayable}
                  onChange={(e) => setRegisterPayable(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Registrar también como deuda por pagar al proveedor
              </label>
              {registerPayable && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500">Vence:</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="px-2 py-1 border border-slate-300 rounded-md"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <span className="text-xs text-slate-600 tabular-nums">
                Total lote:{' '}
                <strong className="font-mono text-sm text-slate-900">
                  {formatCurrency(totalCostPreview, sym)}
                </strong>
              </span>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sumar al inventario
              </button>
            </div>
          </div>

          {formError && <p className="text-xs text-red-600 font-medium">{formError}</p>}
        </form>
      ) : (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-3 text-slate-600">
          <Lock className="w-5 h-5 text-slate-400 shrink-0" />
          <p className="text-sm">
            Solo lectura para <strong className="text-slate-900">Vendedor</strong>. Únicamente el
            perfil Administrador puede registrar, editar o eliminar ingresos al inventario.
          </p>
        </div>
      )}

      {/* History table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Historial de ingresos ({filteredEntries.length})
          </h2>
          <div className="no-print relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto o proveedor..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="text-left font-semibold px-5 py-3">Fecha</th>
                <th className="text-left font-semibold px-4 py-3">Referencia</th>
                <th className="text-left font-semibold px-4 py-3">Producto</th>
                <th className="text-left font-semibold px-4 py-3">Proveedor</th>
                <th className="text-right font-semibold px-4 py-3">Cantidad</th>
                <th className="text-right font-semibold px-4 py-3">Costo Unit.</th>
                <th className="text-right font-semibold px-4 py-3">Total</th>
                <th className="no-print text-right font-semibold px-5 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                    No hay ingresos registrados.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((ent) => (
                  <tr key={ent.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateES(ent.date)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {ent.reference}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{ent.productName}</p>
                      {ent.notes && <p className="text-xs text-slate-500">{ent.notes}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{ent.supplier}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      +{formatNumber(ent.quantity)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {formatCurrency(ent.unitCost, sym)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(ent.quantity * ent.unitCost, sym)}
                    </td>
                    <td className="no-print px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handlePrintSingle(ent)}
                          title="Imprimir comprobante de ingreso"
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
                                  title: 'Eliminar ingreso',
                                  message: `¿Eliminar el ingreso ${ent.reference}? Se descontarán ${ent.quantity} unidades del inventario.`,
                                  confirmLabel: 'Eliminar',
                                },
                                () => deleteEntry(ent.id)
                              );
                            }}
                            title="Eliminar ingreso"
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

      {/* Printable Entry Receipt Modal */}
      {printEntry && (
        <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl print-sheet">
            <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Comprobante de ingreso</h2>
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
                  onClick={() => setPrintEntry(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div className="border-b border-slate-900 pb-3 flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {dataset.settings.companyName}
                  </h3>
                  <p className="text-xs text-slate-600">Comprobante de Ingreso al Inventario</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold text-slate-900">{printEntry.reference}</p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    Fecha: {formatDateES(printEntry.date)}
                  </p>
                </div>
              </div>
              <div className="text-sm space-y-2">
                <p>
                  <span className="text-slate-500">Producto:</span>{' '}
                  <strong className="text-slate-900">{printEntry.productName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Proveedor:</span>{' '}
                  <strong className="text-slate-900">{printEntry.supplier}</strong>
                </p>
                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-200 tabular-nums">
                  <div>
                    <p className="text-xs text-slate-500">Cantidad</p>
                    <p className="font-mono font-bold text-emerald-700">
                      +{formatNumber(printEntry.quantity)} u.
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Costo Unit.</p>
                    <p className="font-mono font-semibold text-slate-900">
                      {formatCurrency(printEntry.unitCost, sym)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Total Lote</p>
                    <p className="font-mono font-bold text-slate-900">
                      {formatCurrency(printEntry.quantity * printEntry.unitCost, sym)}
                    </p>
                  </div>
                </div>
                {printEntry.notes && (
                  <p className="text-xs text-slate-600 pt-2">Notas: {printEntry.notes}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs text-slate-500">
                <div className="border-t border-slate-400 pt-1">Entregado por</div>
                <div className="border-t border-slate-400 pt-1">Recibido en bodega</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
