import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useRoco, BulkImportRow } from '../context/RocoContext';
import { PrintHeader } from '../components/PrintHeader';
import { AppSection, DiscountType } from '../types/roco';
import {
  findMatchingProduct,
  formatCurrency,
  formatDiscount,
  formatNumber,
  normalizeProductKey,
  todayISO,
} from '../utils/format';

interface ImportacionExcelViewProps {
  onNavigate?: (section: AppSection) => void;
}

type FieldKey =
  | 'sku'
  | 'name'
  | 'quantity'
  | 'category'
  | 'unit'
  | 'minStock'
  | 'costPrice'
  | 'salePrice'
  | 'discountType'
  | 'discountValue'
  | 'warehouse'
  | 'shelf';

type ColumnMapping = Record<FieldKey, string>;

const EMPTY_MAPPING: ColumnMapping = {
  sku: '',
  name: '',
  quantity: '',
  category: '',
  unit: '',
  minStock: '',
  costPrice: '',
  salePrice: '',
  discountType: '',
  discountValue: '',
  warehouse: '',
  shelf: '',
};

const FIELD_META: { key: FieldKey; label: string; required?: boolean; aliases: string[] }[] = [
  { key: 'sku', label: 'SKU / Código', aliases: ['sku', 'codigo', 'cod', 'code', 'clave', 'id'] },
  {
    key: 'name',
    label: 'Producto / Nombre',
    required: true,
    aliases: ['nombre', 'producto', 'articulo', 'descripcion', 'name', 'item', 'titulo'],
  },
  {
    key: 'quantity',
    label: 'Cantidad / Stock',
    required: true,
    aliases: ['cantidad', 'stock', 'existencia', 'existencias', 'unidades', 'qty', 'quantity', 'ingreso', 'cant'],
  },
  { key: 'category', label: 'Categoría', aliases: ['categoria', 'category', 'linea', 'grupo', 'rubro'] },
  { key: 'unit', label: 'Unidad', aliases: ['unidad', 'medida', 'presentacion', 'unit', 'empaque'] },
  {
    key: 'minStock',
    label: 'Stock mínimo',
    aliases: ['minimo', 'min stock', 'stock minimo', 'alerta', 'minstock', 'min'],
  },
  {
    key: 'costPrice',
    label: 'Precio de Costo',
    aliases: ['precio de costo', 'precio costo', 'costo unitario', 'p costo', 'costo', 'costprice', 'cost'],
  },
  {
    key: 'salePrice',
    label: 'Precio de Venta',
    aliases: [
      'precio de venta',
      'precio venta',
      'precio por unidad',
      'p venta',
      'venta',
      'precio unitario',
      'precio',
      'saleprice',
      'price',
    ],
  },
  {
    key: 'discountType',
    label: 'Tipo descuento',
    aliases: ['tipo de descuento', 'tipo descuento', 'discounttype', 'tipo desc'],
  },
  {
    key: 'discountValue',
    label: 'Descuento',
    aliases: ['descuento', 'desc', 'discount', 'rebaja', 'promocion'],
  },
  { key: 'warehouse', label: 'Bodega', aliases: ['bodega', 'almacen', 'warehouse', 'deposito'] },
  { key: 'shelf', label: 'Anaquel', aliases: ['anaquel', 'seccion', 'estante', 'rack', 'shelf', 'pasillo'] },
];

function detectMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = { ...EMPTY_MAPPING };
  const normalizedHeaders = headers.map((h) => ({ raw: h, key: normalizeProductKey(h) }));

  for (const field of FIELD_META) {
    let matched = '';
    for (const alias of field.aliases) {
      const exact = normalizedHeaders.find((h) => h.key === alias);
      if (exact && !Object.values(mapping).includes(exact.raw)) {
        matched = exact.raw;
        break;
      }
    }
    if (!matched) {
      for (const alias of field.aliases) {
        const partial = normalizedHeaders.find(
          (h) => h.key.includes(alias) && !Object.values(mapping).includes(h.raw)
        );
        if (partial) {
          matched = partial.raw;
          break;
        }
      }
    }
    mapping[field.key] = matched;
  }
  return mapping;
}

