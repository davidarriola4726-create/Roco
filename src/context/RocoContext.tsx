import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AuthSession,
  CreditAccount,
  DiscountType,
  InventoryEntry,
  Invoice,
  InvoiceStatus,
  PaymentMethod,
  PaymentRecord,
  Product,
  RocoDataset,
  RouteOrder,
  SystemSettings,
  UserRole,
} from '../types/roco';
import { getRepository } from '../services/dataRepository';
import { authenticateUser, loadStoredSession, saveStoredSession } from '../services/routeAuth';
import { playLowStockAlertSound, playSuccessChime } from '../utils/audioAlert';
import {
  computeCreditStatus,
  computeLineDiscount,
  daysFromNowISO,
  findMatchingProduct,
  formatCorrelative,
  makeId,
  recalculateCredit,
  round2,
  todayISO,
} from '../utils/format';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  detail?: string;
}

export interface AddEntryInput {
  productId: string;
  quantity: number;
  unitCost: number;
  supplier: string;
  reference: string;
  date: string;
  notes: string;
  registerPayable?: boolean;
  dueDate?: string;
}

export interface AddOrderInput {
  routeId: number;
  vendorName: string;
  customerName: string;
  date: string;
  items: {
    productId: string;
    quantity: number;
    costPrice?: number;
    unitPrice: number;
    discountType?: DiscountType;
    discountValue?: number;
  }[];
  saleType: 'contado' | 'credito';
  paymentMethod?: PaymentMethod;
  generateInvoice?: boolean;
  customerTaxId?: string;
  customerPhone?: string;
  customerAddress?: string;
  notes: string;
}

export interface AddInvoiceInput {
  date: string;
  routeId: number;
  customerName: string;
  customerTaxId: string;
  customerPhone: string;
  customerAddress: string;
  items: {
    productId: string;
    sku: string;
    description: string;
    quantity: number;
    costPrice?: number;
    unitPrice: number;
    discountType?: DiscountType;
    discountValue?: number;
  }[];
  taxRate: number;
  discount: number;
  saleType: 'contado' | 'credito';
  paymentMethod?: PaymentMethod;
  deductStock: boolean;
  notes: string;
}

export interface BulkImportRow {
  sku: string;
  name: string;
  category?: string;
  unit?: string;
  quantity: number;
  minStock?: number;
  costPrice?: number;
  salePrice?: number;
  discountType?: DiscountType;
  discountValue?: number;
  warehouse?: string;
  shelf?: string;
}

export interface BulkImportOptions {
  supplier?: string;
  reference?: string;
  date?: string;
  notes?: string;
}

export interface BulkImportResult extends ActionResult {
  mergedCount: number;
  createdCount: number;
  totalUnitsAdded: number;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  createdId?: string;
  alertProducts?: Product[];
  merged?: boolean;
  previousStock?: number;
  newStock?: number;
}

interface RocoContextValue {
  dataset: RocoDataset;
  session: AuthSession | null;
  role: UserRole;
  isAdmin: boolean;
  activeRouteId: number | null;
  lowStockProducts: Product[];
  toasts: ToastMessage[];
  storageMode: 'local' | 'firebase';
  soundMuted: boolean;
  setSoundMuted: (muted: boolean) => void;
  testAlertSound: () => void;
  login: (username: string, password: string) => ActionResult;
  logout: () => void;
  switchRole: (nextRole: UserRole, pin?: string) => ActionResult;
  dismissToast: (id: string) => void;
  pushToast: (type: ToastMessage['type'], title: string, detail?: string) => void;

  // Products (Admin only for mutations)
  addProduct: (input: Omit<Product, 'id' | 'updatedAt'>) => ActionResult;
  bulkImportProducts: (rows: BulkImportRow[], options?: BulkImportOptions) => BulkImportResult;
  updateProduct: (id: string, patch: Partial<Omit<Product, 'id'>>) => ActionResult;
  deleteProduct: (id: string) => ActionResult;

  // Inventory Entries (Admin only)
  addEntry: (input: AddEntryInput) => ActionResult;
  updateEntry: (id: string, patch: Partial<AddEntryInput>) => ActionResult;
  deleteEntry: (id: string) => ActionResult;

  // Route Orders (Admin & Vendedor can create; Admin only edit/delete)
  addOrder: (input: AddOrderInput) => ActionResult;
  updateOrderVendorName: (id: string, vendorName: string) => ActionResult;
  deleteOrder: (id: string) => ActionResult;

  // Credits & Debts (Admin only)
  addCredit: (input: {
    kind: 'cliente' | 'proveedor';
    referenceNumber: string;
    entityName: string;
    routeId?: number;
    description: string;
    issueDate: string;
    dueDate: string;
    totalAmount: number;
    notes: string;
  }) => ActionResult;
  updateCredit: (id: string, patch: Partial<CreditAccount>) => ActionResult;
  deleteCredit: (id: string) => ActionResult;

  // Payments / Abonos (Admin only)
  addPayment: (input: {
    creditId: string;
    amount: number;
    method: PaymentMethod;
    transactionRef: string;
    date: string;
    notes: string;
  }) => ActionResult;
  deletePayment: (id: string) => ActionResult;

  // Invoices (Admin & Vendedor can create; Admin only edit/delete)
  addInvoice: (input: AddInvoiceInput) => ActionResult;
  updateInvoiceStatus: (id: string, status: InvoiceStatus) => ActionResult;
  deleteInvoice: (id: string) => ActionResult;

  // Settings & Data Management (Admin only)
  updateSettings: (patch: Partial<SystemSettings>) => ActionResult;
  exportBackupJson: () => string;
  importBackupJson: (raw: string) => ActionResult;
  resetDemoData: () => ActionResult;
}

const RocoContext = createContext<RocoContextValue | null>(null);

