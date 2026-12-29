import { RocoDataset } from '../types/roco';
import { createSeedDataset, DEFAULT_ROUTES, DEFAULT_SETTINGS } from './seedData';

export const STORAGE_KEY = 'sistema_roco_dataset_v2_gtq';

/**
 * Contrato unificado de persistencia para SISTEMA ROCO.
 * Actualmente opera con LocalStorageRepository.
 * Para conectar Firebase Firestore en el futuro, implementa esta misma
 * interfaz en un archivo FirestoreRepository.ts y cámbiala en getRepository().
 */
export interface RocoDataRepository {
  readonly mode: 'local' | 'firebase';
  load(): RocoDataset;
  save(dataset: RocoDataset): void;
  reset(): RocoDataset;
  exportJson(dataset: RocoDataset): string;
  importJson(raw: string): RocoDataset;
}

/**
 * Nombres de colecciones mapeadas en firebase-blueprint.json
 * para mantener compatibilidad directa al migrar a Cloud Firestore.
 */
export const FIRESTORE_COLLECTIONS = {
  products: 'products',
  entries: 'inventoryEntries',
  orders: 'orders',
  credits: 'credits',
  payments: 'payments',
  invoices: 'invoices',
  settings: 'settings/general',
} as const;

export const LOCAL_REPOSITORY: RocoDataRepository = {
  mode: 'local',

  load(): RocoDataset {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createSeedDataset();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw) as Partial<RocoDataset>;
      return normalizeDataset(parsed);
    } catch {
      const seeded = createSeedDataset();
      return seeded;
    }
  },

  save(dataset: RocoDataset): void {
    try {
      const payload: RocoDataset = {
        ...dataset,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Handle storage quota errors gracefully
    }
  },

  reset(): RocoDataset {
    const fresh = createSeedDataset();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
    return fresh;
  },

  exportJson(dataset: RocoDataset): string {
    return JSON.stringify(dataset, null, 2);
  },

  importJson(raw: string): RocoDataset {
    const parsed = JSON.parse(raw) as Partial<RocoDataset>;
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('El archivo JSON no tiene un formato válido para SISTEMA ROCO.');
    }
    const normalized = normalizeDataset(parsed);
    this.save(normalized);
    return normalized;
  },
};

function normalizeDataset(parsed: Partial<RocoDataset>): RocoDataset {
  const incomingRoutes = Array.isArray(parsed.settings?.routes) ? parsed.settings!.routes : [];
  const routes = DEFAULT_ROUTES.map((def) => {
    const found = incomingRoutes.find((r) => r.id === def.id);
    return found ? { ...def, ...found } : def;
  });

  const orders = Array.isArray(parsed.orders)
    ? parsed.orders.map((o) => {
        const rt = routes.find((r) => r.id === o.routeId);
        return {
          ...o,
          vendorName: o.vendorName || rt?.driver || 'Vendedor',
        };
      })
    : [];

  const storedAdminPin = parsed.settings?.adminPin?.trim();
  const adminPin =
    !storedAdminPin || storedAdminPin === '1234' ? 'ROCO 2026' : storedAdminPin;

  const products = Array.isArray(parsed.products)
    ? parsed.products.map((p) => ({
        ...p,
        discountType: p.discountType === 'monto' ? ('monto' as const) : ('porcentaje' as const),
        discountValue: Math.max(0, Number(p.discountValue) || 0),
        warehouse: typeof p.warehouse === 'string' ? p.warehouse.trim() : '',
        shelf: typeof p.shelf === 'string' ? p.shelf.trim() : '',
      }))
    : [];

  return {
    version: 2,
    updatedAt: parsed.updatedAt || new Date().toISOString(),
    products,
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    orders,
    credits: Array.isArray(parsed.credits) ? parsed.credits : [],
    payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings || {}),
      adminPin,
      currencySymbol: 'Q',
      routes,
    },
  };
}

export function getRepository(): RocoDataRepository {
  return LOCAL_REPOSITORY;
}
