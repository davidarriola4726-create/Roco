import {
  BarChart3,
  CreditCard,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  PackagePlus,
  Search,
  Settings,
  Shield,
  Truck,
  X,
} from 'lucide-react';
import { AppSection } from '../types/roco';
import { useRoco } from '../context/RocoContext';

interface SidebarProps {
  active: AppSection;
  onSelect: (section: AppSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  /** Height of the sticky full-width top header (px) */
  topOffset?: number;
}

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { id: 'inventario', label: 'Inventario General', icon: Package },
  { id: 'ubicacion', label: 'Ubicación y Sección', icon: MapPin },
  { id: 'ingresos', label: 'Ingresos', icon: PackagePlus },
  { id: 'importacion', label: 'Importación Excel', icon: FileSpreadsheet },
  { id: 'pedidos', label: 'Pedidos (12 Rutas)', icon: Truck },
  { id: 'creditos', label: 'Créditos y Pagos', icon: CreditCard },
  { id: 'facturacion', label: 'Facturación', icon: FileText },
  { id: 'informes', label: 'Informes Semanales', icon: BarChart3 },
  { id: 'consultas', label: 'Consultas y Filtros', icon: Search },
  { id: 'configuracion', label: 'Configuración', icon: Settings },
];

export function Sidebar({
  active,
  onSelect,
  mobileOpen,
  onCloseMobile,
  topOffset = 180,
}: SidebarProps) {
  const { session, isAdmin, logout, lowStockProducts } = useRoco();

  const content = (
    <div className="flex flex-col h-full bg-slate-950 text-slate-200 w-64 shrink-0">
      {/* Mobile drawer close header */}
      <div className="lg:hidden px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <div>
          <span className="font-display text-sm font-bold tracking-tight text-white block">
            Menú de navegación
          </span>
          <span className="text-[11px] text-slate-400 block">SISTEMA ROCO</span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto sidebar-scroll px-3.5 py-5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          const showLowCount = item.id === 'inventario' && lowStockProducts.length > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {showLowCount && (
                <span
                  className={`font-mono text-xs tabular-nums font-semibold ${
                    isActive ? 'text-white' : 'text-red-400'
                  }`}
                >
                  {lowStockProducts.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-2.5">
        <div className="flex items-center gap-3 px-2.5 py-1.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isAdmin ? 'bg-red-600 text-white' : 'bg-slate-800 text-slate-100'
            }`}
          >
            {isAdmin ? <Shield className="w-4 h-4" /> : <Truck className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {session?.username || (isAdmin ? 'Administrador' : 'Vendedor')}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {isAdmin ? 'Acceso total' : 'Pedidos y facturas'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            logout();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sticky sidebar positioned cleanly beneath the full-width official header */}
      <aside
        className="no-print hidden lg:flex lg:sticky lg:self-start"
        style={{
          top: `${topOffset}px`,
          height: `calc(100vh - ${topOffset}px)`,
        }}
      >
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{content}</div>
        </div>
      )}
    </>
  );
}
