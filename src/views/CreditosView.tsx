import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Landmark,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { useConfirm } from '../components/ConfirmModal';
import { PrintHeader } from '../components/PrintHeader';
import { usePrintModal } from '../hooks/usePrintModal';
import { CreditAccount, CreditStatus, PaymentMethod, PaymentRecord } from '../types/roco';
import {
  daysFromNowISO,
  formatCurrency,
  formatDateES,
  getCreditStatusLabel,
  todayISO,
} from '../utils/format';

type TabMode = 'clientes' | 'proveedores' | 'pagos';

export function CreditosView() {
  const { dataset, isAdmin, addCredit, addPayment, deleteCredit, deletePayment } = useRoco();
  const confirm = useConfirm();
  const sym = dataset.settings.currencySymbol;

  const [tab, setTab] = useState<TabMode>('clientes');
  const [statusFilter, setStatusFilter] = useState<'todos' | CreditStatus>('todos');
  const [methodFilter, setMethodFilter] = useState<'todos' | PaymentMethod>('todos');
  const [query, setQuery] = useState('');

  // New credit / payable modal
  const [creditModalOpen, setCreditModalOpen] = useState(false);
  const [creditKind, setCreditKind] = useState<'cliente' | 'proveedor'>('cliente');
  const [creditForm, setCreditForm] = useState({
    referenceNumber: '',
    entityName: '',
    routeId: '1',
    description: '',
    issueDate: todayISO(),
    dueDate: daysFromNowISO(15),
    totalAmount: '',
    notes: '',
  });
  const [creditError, setCreditError] = useState('');

  // New payment (abono) modal
  const [paymentTarget, setPaymentTarget] = useState<CreditAccount | null>(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    method: 'efectivo' as PaymentMethod,
    transactionRef: '',
    date: todayISO(),
    notes: '',
  });
  const [payError, setPayError] = useState('');

  // Print modals for individual account statement or payment receipt
  const [printCredit, setPrintCredit] = useState<CreditAccount | null>(null);
  const [printPayment, setPrintPayment] = useState<PaymentRecord | null>(null);
  usePrintModal(Boolean(printCredit || printPayment));

  const summary = useMemo(() => {
    const clientCredits = dataset.credits.filter((c) => c.kind === 'cliente');
    const supplierDebts = dataset.credits.filter((c) => c.kind === 'proveedor');

    const pendingClients = clientCredits
      .filter((c) => c.status !== 'pagado')
      .reduce((acc, c) => acc + c.balance, 0);
    const paidClientsTotal = clientCredits
      .filter((c) => c.status === 'pagado')
      .reduce((acc, c) => acc + c.totalAmount, 0);
    const totalAbonado = dataset.payments.reduce((acc, p) => acc + p.amount, 0);
    const payablePending = supplierDebts
      .filter((c) => c.status !== 'pagado')
      .reduce((acc, c) => acc + c.balance, 0);

    // Combine cash/transfer from credit payments AND contado orders
    const payEfectivo = dataset.payments
      .filter((p) => p.method === 'efectivo')
      .reduce((acc, p) => acc + p.amount, 0);
    const payTransaccion = dataset.payments
      .filter((p) => p.method === 'transaccion')
      .reduce((acc, p) => acc + p.amount, 0);

    const contadoEfectivo = dataset.orders
      .filter((o) => o.saleType === 'contado' && o.paymentMethod === 'efectivo')
      .reduce((acc, o) => acc + o.totalAmount, 0);
    const contadoTransaccion = dataset.orders
      .filter((o) => o.saleType === 'contado' && o.paymentMethod === 'transaccion')
      .reduce((acc, o) => acc + o.totalAmount, 0);

    return {
      pendingClients,
      paidClientsTotal,
      paidClientsCount: clientCredits.filter((c) => c.status === 'pagado').length,
      pendingClientsCount: clientCredits.filter((c) => c.status !== 'pagado').length,
      totalAbonado,
      payablePending,
      payableCount: supplierDebts.filter((c) => c.status !== 'pagado').length,
      payEfectivo,
      payTransaccion,
      totalEfectivoGlobal: payEfectivo + contadoEfectivo,
      totalTransaccionGlobal: payTransaccion + contadoTransaccion,
    };
  }, [dataset.credits, dataset.payments, dataset.orders]);

  const filteredCredits = useMemo(() => {
    const targetKind = tab === 'proveedores' ? 'proveedor' : 'cliente';
    const q = query.trim().toLowerCase();
    return dataset.credits.filter((c) => {
      if (c.kind !== targetKind) return false;
      if (statusFilter !== 'todos' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.entityName.toLowerCase().includes(q) ||
        c.referenceNumber.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [dataset.credits, tab, statusFilter, query]);

  const filteredPayments = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.payments.filter((p) => {
      if (methodFilter !== 'todos' && p.method !== methodFilter) return false;
      if (!q) return true;
      return (
        p.entityName.toLowerCase().includes(q) ||
        p.referenceNumber.toLowerCase().includes(q) ||
        p.transactionRef.toLowerCase().includes(q)
      );
    });
  }, [dataset.payments, methodFilter, query]);

  const openNewCredit = (kind: 'cliente' | 'proveedor') => {
    setCreditKind(kind);
    setCreditForm({
      referenceNumber: '',
      entityName: '',
      routeId: '1',
      description: '',
      issueDate: todayISO(),
      dueDate: daysFromNowISO(15),
      totalAmount: '',
      notes: '',
    });
    setCreditError('');
    setCreditModalOpen(true);
  };

  const handleCreateCredit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreditError('');
    const res = addCredit({
      kind: creditKind,
      referenceNumber: creditForm.referenceNumber,
      entityName: creditForm.entityName,
      routeId: creditKind === 'cliente' ? Number(creditForm.routeId) : undefined,
      description: creditForm.description,
      issueDate: creditForm.issueDate,
      dueDate: creditForm.dueDate,
      totalAmount: Number(creditForm.totalAmount),
      notes: creditForm.notes,
    });
    if (!res.ok) {
      setCreditError(res.error || 'No se pudo guardar.');
      return;
    }
    setCreditModalOpen(false);
  };

  const openPaymentModal = (credit: CreditAccount) => {
    setPaymentTarget(credit);
    setPayForm({
      amount: String(credit.balance.toFixed(2)),
      method: 'efectivo',
      transactionRef: '',
      date: todayISO(),
      notes: '',
    });
    setPayError('');
  };

  const handleCreatePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    setPayError('');
    const res = addPayment({
      creditId: paymentTarget.id,
      amount: Number(payForm.amount),
      method: payForm.method,
      transactionRef: payForm.transactionRef,
      date: payForm.date,
      notes: payForm.notes,
    });
    if (!res.ok) {
      setPayError(res.error || 'Verifica los datos del abono.');
      return;
    }
    setPaymentTarget(null);
  };

  const statusTone = (status: CreditStatus) => {
    switch (status) {
      case 'pagado':
        return 'text-emerald-700 font-semibold';
      case 'vencido':
        return 'text-red-700 font-bold';
      case 'parcial':
        return 'text-blue-700 font-semibold';
      default:
        return 'text-amber-700 font-semibold';
    }
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        title="Créditos y pagos"
        subtitle={
          tab === 'clientes'
            ? 'Créditos a clientes'
            : tab === 'proveedores'
              ? 'Deudas por pagar'
              : 'Historial de abonos y pagos (Efectivo / Transacción)'
        }
      />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Créditos y pagos</h1>
          <p className="text-sm text-slate-600 mt-1">
            Control desglosado en quetzales (GTQ) de créditos pendientes, pagados, deudas por
            pagar, abonos, efectivo y transacciones.
          </p>
        </div>
        <div className="no-print flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => openNewCredit('proveedor')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Deuda por pagar
              </button>
              <button
                type="button"
                onClick={() => openNewCredit('cliente')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Nuevo crédito
              </button>
            </>
          )}
        </div>
      </div>

      {/* Breakdown KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Créditos pendientes</p>
          <p className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1.5">
            {formatCurrency(summary.pendingClients, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{summary.pendingClientsCount} cuentas</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Créditos ya pagados</p>
          <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1.5">
            {formatCurrency(summary.paidClientsTotal, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{summary.paidClientsCount} liquidadas</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Deudas por pagar</p>
          <p className="text-lg font-bold font-mono tabular-nums text-red-700 mt-1.5">
            {formatCurrency(summary.payablePending, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{summary.payableCount} proveedores</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Total abonos</p>
          <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatCurrency(summary.totalAbonado, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{dataset.payments.length} movimientos</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium inline-flex items-center gap-1">
            <Banknote className="w-3.5 h-3.5 text-emerald-600" />
            Pagos en efectivo
          </p>
          <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatCurrency(summary.payEfectivo, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            + contado: {formatCurrency(summary.totalEfectivoGlobal, sym)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium inline-flex items-center gap-1">
            <Landmark className="w-3.5 h-3.5 text-blue-600" />
            Por transacción
          </p>
          <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatCurrency(summary.payTransaccion, sym)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            + contado: {formatCurrency(summary.totalTransaccionGlobal, sym)}
          </p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start flex-wrap">
          <button
            type="button"
            onClick={() => setTab('clientes')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'clientes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Créditos clientes
          </button>
          <button
            type="button"
            onClick={() => setTab('proveedores')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'proveedores' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Deudas por pagar
          </button>
          <button
            type="button"
            onClick={() => setTab('pagos')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'pagos' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Abonos y pagos
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {tab !== 'pagos' ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todos' | CreditStatus)}
              className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="todos">Todos los estados</option>
              <option value="pendiente">Pendiente</option>
              <option value="parcial">Abono parcial</option>
              <option value="vencido">Vencido</option>
              <option value="pagado">Pagado</option>
            </select>
          ) : (
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'todos' | PaymentMethod)}
              className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="todos">Efectivo y transacción</option>
              <option value="efectivo">Solo efectivo</option>
              <option value="transaccion">Solo transacción</option>
            </select>
          )}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cliente, ref..."
              className="w-full sm:w-56 pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
            />
          </div>
        </div>
      </div>

      {/* Main Content Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {tab !== 'pagos' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Referencia</th>
                  <th className="text-left font-semibold px-4 py-3">
                    {tab === 'proveedores' ? 'Proveedor' : 'Cliente / Ruta'}
                  </th>
                  <th className="text-left font-semibold px-4 py-3">Emisión / Vence</th>
                  <th className="text-right font-semibold px-4 py-3">Total</th>
                  <th className="text-right font-semibold px-4 py-3">Abonado</th>
                  <th className="text-right font-semibold px-4 py-3">Saldo</th>
                  <th className="text-left font-semibold px-4 py-3">Estado</th>
                  <th className="no-print text-right font-semibold px-5 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCredits.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      No se encontraron registros para este filtro.
                    </td>
                  </tr>
                ) : (
                  filteredCredits.map((c) => {
                    const routeName = c.routeId
                      ? dataset.settings.routes.find((r) => r.id === c.routeId)?.name
                      : null;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {c.referenceNumber}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {c.entityName}
                            {routeName ? (
                              <span className="font-normal text-xs text-slate-500"> · {routeName}</span>
                            ) : null}
                          </p>
                          <p className="text-xs text-slate-500">{c.description}</p>
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap text-slate-600">
                          <div>{formatDateES(c.issueDate)}</div>
                          <div className={c.status === 'vencido' ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                            Vence: {formatDateES(c.dueDate)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                          {formatCurrency(c.totalAmount, sym)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                          {formatCurrency(c.paidAmount, sym)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                          {formatCurrency(c.balance, sym)}
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <span className={statusTone(c.status)}>{getCreditStatusLabel(c.status)}</span>
                        </td>
                        <td className="no-print px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPrintPayment(null);
                                setPrintCredit(c);
                                window.setTimeout(() => window.print(), 150);
                              }}
                              title="Imprimir estado de cuenta"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {isAdmin && c.balance > 0 && (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(c)}
                                className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                              >
                                Abonar
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  confirm(
                                    {
                                      title: 'Eliminar cuenta',
                                      message: `¿Eliminar "${c.entityName}" (${c.referenceNumber}) y sus abonos asociados?`,
                                      confirmLabel: 'Eliminar',
                                    },
                                    () => deleteCredit(c.id)
                                  );
                                }}
                                title="Eliminar"
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-left font-semibold px-5 py-3">Fecha</th>
                  <th className="text-left font-semibold px-4 py-3">Tipo</th>
                  <th className="text-left font-semibold px-4 py-3">Cliente / Proveedor</th>
                  <th className="text-left font-semibold px-4 py-3">Ref. Documento</th>
                  <th className="text-left font-semibold px-4 py-3">Método de pago</th>
                  <th className="text-right font-semibold px-4 py-3">Monto abonado</th>
                  <th className="no-print text-right font-semibold px-5 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      No hay pagos o abonos registrados.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateES(p.date)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-slate-600">
                        {p.creditKind === 'cliente' ? 'Abono cliente' : 'Pago a proveedor'}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.entityName}</p>
                        {p.notes && <p className="text-xs text-slate-500">{p.notes}</p>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {p.referenceNumber}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            p.method === 'transaccion'
                              ? 'text-blue-700 font-semibold'
                              : 'text-emerald-700 font-semibold'
                          }
                        >
                          {p.method === 'transaccion' ? 'Transacción' : 'Efectivo'}
                        </span>
                        {p.transactionRef && (
                          <span className="font-mono text-slate-500 ml-1.5">
                            · {p.transactionRef}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatCurrency(p.amount, sym)}
                      </td>
                      <td className="no-print px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPrintCredit(null);
                              setPrintPayment(p);
                              window.setTimeout(() => window.print(), 150);
                            }}
                            title="Imprimir recibo de pago"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                confirm(
                                  {
                                    title: 'Revertir abono',
                                    message: `¿Revertir este abono de ${formatCurrency(p.amount, sym)}? El saldo pendiente se recalculará automáticamente.`,
                                    confirmLabel: 'Revertir',
                                  },
                                  () => deletePayment(p.id)
                                );
                              }}
                              title="Revertir abono"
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
        )}
      </div>

      {/* Modal: New Credit / Debt */}
      {creditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                {creditKind === 'cliente'
                  ? 'Registrar crédito a cliente'
                  : 'Registrar deuda por pagar (proveedor)'}
              </h2>
              <button
                type="button"
                onClick={() => setCreditModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCredit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {creditKind === 'cliente' ? 'Nombre del cliente' : 'Proveedor'}
                  </label>
                  <input
                    type="text"
                    value={creditForm.entityName}
                    onChange={(e) => setCreditForm({ ...creditForm, entityName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Referencia / Factura
                  </label>
                  <input
                    type="text"
                    value={creditForm.referenceNumber}
                    onChange={(e) =>
                      setCreditForm({ ...creditForm, referenceNumber: e.target.value })
                    }
                    placeholder="Ej. FAC-000010"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Monto total ({sym})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={creditForm.totalAmount}
                    onChange={(e) => setCreditForm({ ...creditForm, totalAmount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Emisión</label>
                  <input
                    type="date"
                    value={creditForm.issueDate}
                    onChange={(e) => setCreditForm({ ...creditForm, issueDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Vence</label>
                  <input
                    type="date"
                    value={creditForm.dueDate}
                    onChange={(e) => setCreditForm({ ...creditForm, dueDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              {creditKind === 'cliente' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ruta</label>
                  <select
                    value={creditForm.routeId}
                    onChange={(e) => setCreditForm({ ...creditForm, routeId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {dataset.settings.routes.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.name} — {r.zone}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Descripción</label>
                <input
                  type="text"
                  value={creditForm.description}
                  onChange={(e) => setCreditForm({ ...creditForm, description: e.target.value })}
                  placeholder="Concepto del crédito o deuda"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {creditError && <p className="text-xs text-red-600 font-medium">{creditError}</p>}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreditModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Guardar registro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register Payment / Abono */}
      {paymentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Registrar abono / pago</h2>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePayment} className="p-6 space-y-4">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                <p className="font-semibold text-slate-900">{paymentTarget.entityName}</p>
                <p className="text-slate-600 font-mono">
                  Ref: {paymentTarget.referenceNumber} · Saldo pendiente:{' '}
                  <strong className="text-slate-900">
                    {formatCurrency(paymentTarget.balance, sym)}
                  </strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Monto ({sym})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={paymentTarget.balance}
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fecha</label>
                  <input
                    type="date"
                    value={payForm.date}
                    onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Forma de pago
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPayForm({ ...payForm, method: 'efectivo' })}
                    className={`flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg border transition-colors ${
                      payForm.method === 'efectivo'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Banknote className="w-4 h-4" />
                    Efectivo
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayForm({ ...payForm, method: 'transaccion' })}
                    className={`flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg border transition-colors ${
                      payForm.method === 'transaccion'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Landmark className="w-4 h-4" />
                    Transacción
                  </button>
                </div>
              </div>

              {payForm.method === 'transaccion' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    N.º de referencia / boleta bancaria
                  </label>
                  <input
                    type="text"
                    value={payForm.transactionRef}
                    onChange={(e) => setPayForm({ ...payForm, transactionRef: e.target.value })}
                    placeholder="Ej. TRF-889104"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notas</label>
                <input
                  type="text"
                  value={payForm.notes}
                  onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                  placeholder="Observación opcional..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {payError && <p className="text-xs text-red-600 font-medium">{payError}</p>}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Registrar pago
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Modal: Credit / Debt Statement */}
      {printCredit && (
        <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl print-sheet">
            <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Estado de cuenta</h2>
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
                  onClick={() => setPrintCredit(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex justify-between border-b-2 border-slate-900 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {dataset.settings.companyName}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {printCredit.kind === 'cliente' ? 'Estado de Crédito' : 'Deuda por Pagar'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold">{printCredit.referenceNumber}</p>
                  <p className="text-xs text-slate-600">
                    Estado: <strong>{getCreditStatusLabel(printCredit.status)}</strong>
                  </p>
                </div>
              </div>
              <div className="text-sm space-y-1.5">
                <p>
                  <span className="text-slate-500">
                    {printCredit.kind === 'cliente' ? 'Cliente:' : 'Proveedor:'}
                  </span>{' '}
                  <strong>{printCredit.entityName}</strong>
                </p>
                <p className="text-xs text-slate-600">{printCredit.description}</p>
                <p className="text-xs text-slate-600 tabular-nums">
                  Emisión: {formatDateES(printCredit.issueDate)} · Vence:{' '}
                  {formatDateES(printCredit.dueDate)}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-200 tabular-nums text-sm">
                <div>
                  <p className="text-xs text-slate-500">Total</p>
                  <p className="font-mono font-bold">{formatCurrency(printCredit.totalAmount, sym)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Abonado</p>
                  <p className="font-mono font-bold text-emerald-700">
                    {formatCurrency(printCredit.paidAmount, sym)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Saldo</p>
                  <p className="font-mono font-bold text-slate-900">
                    {formatCurrency(printCredit.balance, sym)}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs text-slate-500">
                <div className="border-t border-slate-400 pt-1">Firma responsable</div>
                <div className="border-t border-slate-400 pt-1">Firma cliente / proveedor</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Modal: Payment / Abono Receipt */}
      {printPayment && (
        <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl print-sheet">
            <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Recibo de abono / pago</h2>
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
                  onClick={() => setPrintPayment(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <div className="border-b-2 border-slate-900 pb-3 flex justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {dataset.settings.companyName}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {printPayment.creditKind === 'cliente'
                      ? 'Recibo de Abono de Cliente'
                      : 'Comprobante de Pago a Proveedor'}
                  </p>
                </div>
                <p className="text-xs text-slate-600 tabular-nums">
                  {formatDateES(printPayment.date)}
                </p>
              </div>
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-slate-500">Nombre:</span>{' '}
                  <strong>{printPayment.entityName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Referencia:</span>{' '}
                  <strong className="font-mono">{printPayment.referenceNumber}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Método:</span>{' '}
                  <strong>
                    {printPayment.method === 'transaccion' ? 'Transacción' : 'Efectivo'}
                  </strong>
                  {printPayment.transactionRef ? ` · ${printPayment.transactionRef}` : ''}
                </p>
                <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
                  <span className="font-semibold text-slate-700">Monto pagado:</span>
                  <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(printPayment.amount, sym)}
                  </span>
                </div>
                {printPayment.notes && (
                  <p className="text-xs text-slate-600 pt-1">Notas: {printPayment.notes}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs text-slate-500">
                <div className="border-t border-slate-400 pt-1">Emitido por</div>
                <div className="border-t border-slate-400 pt-1">Recibí conforme</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
