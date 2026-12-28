import React, { useState } from 'react';
import {
  Cloud,
  Download,
  Lock,
  Printer,
  RotateCcw,
  Save,
  Upload,
  Volume2,
} from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { useConfirm } from '../components/ConfirmModal';
import { PrintHeader } from '../components/PrintHeader';
import { FIRESTORE_COLLECTIONS } from '../services/dataRepository';
import { RouteInfo } from '../types/roco';

export function ConfiguracionView() {
  const {
    dataset,
    isAdmin,
    updateSettings,
    testAlertSound,
    exportBackupJson,
    importBackupJson,
    resetDemoData,
    pushToast,
  } = useRoco();
  const confirm = useConfirm();

  const [form, setForm] = useState({
    companyName: dataset.settings.companyName,
    companyTaxId: dataset.settings.companyTaxId,
    companyAddress: dataset.settings.companyAddress,
    companyPhone: dataset.settings.companyPhone,
    currencySymbol: dataset.settings.currencySymbol,
    invoicePrefix: dataset.settings.invoicePrefix,
    nextInvoiceCorrelative: String(dataset.settings.nextInvoiceCorrelative),
    defaultTaxRate: String(dataset.settings.defaultTaxRate),
    globalMinStockAlert: String(dataset.settings.globalMinStockAlert),
    soundAlertEnabled: dataset.settings.soundAlertEnabled,
    adminPin: dataset.settings.adminPin,
  });

  const [routes, setRoutes] = useState<RouteInfo[]>(dataset.settings.routes);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      ...form,
      nextInvoiceCorrelative: Math.max(1, Number(form.nextInvoiceCorrelative) || 1),
      defaultTaxRate: Math.max(0, Math.min(30, Number(form.defaultTaxRate) || 0)),
      globalMinStockAlert: Math.max(0, Number(form.globalMinStockAlert) || 500),
      adminPin: form.adminPin.trim() || 'ROCO 2026',
      routes,
    });
  };

  const handleExportJson = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo_sistema_roco_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast('success', 'Respaldo JSON descargado', 'Listo para importar o migrar a Firebase.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const res = importBackupJson(text);
      if (!res.ok) {
        pushToast('error', 'Error al importar respaldo', res.error);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <PrintHeader
        title="Configuración y directorio de 12 rutas"
        subtitle={`Empresa: ${dataset.settings.companyName} · Moneda: Quetzales (GTQ)`}
      />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Configuración</h1>
          <p className="text-sm text-slate-600 mt-1">
            Datos de empresa, moneda en quetzales (GTQ), correlativo de facturas, las 12 rutas,
            alertas sonoras y preparación para Firebase.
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

      {!isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-3 text-slate-600">
          <Lock className="w-5 h-5 text-slate-400 shrink-0" />
          <p className="text-sm">
            Solo lectura para <strong className="text-slate-900">Vendedor</strong>. Cambia a perfil
            Administrador para modificar parámetros del sistema.
          </p>
        </div>
      )}

      {/* Company & System Settings */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">Datos generales y facturación</h2>
          {isAdmin && (
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              <Save className="w-4 h-4" />
              Guardar cambios
            </button>
          )}
        </div>

        <fieldset disabled={!isAdmin} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="xl:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre de la empresa
              </label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NIT / ID Fiscal</label>
              <input
                type="text"
                value={form.companyTaxId}
                onChange={(e) => setForm({ ...form, companyTaxId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
              <input
                type="text"
                value={form.companyPhone}
                onChange={(e) => setForm({ ...form, companyPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="xl:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Dirección</label>
              <input
                type="text"
                value={form.companyAddress}
                onChange={(e) => setForm({ ...form, companyAddress: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Moneda</label>
              <select
                value={form.currencySymbol}
                onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Q">Q (Quetzales - GTQ)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                PIN Administrador
              </label>
              <input
                type="text"
                value={form.adminPin}
                onChange={(e) => setForm({ ...form, adminPin: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prefijo de factura
              </label>
              <input
                type="text"
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Próximo correlativo
              </label>
              <input
                type="number"
                min="1"
                value={form.nextInvoiceCorrelative}
                onChange={(e) => setForm({ ...form, nextInvoiceCorrelative: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Impuesto por defecto (%)
              </label>
              <input
                type="number"
                min="0"
                max="30"
                step="0.5"
                value={form.defaultTaxRate}
                onChange={(e) => setForm({ ...form, defaultTaxRate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mínimo de alerta (u.)
              </label>
              <input
                type="number"
                min="0"
                value={form.globalMinStockAlert}
                onChange={(e) => setForm({ ...form, globalMinStockAlert: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.soundAlertEnabled}
                onChange={(e) => setForm({ ...form, soundAlertEnabled: e.target.checked })}
                className="rounded border-slate-300 text-blue-600"
              />
              Reproducir sonido automático cuando un producto baje a {form.globalMinStockAlert}{' '}
              unidades o menos
            </label>
            <button
              type="button"
              onClick={testAlertSound}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
            >
              <Volume2 className="w-4 h-4" />
              Probar sonido de alerta
            </button>
          </div>

          {/* 11 Routes configuration */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Catálogo de las 12 rutas</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {routes.map((r, idx) => (
                <div
                  key={r.id}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-500 w-10">
                      {r.code}
                    </span>
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        setRoutes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={r.zone}
                      onChange={(e) =>
                        setRoutes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, zone: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Zona"
                      className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      value={r.driver}
                      onChange={(e) =>
                        setRoutes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, driver: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Piloto"
                      className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </fieldset>
      </form>

      {/* Firebase Readiness & Backup */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-slate-900 text-white shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Arquitectura preparada para Firebase
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                Todos los módulos consumen una capa desacoplada (<span className="font-mono">RocoDataRepository</span>)
                y el esquema de colecciones ya está documentado en{' '}
                <span className="font-mono">firebase-blueprint.json</span>. Cuando quieras activar
                la sincronización en la nube, solo conecta tu proyecto Firebase Firestore y cambia
                el adaptador de almacenamiento.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {Object.entries(FIRESTORE_COLLECTIONS).map(([key, path]) => (
            <div key={key} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-slate-500 capitalize">{key}</p>
              <p className="font-mono font-semibold text-slate-900 mt-0.5">{path}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-4 h-4" />
            Exportar respaldo JSON
          </button>

          {isAdmin && (
            <>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer">
                <Upload className="w-4 h-4" />
                Importar respaldo JSON
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  confirm(
                    {
                      title: 'Restaurar datos demo',
                      message:
                        '¿Restaurar todos los datos de ejemplo? Se perderán los cambios locales actuales.',
                      confirmLabel: 'Restaurar',
                    },
                    () => resetDemoData()
                  );
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg ml-auto"
              >
                <RotateCcw className="w-4 h-4" />
                Restaurar datos demo
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