function parseNumberCell(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const raw = String(val ?? '').trim();
  if (!raw) return 0;
  // Remove currency symbols, spaces, percent signs
  let cleaned = raw.replace(/[Q$€£%\s]/gi, '');
  // Handle European/Latin decimal commas smartly
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts[1] && parts[1].length <= 2) {
      cleaned = cleaned.replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseDiscountCell(rawType: unknown, rawValue: unknown): {
  discountType: DiscountType;
  discountValue: number;
} {
  const typeText = normalizeProductKey(String(rawType ?? ''));
  const valText = String(rawValue ?? '').trim();
  const value = Math.max(0, parseNumberCell(valText));

  if (typeText.includes('monto') || typeText.includes('quetzal') || typeText === 'q' || typeText.includes('fijo')) {
    return { discountType: 'monto', discountValue: value };
  }
  if (typeText.includes('porc') || typeText.includes('%') || typeText.includes('pct')) {
    return { discountType: 'porcentaje', discountValue: Math.min(100, value) };
  }
  if (valText.includes('%')) {
    return { discountType: 'porcentaje', discountValue: Math.min(100, value) };
  }
  if (/[Q$]/i.test(valText)) {
    return { discountType: 'monto', discountValue: value };
  }
  return { discountType: 'porcentaje', discountValue: Math.min(100, value) };
}

interface PreviewRow {
  rowNumber: number;
  status: 'sumar' | 'crear' | 'error';
  errorMsg?: string;
  duplicateInFile?: boolean;
  existingName?: string;
  existingSku?: string;
  currentStock: number;
  projectedStock: number;
  data: BulkImportRow;
}

export function ImportacionExcelView({ onNavigate }: ImportacionExcelViewProps) {
  const { dataset, isAdmin, bulkImportProducts } = useRoco();
  const sym = dataset.settings.currencySymbol;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_MAPPING);
  const [showMapping, setShowMapping] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [parseError, setParseError] = useState('');

  // Common entry metadata
  const [supplier, setSupplier] = useState('Importación Excel');
  const [reference, setReference] = useState(`EXC-${todayISO().replace(/-/g, '')}`);
  const [entryDate, setEntryDate] = useState(todayISO());
  const [notes, setNotes] = useState('');

  const [lastSummary, setLastSummary] = useState<{
    mergedCount: number;
    createdCount: number;
    totalUnitsAdded: number;
    fileName: string;
  } | null>(null);

  const loadSheet = (wb: XLSX.WorkBook, sheetName: string) => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false,
    });
    const headerSet = new Set<string>();
    rows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
    const detectedHeaders = Array.from(headerSet).filter((h) => !h.startsWith('__EMPTY'));
    const nextHeaders = detectedHeaders.length > 0 ? detectedHeaders : Array.from(headerSet);

    setActiveSheet(sheetName);
    setRawRows(rows);
    setHeaders(nextHeaders);
    setMapping(detectMapping(nextHeaders));
    setParseError('');
  };

  const handleFile = (file: File) => {
    setParseError('');
    setLastSummary(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const buffer = ev.target?.result;
        if (!buffer) {
          setParseError('No se pudo leer el archivo seleccionado.');
          return;
        }
        const wb = XLSX.read(buffer, { type: 'array' });
        if (!wb.SheetNames.length) {
          setParseError('El archivo no contiene hojas de datos.');
          return;
        }
        setFileName(file.name);
        setWorkbook(wb);
        setSheetNames(wb.SheetNames);
        loadSheet(wb, wb.SheetNames[0]);
      } catch {
        setParseError(
          'El archivo no parece ser una hoja de Excel (.xlsx, .xls) o CSV válida.'
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleReset = () => {
    setFileName('');
    setWorkbook(null);
    setSheetNames([]);
    setActiveSheet('');
    setRawRows([]);
    setHeaders([]);
    setMapping(EMPTY_MAPPING);
    setShowMapping(false);
    setParseError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadTemplate = () => {
    const templateRows = [
      {
        SKU: 'RC-101',
        Producto: 'Agua Pura 600 ml',
        Cantidad: 250,
        Categoría: 'Bebidas',
        Unidad: 'Botella',
        'Stock mínimo': 500,
        'Precio de Costo': 2.5,
        'Precio de Venta': 4.0,
        'Tipo descuento': 'porcentaje',
        Descuento: 0,
        Bodega: 'Bodega A',
        Anaquel: 'Anaquel A-1',
      },
      {
        SKU: 'RC-999',
        Producto: 'Producto Nuevo Ejemplo',
        Cantidad: 600,
        Categoría: 'Abarrotes',
        Unidad: 'Unidad',
        'Stock mínimo': 500,
        'Precio de Costo': 12.0,
        'Precio de Venta': 16.5,
        'Tipo descuento': 'porcentaje',
        Descuento: 5,
        Bodega: 'Bodega B',
        Anaquel: 'Anaquel B-2',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(templateRows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 28 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 14 },
      { wch: 16 },
      { wch: 16 },
      { wch: 15 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
    XLSX.writeFile(wb, 'plantilla_importacion_roco.xlsx');
  };

  const preview = useMemo(() => {
    const simProducts = dataset.products.map((p) => ({
      sku: p.sku,
      name: p.name,
      stock: p.stock,
      isOriginal: true,
    }));
    const rows: PreviewRow[] = [];

    for (let i = 0; i < rawRows.length; i += 1) {
      const r = rawRows[i];
      const getVal = (key: FieldKey) => (mapping[key] ? r[mapping[key]] : '');
      const sku = String(getVal('sku') ?? '').trim();
      const name = String(getVal('name') ?? '').trim();
      const rawQty = getVal('quantity');
      const qty = Math.floor(parseNumberCell(rawQty));

      // Skip completely blank trailing lines
      if (!sku && !name && String(rawQty ?? '').trim() === '') continue;

      const { discountType, discountValue } = parseDiscountCell(
        getVal('discountType'),
        getVal('discountValue')
      );

      const data: BulkImportRow = {
        sku,
        name,
        category: String(getVal('category') ?? '').trim() || undefined,
        unit: String(getVal('unit') ?? '').trim() || undefined,
        quantity: Math.max(0, qty),
        minStock:
          mapping.minStock && String(getVal('minStock') ?? '').trim() !== ''
            ? Math.max(0, Math.floor(parseNumberCell(getVal('minStock'))))
            : undefined,
        costPrice:
          mapping.costPrice && String(getVal('costPrice') ?? '').trim() !== ''
            ? Math.max(0, parseNumberCell(getVal('costPrice')))
            : undefined,
        salePrice:
          mapping.salePrice && String(getVal('salePrice') ?? '').trim() !== ''
            ? Math.max(0, parseNumberCell(getVal('salePrice')))
            : undefined,
        discountType,
        discountValue,
        warehouse: String(getVal('warehouse') ?? '').trim() || undefined,
        shelf: String(getVal('shelf') ?? '').trim() || undefined,
      };

      if (!name) {
        rows.push({
          rowNumber: i + 2,
          status: 'error',
          errorMsg: 'Falta el nombre del producto.',
          currentStock: 0,
          projectedStock: 0,
          data,
        });
        continue;
      }

      if (qty < 0 || Number.isNaN(qty)) {
        rows.push({
          rowNumber: i + 2,
          status: 'error',
          errorMsg: 'Cantidad inválida.',
          currentStock: 0,
          projectedStock: 0,
          data,
        });
        continue;
      }

      const match = findMatchingProduct(simProducts, sku, name);
      if (match) {
        const before = match.stock;
        const after = before + qty;
        match.stock = after;
        rows.push({
          rowNumber: i + 2,
          status: 'sumar',
          duplicateInFile: !match.isOriginal,
          existingName: match.name,
          existingSku: match.sku,
          currentStock: before,
          projectedStock: after,
          data,
        });
      } else {
        simProducts.push({ sku: sku || `RC-${i + 1}`, name, stock: qty, isOriginal: false });
        rows.push({
          rowNumber: i + 2,
          status: 'crear',
          currentStock: 0,
          projectedStock: qty,
          data,
        });
      }
    }

    const validData = rows.filter((x) => x.status !== 'error').map((x) => x.data);
    const mergeCount = rows.filter((x) => x.status === 'sumar').length;
    const createCount = rows.filter((x) => x.status === 'crear').length;
    const errorCount = rows.filter((x) => x.status === 'error').length;
    const totalUnits = validData.reduce((acc, d) => acc + d.quantity, 0);

    return { rows, validData, mergeCount, createCount, errorCount, totalUnits };
  }, [rawRows, mapping, dataset.products]);

  const handleConfirmImport = () => {
    if (preview.validData.length === 0) return;
    const res = bulkImportProducts(preview.validData, {
      supplier,
      reference,
      date: entryDate,
      notes,
    });
    if (!res.ok) {
      setParseError(res.error || 'Ocurrió un error al importar los datos.');
      return;
    }
    setLastSummary({
      mergedCount: res.mergedCount,
      createdCount: res.createdCount,
      totalUnitsAdded: res.totalUnitsAdded,
      fileName,
    });
    handleReset();
  };

  return (
    <div className="space-y-5">
      <PrintHeader
        title="Importación masiva desde Excel"
        subtitle={fileName ? `Archivo: ${fileName}` : 'Carga automática al inventario general'}
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Importación masiva desde Excel
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Carga hojas de Excel (.xlsx, .xls) o CSV directamente al inventario general. Si un
            producto ya existe, solo se suma la cantidad nueva sin duplicarlo.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Descargar plantilla Excel
        </button>
      </div>

      {/* Role restriction */}
      {!isAdmin ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-3 text-slate-600">
          <Lock className="w-5 h-5 text-slate-400 shrink-0" />
          <p className="text-sm">
            Solo lectura para <strong className="text-slate-900">Vendedor</strong>. Únicamente el
            perfil Administrador puede importar hojas de Excel al inventario general.
          </p>
        </div>
      ) : (
        <>
          {/* Post-import confirmation */}
          {lastSummary && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-emerald-950">
                    Importación completada: {lastSummary.fileName}
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5 tabular-nums">
                    <strong>{lastSummary.mergedCount}</strong> productos existentes recibieron suma
                    de stock (sin duplicar) · <strong>{lastSummary.createdCount}</strong> productos
                    nuevos creados ·{' '}
                    <strong>+{formatNumber(lastSummary.totalUnitsAdded)}</strong> unidades
                    ingresadas al inventario general.
                  </p>
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventario')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Ver Inventario General
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Upload Zone */}
          {!workbook ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer border-2 border-dashed rounded-xl px-6 py-12 text-center transition-colors ${
                  isDragging
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                  }}
                />
                <div className="w-12 h-12 rounded-xl bg-blue-600/10 text-blue-700 flex items-center justify-center mx-auto mb-3">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  Arrastra tu hoja de Excel aquí o haz clic para seleccionar
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Formatos compatibles: <strong>.xlsx</strong>, <strong>.xls</strong> y{' '}
                  <strong>.csv</strong>
                </p>
              </div>

              {parseError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs text-slate-600">
                <div>
                  <p className="font-semibold text-slate-900 mb-1">Regla de no duplicación</p>
                  <p>
                    El sistema compara por <strong>SKU / Código</strong> o por{' '}
                    <strong>Nombre del producto</strong> (sin importar mayúsculas ni acentos). Si
                    ya existe, únicamente suma la nueva cantidad al stock actual y registra el
                    ingreso en el historial.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 mb-1">Columnas reconocidas</p>
                  <p>
                    Obligatorias: <strong>Producto</strong> y <strong>Cantidad</strong>. Opcionales:
                    SKU, Categoría, Unidad, Stock mínimo, Precio de Costo, Precio de Venta, Tipo
                    descuento, Descuento, Bodega y Anaquel.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* File info & common entry metadata */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{fileName}</p>
                      <p className="text-xs text-slate-500">
                        {rawRows.length} filas detectadas en la hoja{' '}
                        <strong className="text-slate-700">{activeSheet}</strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {sheetNames.length > 1 && (
                      <select
                        value={activeSheet}
                        onChange={(e) => loadSheet(workbook, e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
                      >
                        {sheetNames.map((s) => (
                          <option key={s} value={s}>
                            Hoja: {s}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowMapping((prev) => !prev)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      {showMapping ? 'Ocultar columnas' : 'Ajustar columnas'}
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Cambiar archivo
                    </button>
                  </div>
                </div>

                {/* Common import metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Proveedor / Origen
                    </label>
                    <input
                      type="text"
                      value={supplier}
                      onChange={(e) => setSupplier(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Referencia / Lote
                    </label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Fecha de ingreso
                    </label>
                    <input
                      type="date"
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Notas (opcional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej. Carga semanal bodega"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>

                {/* Optional Column Mapping Panel */}
                {showMapping && (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-800">
                      Correspondencia de columnas del Excel
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {FIELD_META.map((field) => (
                        <div key={field.key}>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {field.label}
                            {field.required && <span className="text-red-600 ml-0.5">*</span>}
                          </label>
                          <select
                            value={mapping[field.key]}
                            onChange={(e) =>
                              setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                          >
                            <option value="">— No mapear —</option>
                            {headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(!mapping.name || !mapping.quantity) && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      No se detectaron automáticamente las columnas obligatorias (
                      <strong>Producto</strong> y <strong>Cantidad</strong>). Haz clic en{' '}
                      <strong>Ajustar columnas</strong> para asignarlas.
                    </span>
                  </div>
                )}

                {parseError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{parseError}</span>
                  </div>
                )}
              </div>

              {/* Preview Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs text-slate-500 font-medium">Filas leídas</p>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {preview.rows.length}
                  </p>
                </div>
                <div className="bg-white border border-emerald-200 rounded-xl p-4">
                  <p className="text-xs text-emerald-700 font-medium">Sumar a existentes</p>
                  <p className="text-xl font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
                    {preview.mergeCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Sin duplicar registros</p>
                </div>
                <div className="bg-white border border-blue-200 rounded-xl p-4">
                  <p className="text-xs text-blue-700 font-medium">Crear nuevos</p>
                  <p className="text-xl font-bold text-blue-700 font-mono tabular-nums mt-0.5">
                    {preview.createCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Artículos no registrados</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs text-slate-500 font-medium">Total unidades (+)</p>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    +{formatNumber(preview.totalUnits)}
                  </p>
                  {preview.errorCount > 0 && (
                    <p className="text-[11px] text-red-600 font-medium">
                      {preview.errorCount} omitidas con error
                    </p>
                  )}
                </div>
              </div>

              {/* Preview Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Vista previa antes de importar
                    </h2>
                    <p className="text-xs text-slate-500">
                      Verifica qué productos recibirán suma de stock y cuáles se crearán como
                      nuevos.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={preview.validData.length === 0}
                    onClick={handleConfirmImport}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-4 h-4" />
                    Importar al inventario ({preview.validData.length})
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                      <tr>
                        <th className="text-left font-semibold px-4 py-3">Fila</th>
                        <th className="text-left font-semibold px-4 py-3">Acción</th>
                        <th className="text-left font-semibold px-4 py-3">SKU</th>
                        <th className="text-left font-semibold px-4 py-3">Producto</th>
                        <th className="text-right font-semibold px-4 py-3">Stock actual</th>
                        <th className="text-right font-semibold px-4 py-3">Cantidad (+)</th>
                        <th className="text-right font-semibold px-4 py-3">Nuevo stock</th>
                        <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                          P. Costo
                        </th>
                        <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                          P. Venta
                        </th>
                        <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                          Descuento
                        </th>
                        <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                          Ubicación
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.rows.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="px-5 py-10 text-center text-slate-500">
                            No se encontraron filas para previsualizar.
                          </td>
                        </tr>
                      ) : (
                        preview.rows.map((row) => (
                          <tr
                            key={`${row.rowNumber}-${row.data.sku}-${row.data.name}`}
                            className={
                              row.status === 'error'
                                ? 'bg-red-50/70'
                                : row.status === 'sumar'
                                ? 'bg-emerald-50/40'
                                : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                              {row.rowNumber}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              {row.status === 'sumar' ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  {row.duplicateInFile ? 'Agrupar y sumar' : 'Sumar stock'}
                                </span>
                              ) : row.status === 'crear' ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                                  <Plus className="w-3.5 h-3.5 shrink-0" />
                                  Crear nuevo
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  {row.errorMsg}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                              {row.status === 'sumar' ? row.existingSku : row.data.sku || 'Auto'}
                            </td>
                            <td className="px-4 py-2.5">
                              <p className="font-semibold text-slate-900">
                                {row.status === 'sumar' ? row.existingName : row.data.name || '—'}
                              </p>
                              {row.data.category && row.status === 'crear' && (
                                <p className="text-[11px] text-slate-500">
                                  {row.data.category} · {row.data.unit || 'Unidad'}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                              {row.status === 'error' ? '—' : formatNumber(row.currentStock)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                              {row.status === 'error' ? '—' : `+${formatNumber(row.data.quantity)}`}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                              {row.status === 'error' ? '—' : formatNumber(row.projectedStock)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                              {row.status === 'crear' && row.data.costPrice !== undefined
                                ? formatCurrency(row.data.costPrice, sym)
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-slate-900 whitespace-nowrap">
                              {row.status === 'crear' && row.data.salePrice !== undefined
                                ? formatCurrency(row.data.salePrice, sym)
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                              {row.status === 'crear' && (row.data.discountValue || 0) > 0
                                ? formatDiscount(
                                    row.data.discountValue,
                                    row.data.discountType,
                                    sym
                                  )
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                              {row.status === 'crear' &&
                              (row.data.warehouse || row.data.shelf)
                                ? `${row.data.warehouse || 'Sin bodega'} · ${row.data.shelf || 'Sin anaquel'}`
                                : '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