export function RocoProvider({ children }: { children: React.ReactNode }) {
  const repo = useMemo(() => getRepository(), []);
  const [dataset, setDataset] = useState<RocoDataset>(() => repo.load());
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());
  const role: UserRole = session?.role === 'admin' ? 'admin' : 'vendedor';
  const activeRouteId: number | null = session?.routeId ?? null;
  const [soundMuted, setSoundMuted] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const mountedRef = useRef(false);

  // Persist every dataset update to repository
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    repo.save(dataset);
  }, [dataset, repo]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, detail?: string) => {
      const id = makeId('toast');
      setToasts((prev) => [...prev.slice(-4), { id, type, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, type === 'warning' || type === 'error' ? 6500 : 4000);
    },
    []
  );

  const lowStockProducts = useMemo(() => {
    return dataset.products
      .filter((p) => p.stock <= (p.minStock || dataset.settings.globalMinStockAlert || 500))
      .sort((a, b) => a.stock - b.stock);
  }, [dataset.products, dataset.settings.globalMinStockAlert]);

  const triggerLowStockAlert = useCallback(
    (items: Product[]) => {
      if (items.length === 0) return;
      if (dataset.settings.soundAlertEnabled && !soundMuted) {
        playLowStockAlertSound();
      }
      const names = items.map((p) => `${p.name} (${p.stock} u.)`).join(', ');
      pushToast(
        'warning',
        `Alerta de reposición: ${items.length} ${items.length === 1 ? 'producto' : 'productos'} en mínimo`,
        names
      );
    },
    [dataset.settings.soundAlertEnabled, soundMuted, pushToast]
  );

  const testAlertSound = useCallback(() => {
    const played = playLowStockAlertSound();
    if (played) {
      pushToast('info', 'Sonido de alerta reproducido', 'Se activará automáticamente cuando un producto llegue a 500 unidades o menos.');
    } else {
      pushToast('warning', 'Audio bloqueado por el navegador', 'Interactúa con la página e intenta nuevamente.');
    }
  }, [pushToast]);

  const login = useCallback(
    (username: string, password: string): ActionResult => {
      const result = authenticateUser(username, password, dataset.settings.adminPin || 'ROCO 2026');
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      setSession(result.session);
      saveStoredSession(result.session);
      pushToast(
        result.session.role === 'admin' ? 'success' : 'info',
        `Sesión iniciada: ${result.session.username}`,
        result.session.role === 'admin'
          ? 'Acceso completo habilitado.'
          : 'Puedes consultar, registrar pedidos y facturas, e imprimir.'
      );
      return { ok: true };
    },
    [dataset.settings.adminPin, pushToast]
  );

  const logout = useCallback(() => {
    setSession(null);
    saveStoredSession(null);
  }, []);

  const switchRole = useCallback(
    (nextRole: UserRole, pin?: string): ActionResult => {
      if (nextRole === 'vendedor') {
        const next: AuthSession = {
          role: 'vendedor',
          username: 'Ruta 1',
          routeId: 1,
          routeName: 'Ruta 1',
          loggedInAt: new Date().toISOString(),
        };
        setSession(next);
        saveStoredSession(next);
        pushToast('info', 'Sesión cambiada a Ruta 1 (Vendedor)');
        return { ok: true };
      }
      const requiredPin = dataset.settings.adminPin || 'ROCO 2026';
      if (pin !== requiredPin) {
        return { ok: false, error: 'PIN de Administrador incorrecto.' };
      }
      const next: AuthSession = {
        role: 'admin',
        username: 'Administrador',
        loggedInAt: new Date().toISOString(),
      };
      setSession(next);
      saveStoredSession(next);
      pushToast('success', 'Modo Administrador activado', 'Acceso completo habilitado.');
      return { ok: true };
    },
    [dataset.settings.adminPin, pushToast]
  );

  const requireAdmin = useCallback((): ActionResult | null => {
    if (role !== 'admin') {
      const msg = 'Acción restringida: el perfil Vendedor no puede realizar este cambio.';
      pushToast('error', 'Sin permiso', msg);
      return { ok: false, error: msg };
    }
    return null;
  }, [role, pushToast]);

  // PRODUCTS
  const addProduct = useCallback(
    (input: Omit<Product, 'id' | 'updatedAt'>): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      if (!input.name.trim()) return { ok: false, error: 'El nombre del producto es obligatorio.' };
      const now = new Date().toISOString();
      const addedQty = Math.max(0, Math.floor(Number(input.stock) || 0));

      // Regla fundamental: si el producto ya existe (mismo SKU o nombre), solo sumar la cantidad sin duplicar
      const existing = findMatchingProduct(dataset.products, input.sku, input.name);
      if (existing) {
        const nextStock = existing.stock + addedQty;
        const entry: InventoryEntry | null =
          addedQty > 0
            ? {
                id: makeId('ent'),
                productId: existing.id,
                productName: existing.name,
                quantity: addedQty,
                unitCost: existing.costPrice,
                supplier: 'Ingreso manual',
                reference: `MAN-${Date.now().toString().slice(-5)}`,
                date: todayISO(),
                notes: 'Cantidad sumada a producto existente (sin duplicar)',
                createdBy: role,
                createdAt: now,
              }
            : null;
        setDataset((prev) => ({
          ...prev,
          products: prev.products.map((p) =>
            p.id === existing.id ? { ...p, stock: p.stock + addedQty, updatedAt: now } : p
          ),
          entries: entry ? [entry, ...prev.entries] : prev.entries,
        }));
        if (addedQty > 0) {
          playSuccessChime();
          pushToast(
            'success',
            'Cantidad sumada al producto existente',
            `+${addedQty} u. a "${existing.name}" (Stock total: ${nextStock} u.) — sin duplicar`
          );
        } else {
          pushToast(
            'info',
            'El producto ya existe en el inventario',
            `"${existing.name}" no se duplicó (Stock actual: ${existing.stock} u.)`
          );
        }
        return {
          ok: true,
          createdId: existing.id,
          merged: true,
          previousStock: existing.stock,
          newStock: nextStock,
        };
      }

      const product: Product = {
        ...input,
        id: makeId('prod'),
        sku: input.sku.trim() || `RC-${Math.floor(100 + Math.random() * 900)}`,
        name: input.name.trim(),
        stock: addedQty,
        minStock: Math.max(0, Math.floor(Number(input.minStock) || dataset.settings.globalMinStockAlert || 500)),
        costPrice: round2(Math.max(0, Number(input.costPrice) || 0)),
        salePrice: round2(Math.max(0, Number(input.salePrice) || 0)),
        discountType: input.discountType === 'monto' ? 'monto' : 'porcentaje',
        discountValue:
          input.discountType === 'monto'
            ? round2(Math.max(0, Number(input.discountValue) || 0))
            : round2(Math.min(100, Math.max(0, Number(input.discountValue) || 0))),
        warehouse: input.warehouse?.trim() || '',
        shelf: input.shelf?.trim() || '',
        updatedAt: now,
      };
      setDataset((prev) => ({
        ...prev,
        products: [...prev.products, product],
      }));
      if (product.stock <= product.minStock) {
        triggerLowStockAlert([product]);
      } else {
        playSuccessChime();
        pushToast('success', 'Producto creado', product.name);
      }
      return { ok: true, createdId: product.id, merged: false, previousStock: 0, newStock: product.stock };
    },
    [dataset.products, dataset.settings.globalMinStockAlert, pushToast, requireAdmin, role, triggerLowStockAlert]
  );

  const bulkImportProducts = useCallback(
    (rows: BulkImportRow[], options?: BulkImportOptions): BulkImportResult => {
      const denied = requireAdmin();
      if (denied) return { ...denied, mergedCount: 0, createdCount: 0, totalUnitsAdded: 0 };

      const validRows = rows.filter((r) => (r.name || '').trim().length > 0);
      if (validRows.length === 0) {
        return {
          ok: false,
          error: 'No hay filas válidas con nombre de producto para importar.',
          mergedCount: 0,
          createdCount: 0,
          totalUnitsAdded: 0,
        };
      }

      const now = new Date().toISOString();
      const entryDate = options?.date || todayISO();
      const supplier = options?.supplier?.trim() || 'Importación Excel';
      const baseRef = options?.reference?.trim() || `EXC-${entryDate.replace(/-/g, '')}`;
      const baseNotes = options?.notes?.trim() || '';

      const workingProducts: Product[] = dataset.products.map((p) => ({ ...p }));
      const existingOriginalIds = new Set(dataset.products.map((p) => p.id));
      const newEntries: InventoryEntry[] = [];
      const mergedExistingIds = new Set<string>();
      const createdNewIds = new Set<string>();
      const lowCreated: Product[] = [];
      let totalUnitsAdded = 0;

      for (let i = 0; i < validRows.length; i += 1) {
        const row = validRows[i];
        const qty = Math.max(0, Math.floor(Number(row.quantity) || 0));
        const cleanSku = (row.sku || '').trim();
        const cleanName = (row.name || '').trim();

        const match = findMatchingProduct(workingProducts, cleanSku, cleanName);
        if (match) {
          match.stock += qty;
          match.updatedAt = now;
          if (existingOriginalIds.has(match.id)) {
            mergedExistingIds.add(match.id);
          }
          if (qty > 0) {
            totalUnitsAdded += qty;
            newEntries.push({
              id: makeId('ent'),
              productId: match.id,
              productName: match.name,
              quantity: qty,
              unitCost: match.costPrice,
              supplier,
              reference: baseRef,
              date: entryDate,
              notes: baseNotes || 'Importación Excel (stock sumado sin duplicar)',
              createdBy: role,
              createdAt: now,
            });
          }
        } else {
          const discType: DiscountType = row.discountType === 'monto' ? 'monto' : 'porcentaje';
          const rawDisc = Math.max(0, Number(row.discountValue) || 0);
          const newProd: Product = {
            id: makeId('prod'),
            sku: cleanSku || `RC-${Math.floor(100 + Math.random() * 899)}-${i + 1}`,
            name: cleanName,
            category: (row.category || '').trim() || 'General',
            unit: (row.unit || '').trim() || 'Unidad',
            stock: qty,
            minStock: Math.max(
              0,
              Math.floor(
                row.minStock !== undefined && Number.isFinite(row.minStock)
                  ? row.minStock
                  : dataset.settings.globalMinStockAlert || 500
              )
            ),
            costPrice: round2(Math.max(0, Number(row.costPrice) || 0)),
            salePrice: round2(Math.max(0, Number(row.salePrice) || 0)),
            discountType: discType,
            discountValue:
              discType === 'monto' ? round2(rawDisc) : round2(Math.min(100, rawDisc)),
            warehouse: (row.warehouse || '').trim(),
            shelf: (row.shelf || '').trim(),
            updatedAt: now,
          };
          workingProducts.push(newProd);
          createdNewIds.add(newProd.id);
          if (qty > 0) {
            totalUnitsAdded += qty;
            newEntries.push({
              id: makeId('ent'),
              productId: newProd.id,
              productName: newProd.name,
              quantity: qty,
              unitCost: newProd.costPrice,
              supplier,
              reference: baseRef,
              date: entryDate,
              notes: baseNotes || 'Importación Excel (producto nuevo)',
              createdBy: role,
              createdAt: now,
            });
          }
        }
      }

      createdNewIds.forEach((id) => {
        const p = workingProducts.find((item) => item.id === id);
        if (p && p.stock <= p.minStock) lowCreated.push(p);
      });

      setDataset((prev) => ({
        ...prev,
        products: workingProducts,
        entries: [...newEntries.reverse(), ...prev.entries],
      }));

      const mergedCount = mergedExistingIds.size;
      const createdCount = createdNewIds.size;
      if (lowCreated.length > 0) {
        triggerLowStockAlert(lowCreated);
      } else {
        playSuccessChime();
      }
      pushToast(
        'success',
        'Importación de Excel completada',
        `${mergedCount} existentes sumados · ${createdCount} nuevos creados · +${totalUnitsAdded.toLocaleString('es-ES')} u.`
      );

      return {
        ok: true,
        mergedCount,
        createdCount,
        totalUnitsAdded,
        alertProducts: lowCreated,
      };
    },
    [dataset.products, dataset.settings.globalMinStockAlert, pushToast, requireAdmin, role, triggerLowStockAlert]
  );

  const updateProduct = useCallback(
    (id: string, patch: Partial<Omit<Product, 'id'>>): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const now = new Date().toISOString();
      let triggered: Product | null = null;
      setDataset((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          const next: Product = {
            ...p,
            ...patch,
            stock: patch.stock !== undefined ? Math.max(0, Math.floor(Number(patch.stock))) : p.stock,
            minStock: patch.minStock !== undefined ? Math.max(0, Math.floor(Number(patch.minStock))) : p.minStock,
            costPrice: patch.costPrice !== undefined ? round2(Math.max(0, Number(patch.costPrice))) : p.costPrice,
            salePrice: patch.salePrice !== undefined ? round2(Math.max(0, Number(patch.salePrice))) : p.salePrice,
            discountType:
              patch.discountType !== undefined
                ? patch.discountType === 'monto'
                  ? 'monto'
                  : 'porcentaje'
                : p.discountType || 'porcentaje',
            discountValue: (() => {
              const nextType =
                patch.discountType !== undefined
                  ? patch.discountType
                  : p.discountType || 'porcentaje';
              const rawVal =
                patch.discountValue !== undefined
                  ? Number(patch.discountValue) || 0
                  : Number(p.discountValue) || 0;
              return nextType === 'monto'
                ? round2(Math.max(0, rawVal))
                : round2(Math.min(100, Math.max(0, rawVal)));
            })(),
            warehouse:
              patch.warehouse !== undefined ? patch.warehouse.trim() : p.warehouse || '',
            shelf: patch.shelf !== undefined ? patch.shelf.trim() : p.shelf || '',
            updatedAt: now,
          };
          if (next.stock <= next.minStock && p.stock > p.minStock) {
            triggered = next;
          }
          return next;
        }),
      }));
      if (triggered) {
        triggerLowStockAlert([triggered]);
      } else {
        pushToast('success', 'Producto actualizado');
      }
      return { ok: true };
    },
    [pushToast, requireAdmin, triggerLowStockAlert]
  );

  const deleteProduct = useCallback(
    (id: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      setDataset((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== id),
      }));
      pushToast('info', 'Producto eliminado del inventario');
      return { ok: true };
    },
    [pushToast, requireAdmin]
  );

  // INVENTORY ENTRIES
  const addEntry = useCallback(
    (input: AddEntryInput): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const qty = Math.floor(Number(input.quantity) || 0);
      if (qty <= 0) return { ok: false, error: 'La cantidad de ingreso debe ser mayor que 0.' };
      const product = dataset.products.find((p) => p.id === input.productId);
      if (!product) return { ok: false, error: 'Selecciona un producto válido.' };

      const now = new Date().toISOString();
      const entry: InventoryEntry = {
        id: makeId('ent'),
        productId: product.id,
        productName: product.name,
        quantity: qty,
        unitCost: round2(Math.max(0, Number(input.unitCost) || product.costPrice)),
        supplier: input.supplier.trim() || 'Proveedor general',
        reference: input.reference.trim() || `ING-${Date.now().toString().slice(-5)}`,
        date: input.date || todayISO(),
        notes: input.notes.trim(),
        createdBy: role,
        createdAt: now,
      };

      const totalCost = round2(entry.quantity * entry.unitCost);
      let payable: CreditAccount | null = null;
      if (input.registerPayable && totalCost > 0) {
        payable = {
          id: makeId('crd'),
          kind: 'proveedor',
          referenceNumber: entry.reference,
          entityName: entry.supplier,
          description: `Ingreso ${entry.quantity} u. · ${entry.productName}`,
          issueDate: entry.date,
          dueDate: input.dueDate || daysFromNowISO(15),
          totalAmount: totalCost,
          paidAmount: 0,
          balance: totalCost,
          status: computeCreditStatus(totalCost, 0, input.dueDate || daysFromNowISO(15)),
          notes: entry.notes,
          createdBy: role,
          createdAt: now,
          updatedAt: now,
        };
      }

      setDataset((prev) => ({
        ...prev,
        entries: [entry, ...prev.entries],
        products: prev.products.map((p) =>
          p.id === product.id
            ? { ...p, stock: p.stock + qty, costPrice: entry.unitCost, updatedAt: now }
            : p
        ),
        credits: payable ? [payable, ...prev.credits] : prev.credits,
      }));

      playSuccessChime();
      pushToast(
        'success',
        `Ingreso sumado al inventario`,
        `+${qty} unidades de ${product.name}`
      );
      return { ok: true, createdId: entry.id };
    },
    [dataset.products, pushToast, requireAdmin, role]
  );

  const updateEntry = useCallback(
    (id: string, patch: Partial<AddEntryInput>): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const oldEntry = dataset.entries.find((e) => e.id === id);
      if (!oldEntry) return { ok: false, error: 'Ingreso no encontrado.' };
      const newQty =
        patch.quantity !== undefined ? Math.floor(Number(patch.quantity) || 0) : oldEntry.quantity;
      if (newQty <= 0) return { ok: false, error: 'La cantidad debe ser mayor que 0.' };
      const delta = newQty - oldEntry.quantity;
      const now = new Date().toISOString();
      let triggered: Product | null = null;

      setDataset((prev) => ({
        ...prev,
        entries: prev.entries.map((e) =>
          e.id === id
            ? {
                ...e,
                quantity: newQty,
                unitCost: patch.unitCost !== undefined ? round2(Number(patch.unitCost)) : e.unitCost,
                supplier: patch.supplier !== undefined ? patch.supplier : e.supplier,
                reference: patch.reference !== undefined ? patch.reference : e.reference,
                date: patch.date !== undefined ? patch.date : e.date,
                notes: patch.notes !== undefined ? patch.notes : e.notes,
              }
            : e
        ),
        products: prev.products.map((p) => {
          if (p.id !== oldEntry.productId) return p;
          const nextStock = Math.max(0, p.stock + delta);
          const updated = { ...p, stock: nextStock, updatedAt: now };
          if (nextStock <= p.minStock && p.stock > p.minStock) triggered = updated;
          return updated;
        }),
      }));

      if (triggered) triggerLowStockAlert([triggered]);
      else pushToast('success', 'Ingreso actualizado y stock ajustado');
      return { ok: true };
    },
    [dataset.entries, pushToast, requireAdmin, triggerLowStockAlert]
  );

  const deleteEntry = useCallback(
    (id: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const entry = dataset.entries.find((e) => e.id === id);
      if (!entry) return { ok: false, error: 'Ingreso no encontrado.' };
      const now = new Date().toISOString();
      let triggered: Product | null = null;

      setDataset((prev) => ({
        ...prev,
        entries: prev.entries.filter((e) => e.id !== id),
        products: prev.products.map((p) => {
          if (p.id !== entry.productId) return p;
          const nextStock = Math.max(0, p.stock - entry.quantity);
          const updated = { ...p, stock: nextStock, updatedAt: now };
          if (nextStock <= p.minStock) triggered = updated;
          return updated;
        }),
      }));

      if (triggered) triggerLowStockAlert([triggered]);
      else pushToast('info', 'Ingreso eliminado y stock descontado');
      return { ok: true };
    },
    [dataset.entries, pushToast, requireAdmin, triggerLowStockAlert]
  );

  // ORDERS (11 ROUTES) - Allowed for BOTH Admin and Vendedor to create
  const addOrder = useCallback(
    (input: AddOrderInput): ActionResult => {
      if (!input.customerName.trim()) {
        return { ok: false, error: 'Ingresa el nombre del cliente o negocio.' };
      }
      if (!input.items.length) {
        return { ok: false, error: 'Agrega al menos un producto al pedido.' };
      }

      // Aggregate requested quantities per product to validate stock accurately
      const qtyByProduct = new Map<string, number>();
      for (const line of input.items) {
        const q = Math.floor(Number(line.quantity) || 0);
        if (q <= 0) return { ok: false, error: 'Todas las cantidades deben ser mayores a 0.' };
        qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) || 0) + q);
      }

      for (const [productId, reqQty] of qtyByProduct.entries()) {
        const product = dataset.products.find((p) => p.id === productId);
        if (!product) return { ok: false, error: 'Uno de los productos seleccionados no existe.' };
        if (product.stock < reqQty) {
          return {
            ok: false,
            error: `Stock insuficiente para ${product.name}. Disponible: ${product.stock} u., solicitado: ${reqQty} u.`,
          };
        }
      }

      const route = dataset.settings.routes.find((r) => r.id === input.routeId);
      const routeName = route ? route.name : `Ruta ${input.routeId}`;
      const now = new Date().toISOString();
      const orderNum = formatCorrelative('PED', dataset.settings.nextOrderCorrelative);
      const orderId = makeId('ord');

      const orderItems = input.items.map((line) => {
        const p = dataset.products.find((prod) => prod.id === line.productId)!;
        const qty = Math.floor(Number(line.quantity));
        const costPrice = round2(
          line.costPrice !== undefined ? Math.max(0, Number(line.costPrice) || 0) : p.costPrice
        );
        const price = round2(Number(line.unitPrice) || p.salePrice);
        const discountType: DiscountType =
          line.discountType !== undefined
            ? line.discountType === 'monto'
              ? 'monto'
              : 'porcentaje'
            : p.discountType === 'monto'
              ? 'monto'
              : 'porcentaje';
        const rawDiscVal =
          line.discountValue !== undefined
            ? Math.max(0, Number(line.discountValue) || 0)
            : Math.max(0, Number(p.discountValue) || 0);
        const discountValue =
          discountType === 'monto' ? round2(rawDiscVal) : round2(Math.min(100, rawDiscVal));
        const discountAmount = computeLineDiscount(price, qty, discountType, discountValue);
        return {
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          quantity: qty,
          costPrice,
          unitPrice: price,
          discountType,
          discountValue,
          discountAmount,
          subtotal: round2(qty * price - discountAmount),
        };
      });

      const totalUnits = orderItems.reduce((acc, i) => acc + i.quantity, 0);
      const totalAmount = round2(orderItems.reduce((acc, i) => acc + i.subtotal, 0));

      let invoice: Invoice | null = null;
      let nextInvCorr = dataset.settings.nextInvoiceCorrelative;
      if (input.generateInvoice) {
        const invNum = formatCorrelative(dataset.settings.invoicePrefix, nextInvCorr);
        const taxRate = dataset.settings.defaultTaxRate || 0;
        const taxAmount = round2(totalAmount * (taxRate / 100));
        const grandTotal = round2(totalAmount + taxAmount);
        invoice = {
          id: makeId('inv'),
          invoiceNumber: invNum,
          correlative: nextInvCorr,
          date: input.date || todayISO(),
          routeId: input.routeId,
          routeName,
          customerName: input.customerName.trim(),
          customerTaxId: input.customerTaxId?.trim() || 'CF',
          customerPhone: input.customerPhone?.trim() || '',
          customerAddress: input.customerAddress?.trim() || '',
          items: orderItems.map((oi) => ({
            productId: oi.productId,
            sku: oi.sku,
            description: oi.productName,
            quantity: oi.quantity,
            costPrice: oi.costPrice,
            unitPrice: oi.unitPrice,
            discountType: oi.discountType,
            discountValue: oi.discountValue,
            discountAmount: oi.discountAmount,
            subtotal: oi.subtotal,
          })),
          subtotal: totalAmount,
          taxRate,
          taxAmount,
          discount: 0,
          total: grandTotal,
          saleType: input.saleType,
          paymentMethod: input.saleType === 'contado' ? input.paymentMethod || 'efectivo' : undefined,
          status: input.saleType === 'contado' ? 'pagada' : 'emitida',
          linkedOrderId: orderId,
          notes: input.notes.trim(),
          createdBy: role,
          createdAt: now,
        };
        nextInvCorr += 1;
      }

      const order: RouteOrder = {
        id: orderId,
        orderNumber: orderNum,
        routeId: input.routeId,
        routeName,
        vendorName: input.vendorName.trim() || route?.driver || 'Vendedor',
        customerName: input.customerName.trim(),
        date: input.date || todayISO(),
        items: orderItems,
        totalUnits,
        totalAmount,
        saleType: input.saleType,
        paymentMethod: input.saleType === 'contado' ? input.paymentMethod || 'efectivo' : undefined,
        invoiceId: invoice?.id,
        invoiceNumber: invoice?.invoiceNumber,
        notes: input.notes.trim(),
        createdBy: role,
        createdAt: now,
      };

      let creditAccount: CreditAccount | null = null;
      if (input.saleType === 'credito') {
        const dueDate = daysFromNowISO(15);
        creditAccount = {
          id: makeId('crd'),
          kind: 'cliente',
          referenceNumber: invoice ? invoice.invoiceNumber : orderNum,
          entityName: input.customerName.trim(),
          routeId: input.routeId,
          description: `Pedido ${orderNum} · ${routeName}`,
          issueDate: order.date,
          dueDate,
          totalAmount: invoice ? invoice.total : totalAmount,
          paidAmount: 0,
          balance: invoice ? invoice.total : totalAmount,
          status: computeCreditStatus(invoice ? invoice.total : totalAmount, 0, dueDate),
          linkedOrderId: orderId,
          linkedInvoiceId: invoice?.id,
          notes: input.notes.trim(),
          createdBy: role,
          createdAt: now,
          updatedAt: now,
        };
      }

      const newlyCritical: Product[] = [];
      const updatedProducts = dataset.products.map((p) => {
        const deduct = qtyByProduct.get(p.id) || 0;
        if (deduct <= 0) return p;
        const nextStock = Math.max(0, p.stock - deduct);
        const updated = { ...p, stock: nextStock, updatedAt: now };
        if (nextStock <= p.minStock) {
          newlyCritical.push(updated);
        }
        return updated;
      });

      setDataset((prev) => ({
        ...prev,
        products: updatedProducts,
        orders: [order, ...prev.orders],
        invoices: invoice ? [invoice, ...prev.invoices] : prev.invoices,
        credits: creditAccount ? [creditAccount, ...prev.credits] : prev.credits,
        settings: {
          ...prev.settings,
          nextOrderCorrelative: prev.settings.nextOrderCorrelative + 1,
          nextInvoiceCorrelative: nextInvCorr,
        },
      }));

      if (newlyCritical.length > 0) {
        triggerLowStockAlert(newlyCritical);
      } else {
        playSuccessChime();
      }
      pushToast(
        'success',
        `Pedido ${orderNum} registrado (${routeName})`,
        `-${totalUnits} u. descontadas del inventario${invoice ? ` · Factura ${invoice.invoiceNumber}` : ''}`
      );
      return { ok: true, createdId: orderId, alertProducts: newlyCritical };
    },
    [dataset.products, dataset.settings, pushToast, role, triggerLowStockAlert]
  );

  const updateOrderVendorName = useCallback(
    (id: string, vendorName: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const clean = vendorName.trim();
      if (!clean) return { ok: false, error: 'El nombre del vendedor no puede estar vacío.' };
      setDataset((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === id ? { ...o, vendorName: clean } : o)),
      }));
      pushToast('success', 'Vendedor actualizado en el pedido', clean);
      return { ok: true };
    },
    [pushToast, requireAdmin]
  );

  const deleteOrder = useCallback(
    (id: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const order = dataset.orders.find((o) => o.id === id);
      if (!order) return { ok: false, error: 'Pedido no encontrado.' };
      const now = new Date().toISOString();

      const restoreByProduct = new Map<string, number>();
      for (const item of order.items) {
        restoreByProduct.set(item.productId, (restoreByProduct.get(item.productId) || 0) + item.quantity);
      }

      setDataset((prev) => ({
        ...prev,
        orders: prev.orders.filter((o) => o.id !== id),
        products: prev.products.map((p) => {
          const add = restoreByProduct.get(p.id) || 0;
          return add > 0 ? { ...p, stock: p.stock + add, updatedAt: now } : p;
        }),
      }));
      pushToast('info', `Pedido ${order.orderNumber} eliminado`, 'Las unidades fueron devueltas al inventario.');
      return { ok: true };
    },
    [dataset.orders, pushToast, requireAdmin]
  );

  // CREDITS & DEBTS (Admin only)
  const addCredit = useCallback(
    (input: {
      kind: 'cliente' | 'proveedor';
      referenceNumber: string;
      entityName: string;
      routeId?: number;
      description: string;
      issueDate: string;
      dueDate: string;
      totalAmount: number;
      notes: string;
    }): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const total = round2(Number(input.totalAmount) || 0);
      if (total <= 0) return { ok: false, error: 'El monto total debe ser mayor que 0.' };
      if (!input.entityName.trim()) return { ok: false, error: 'Ingresa el nombre del cliente o proveedor.' };
      const now = new Date().toISOString();
      const credit: CreditAccount = {
        id: makeId('crd'),
        kind: input.kind,
        referenceNumber: input.referenceNumber.trim() || `REF-${Date.now().toString().slice(-5)}`,
        entityName: input.entityName.trim(),
        routeId: input.kind === 'cliente' ? input.routeId : undefined,
        description: input.description.trim() || (input.kind === 'cliente' ? 'Crédito comercial' : 'Deuda por pagar'),
        issueDate: input.issueDate || todayISO(),
        dueDate: input.dueDate || daysFromNowISO(15),
        totalAmount: total,
        paidAmount: 0,
        balance: total,
        status: computeCreditStatus(total, 0, input.dueDate || daysFromNowISO(15)),
        notes: input.notes.trim(),
        createdBy: role,
        createdAt: now,
        updatedAt: now,
      };
      setDataset((prev) => ({
        ...prev,
        credits: [credit, ...prev.credits],
      }));
      playSuccessChime();
      pushToast(
        'success',
        input.kind === 'cliente' ? 'Crédito registrado' : 'Deuda por pagar registrada',
        credit.entityName
      );
      return { ok: true, createdId: credit.id };
    },
    [pushToast, requireAdmin, role]
  );

  const updateCredit = useCallback(
    (id: string, patch: Partial<CreditAccount>): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      setDataset((prev) => ({
        ...prev,
        credits: prev.credits.map((c) => {
          if (c.id !== id) return c;
          return recalculateCredit({
            ...c,
            ...patch,
            updatedAt: new Date().toISOString(),
          });
        }),
      }));
      pushToast('success', 'Registro de crédito actualizado');
      return { ok: true };
    },
    [pushToast, requireAdmin]
  );

  const deleteCredit = useCallback(
    (id: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      setDataset((prev) => ({
        ...prev,
        credits: prev.credits.filter((c) => c.id !== id),
        payments: prev.payments.filter((p) => p.creditId !== id),
      }));
      pushToast('info', 'Cuenta eliminada junto con sus abonos asociados');
      return { ok: true };
    },
    [pushToast, requireAdmin]
  );

  // PAYMENTS / ABONOS (Admin only)
  const addPayment = useCallback(
    (input: {
      creditId: string;
      amount: number;
      method: PaymentMethod;
      transactionRef: string;
      date: string;
      notes: string;
    }): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const credit = dataset.credits.find((c) => c.id === input.creditId);
      if (!credit) return { ok: false, error: 'Cuenta de crédito no encontrada.' };
      const amt = round2(Number(input.amount) || 0);
      if (amt <= 0) return { ok: false, error: 'El monto del abono debe ser mayor que 0.' };
      if (amt > credit.balance + 0.01) {
        return {
          ok: false,
          error: `El abono supera el saldo pendiente (${credit.balance.toFixed(2)}).`,
        };
      }
      if (input.method === 'transaccion' && !input.transactionRef.trim()) {
        return { ok: false, error: 'Ingresa el número de referencia o boleta de transacción.' };
      }

      const now = new Date().toISOString();
      const payment: PaymentRecord = {
        id: makeId('pay'),
        creditId: credit.id,
        creditKind: credit.kind,
        entityName: credit.entityName,
        referenceNumber: credit.referenceNumber,
        amount: amt,
        method: input.method,
        transactionRef: input.method === 'transaccion' ? input.transactionRef.trim() : '',
        date: input.date || todayISO(),
        notes: input.notes.trim(),
        createdBy: role,
        createdAt: now,
      };

      const nextPaid = round2(credit.paidAmount + amt);
      const updatedCredit = recalculateCredit({
        ...credit,
        paidAmount: nextPaid,
        updatedAt: now,
      });

      setDataset((prev) => ({
        ...prev,
        payments: [payment, ...prev.payments],
        credits: prev.credits.map((c) => (c.id === credit.id ? updatedCredit : c)),
        invoices:
          updatedCredit.status === 'pagado' && credit.linkedInvoiceId
            ? prev.invoices.map((inv) =>
                inv.id === credit.linkedInvoiceId && inv.status !== 'anulada'
                  ? { ...inv, status: 'pagada' }
                  : inv
              )
            : prev.invoices,
      }));

      playSuccessChime();
      pushToast(
        'success',
        updatedCredit.status === 'pagado' ? 'Cuenta liquidada por completo' : 'Abono registrado',
        `${input.method === 'efectivo' ? 'Efectivo' : 'Transacción'} · ${credit.entityName}`
      );
      return { ok: true, createdId: payment.id };
    },
    [dataset.credits, pushToast, requireAdmin, role]
  );

  const deletePayment = useCallback(
    (id: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      const payment = dataset.payments.find((p) => p.id === id);
      if (!payment) return { ok: false, error: 'Pago no encontrado.' };
      const now = new Date().toISOString();

      setDataset((prev) => ({
        ...prev,
        payments: prev.payments.filter((p) => p.id !== id),
        credits: prev.credits.map((c) => {
          if (c.id !== payment.creditId) return c;
          return recalculateCredit({
            ...c,
            paidAmount: Math.max(0, round2(c.paidAmount - payment.amount)),
            updatedAt: now,
          });
        }),
      }));
      pushToast('info', 'Abono revertido y saldo recalculado');
      return { ok: true };
    },
    [dataset.payments, pushToast, requireAdmin]
  );

  // INVOICES (Admin & Vendedor can create; Admin only edit/delete)
  const addInvoice = useCallback(
    (input: AddInvoiceInput): ActionResult => {
      if (!input.customerName.trim()) {
        return { ok: false, error: 'Ingresa el nombre del cliente.' };
      }
      if (!input.items.length) {
        return { ok: false, error: 'Agrega al menos un producto a la factura.' };
      }

      const qtyByProduct = new Map<string, number>();
      if (input.deductStock) {
        for (const line of input.items) {
          if (!line.productId) continue;
          const q = Math.floor(Number(line.quantity) || 0);
          qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) || 0) + q);
        }
        for (const [productId, reqQty] of qtyByProduct.entries()) {
          const p = dataset.products.find((prod) => prod.id === productId);
          if (p && p.stock < reqQty) {
            return {
              ok: false,
              error: `Stock insuficiente para ${p.name}. Disponible: ${p.stock} u., solicitado: ${reqQty} u.`,
            };
          }
        }
      }

      const route = dataset.settings.routes.find((r) => r.id === input.routeId);
      const routeName = route ? route.name : `Ruta ${input.routeId}`;
      const corr = dataset.settings.nextInvoiceCorrelative;
      const invoiceNumber = formatCorrelative(dataset.settings.invoicePrefix, corr);
      const now = new Date().toISOString();

      const items = input.items.map((line) => {
        const matchedProd = dataset.products.find((prod) => prod.id === line.productId);
        const qty = Math.max(1, Math.floor(Number(line.quantity) || 1));
        const costPrice = round2(
          line.costPrice !== undefined
            ? Math.max(0, Number(line.costPrice) || 0)
            : matchedProd?.costPrice ?? 0
        );
        const price = round2(Math.max(0, Number(line.unitPrice) || 0));
        const discountType: DiscountType = line.discountType === 'monto' ? 'monto' : 'porcentaje';
        const discountValue =
          discountType === 'monto'
            ? round2(Math.max(0, Number(line.discountValue) || 0))
            : round2(Math.min(100, Math.max(0, Number(line.discountValue) || 0)));
        const discountAmount = computeLineDiscount(price, qty, discountType, discountValue);
        return {
          productId: line.productId,
          sku: line.sku,
          description: line.description.trim() || 'Producto',
          quantity: qty,
          costPrice,
          unitPrice: price,
          discountType,
          discountValue,
          discountAmount,
          subtotal: round2(qty * price - discountAmount),
        };
      });

      const subtotal = round2(items.reduce((acc, i) => acc + i.subtotal, 0));
      const discount = round2(Math.max(0, Math.min(subtotal, Number(input.discount) || 0)));
      const taxRate = Math.max(0, Math.min(30, Number(input.taxRate) || 0));
      const taxable = Math.max(0, subtotal - discount);
      const taxAmount = round2(taxable * (taxRate / 100));
      const total = round2(taxable + taxAmount);

      const invoice: Invoice = {
        id: makeId('inv'),
        invoiceNumber,
        correlative: corr,
        date: input.date || todayISO(),
        routeId: input.routeId,
        routeName,
        customerName: input.customerName.trim(),
        customerTaxId: input.customerTaxId.trim() || 'CF',
        customerPhone: input.customerPhone.trim(),
        customerAddress: input.customerAddress.trim(),
        items,
        subtotal,
        taxRate,
        taxAmount,
        discount,
        total,
        saleType: input.saleType,
        paymentMethod: input.saleType === 'contado' ? input.paymentMethod || 'efectivo' : undefined,
        status: input.saleType === 'contado' ? 'pagada' : 'emitida',
        notes: input.notes.trim(),
        createdBy: role,
        createdAt: now,
      };

      let creditAccount: CreditAccount | null = null;
      if (input.saleType === 'credito') {
        const dueDate = daysFromNowISO(15);
        creditAccount = {
          id: makeId('crd'),
          kind: 'cliente',
          referenceNumber: invoiceNumber,
          entityName: invoice.customerName,
          routeId: input.routeId,
          description: `Factura a crédito ${invoiceNumber}`,
          issueDate: invoice.date,
          dueDate,
          totalAmount: total,
          paidAmount: 0,
          balance: total,
          status: computeCreditStatus(total, 0, dueDate),
          linkedInvoiceId: invoice.id,
          notes: invoice.notes,
          createdBy: role,
          createdAt: now,
          updatedAt: now,
        };
      }

      const newlyCritical: Product[] = [];
      const updatedProducts = input.deductStock
        ? dataset.products.map((p) => {
            const deduct = qtyByProduct.get(p.id) || 0;
            if (deduct <= 0) return p;
            const nextStock = Math.max(0, p.stock - deduct);
            const updated = { ...p, stock: nextStock, updatedAt: now };
            if (nextStock <= p.minStock) newlyCritical.push(updated);
            return updated;
          })
        : dataset.products;

      setDataset((prev) => ({
        ...prev,
        products: updatedProducts,
        invoices: [invoice, ...prev.invoices],
        credits: creditAccount ? [creditAccount, ...prev.credits] : prev.credits,
        settings: {
          ...prev.settings,
          nextInvoiceCorrelative: corr + 1,
        },
      }));

      if (newlyCritical.length > 0) triggerLowStockAlert(newlyCritical);
      else playSuccessChime();

      pushToast('success', `Factura ${invoiceNumber} generada`, invoice.customerName);
      return { ok: true, createdId: invoice.id, alertProducts: newlyCritical };
    },
    [dataset.products, dataset.settings, pushToast, role, triggerLowStockAlert]
  );

  const updateInvoiceStatus = useCallback(
    (id: string, status: InvoiceStatus): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      setDataset((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) => (inv.id === id ? { ...inv, status } : inv)),
      }));
      pushToast('success', 'Estado de factura actualizado');
      return { ok: true };
    },
    [pushToast, requireAdmin]
  );

  const deleteInvoice = useCallback(
    (id: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      setDataset((prev) => ({
        ...prev,
        invoices: prev.invoices.filter((inv) => inv.id !== id),
      }));
      pushToast('info', 'Factura eliminada');
      return { ok: true };
    },
    [pushToast, requireAdmin]
  );

  // SETTINGS & BACKUP
  const updateSettings = useCallback(
    (patch: Partial<SystemSettings>): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      setDataset((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      pushToast('success', 'Configuración guardada');
      return { ok: true };
    },
    [pushToast, requireAdmin]
  );

  const exportBackupJson = useCallback(() => repo.exportJson(dataset), [dataset, repo]);

  const importBackupJson = useCallback(
    (raw: string): ActionResult => {
      const denied = requireAdmin();
      if (denied) return denied;
      try {
        const next = repo.importJson(raw);
        setDataset(next);
        pushToast('success', 'Respaldo importado correctamente');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'No se pudo leer el archivo JSON.',
        };
      }
    },
    [pushToast, repo, requireAdmin]
  );

  const resetDemoData = useCallback((): ActionResult => {
    const denied = requireAdmin();
    if (denied) return denied;
    const fresh = repo.reset();
    setDataset(fresh);
    pushToast('info', 'Datos de ejemplo restaurados');
    return { ok: true };
  }, [pushToast, repo, requireAdmin]);

  const value: RocoContextValue = {
    dataset,
    session,
    role,
    isAdmin: role === 'admin',
    activeRouteId,
    lowStockProducts,
    toasts,
    storageMode: repo.mode,
    soundMuted,
    setSoundMuted,
    testAlertSound,
    login,
    logout,
    switchRole,
    dismissToast,
    pushToast,
    addProduct,
    bulkImportProducts,
    updateProduct,
    deleteProduct,
    addEntry,
    updateEntry,
    deleteEntry,
    addOrder,
    updateOrderVendorName,
    deleteOrder,
    addCredit,
    updateCredit,
    deleteCredit,
    addPayment,
    deletePayment,
    addInvoice,
    updateInvoiceStatus,
    deleteInvoice,
    updateSettings,
    exportBackupJson,
    importBackupJson,
    resetDemoData,
  };

  return <RocoContext.Provider value={value}>{children}</RocoContext.Provider>;
}

export function useRoco(): RocoContextValue {
  const ctx = useContext(RocoContext);
  if (!ctx) throw new Error('useRoco debe usarse dentro de RocoProvider');
  return ctx;
}
