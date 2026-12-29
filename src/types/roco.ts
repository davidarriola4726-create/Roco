export type UserRole = 'admin' | 'vendedor';

export interface AuthSession {
  role: UserRole;
  username: string; // "Administrador" or "Ruta 1" .. "Ruta 12"
  routeId?: number; // 1..12 when signed in as a route
  routeName?: string; // "Ruta 1" .. "Ruta 12"
  loggedInAt: string;
}

export type PaymentMethod = 'efectivo' | 'transaccion';

export type CreditStatus = 'pendiente' | 'parcial' | 'pagado' | 'vencido';

export type InvoiceSaleType = 'contado' | 'credito';

export type InvoiceStatus = 'emitida' | 'pagada' | 'anulada';

export type DiscountType = 'porcentaje' | 'monto';

export type AppSection =
  | 'resumen'
  | 'inventario'
  | 'ubicacion'
  | 'ingresos'
  | 'importacion'
  | 'pedidos'
  | 'creditos'
  | 'facturacion'
  | 'informes'
  | 'consultas'
  | 'configuracion';

export interface RouteInfo {
  id: number; // 1..12
  code: string; // "R-01" .. "R-12"
  name: string; // "Ruta 1" .. "Ruta 12"
  zone: string;
  driver: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  stock: number;
  minStock: number; // Default 500
  costPrice: number;
  salePrice: number; // Precio por Unidad
  discountType?: DiscountType;
  discountValue?: number;
  warehouse?: string; // Bodega
  shelf?: string; // Anaquel
  updatedAt: string;
}

export interface InventoryEntry {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  supplier: string;
  reference: string;
  date: string; // YYYY-MM-DD
  notes: string;
  createdBy: UserRole;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  costPrice?: number;
  unitPrice: number;
  discountType?: DiscountType;
  discountValue?: number;
  discountAmount?: number;
  subtotal: number;
}

export interface RouteOrder {
  id: string;
  orderNumber: string; // "PED-000001"
  routeId: number; // 1..12
  routeName: string;
  vendorName: string;
  customerName: string;
  date: string; // YYYY-MM-DD
  items: OrderItem[];
  totalUnits: number;
  totalAmount: number;
  saleType: InvoiceSaleType;
  paymentMethod?: PaymentMethod;
  invoiceId?: string;
  invoiceNumber?: string;
  notes: string;
  createdBy: UserRole;
  createdAt: string;
}

export interface CreditAccount {
  id: string;
  kind: 'cliente' | 'proveedor'; // cliente = crédito otorgado, proveedor = deuda por pagar
  referenceNumber: string; // factura o doc
  entityName: string; // cliente o proveedor
  routeId?: number;
  description: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status: CreditStatus;
  linkedOrderId?: string;
  linkedInvoiceId?: string;
  notes: string;
  createdBy: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  creditId: string;
  creditKind: 'cliente' | 'proveedor';
  entityName: string;
  referenceNumber: string;
  amount: number;
  method: PaymentMethod; // efectivo | transaccion
  transactionRef: string; // bank / transfer ref if transaccion
  date: string; // YYYY-MM-DD
  notes: string;
  createdBy: UserRole;
  createdAt: string;
}

export interface InvoiceItem {
  productId: string;
  sku: string;
  description: string;
  quantity: number;
  costPrice?: number;
  unitPrice: number;
  discountType?: DiscountType;
  discountValue?: number;
  discountAmount?: number;
  subtotal: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // "FAC-000001"
  correlative: number;
  date: string; // YYYY-MM-DD
  routeId: number;
  routeName: string;
  customerName: string;
  customerTaxId: string; // NIT / RUC / DPI
  customerPhone: string;
  customerAddress: string;
  items: InvoiceItem[];
  subtotal: number;
  taxRate: number; // 0..25 (%)
  taxAmount: number;
  discount: number;
  total: number;
  saleType: InvoiceSaleType;
  paymentMethod?: PaymentMethod;
  status: InvoiceStatus;
  linkedOrderId?: string;
  notes: string;
  createdBy: UserRole;
  createdAt: string;
}

export interface SystemSettings {
  companyName: string;
  companyTaxId: string;
  companyAddress: string;
  companyPhone: string;
  currencySymbol: string;
  invoicePrefix: string;
  nextInvoiceCorrelative: number;
  nextOrderCorrelative: number;
  defaultTaxRate: number;
  globalMinStockAlert: number; // Default 500
  soundAlertEnabled: boolean;
  adminPin: string;
  firebaseProjectId: string;
  firebaseConfigured: boolean;
  routes: RouteInfo[];
}

export interface RocoDataset {
  version: number;
  updatedAt: string;
  products: Product[];
  entries: InventoryEntry[];
  orders: RouteOrder[];
  credits: CreditAccount[];
  payments: PaymentRecord[];
  invoices: Invoice[];
  settings: SystemSettings;
}
