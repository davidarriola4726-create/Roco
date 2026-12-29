import { useEffect, useRef, useState } from 'react';
import { LogOut, Menu, Shield, Truck } from 'lucide-react';
import { RocoProvider, useRoco } from './context/RocoContext';
import { AppSection } from './types/roco';
import { Sidebar } from './components/Sidebar';
import { LowStockAlertBanner } from './components/LowStockAlertBanner';
import { ToastStack } from './components/ToastStack';
import { ConfirmProvider } from './components/ConfirmModal';
import { RocoHeaderBanner } from './components/RocoHeaderBanner';
import { LoginView } from './views/LoginView';
import { ResumenView } from './views/ResumenView';
import { InventarioView } from './views/InventarioView';
import { UbicacionView } from './views/UbicacionView';
import { IngresosView } from './views/IngresosView';
import { ImportacionExcelView } from './views/ImportacionExcelView';
import { PedidosView } from './views/PedidosView';
import { CreditosView } from './views/CreditosView';
import { FacturacionView } from './views/FacturacionView';
import { InformesView } from './views/InformesView';
import { ConsultasView } from './views/ConsultasView';
import { ConfiguracionView } from './views/ConfiguracionView';

const SECTION_TITLES: Record<AppSection, string> = {
  resumen: 'Resumen',
  inventario: 'Inventario General',
  ubicacion: 'Ubicación y Sección',
  ingresos: 'Ingresos',
  importacion: 'Importación Excel',
  pedidos: 'Pedidos · 12 Rutas',
  creditos: 'Créditos y Pagos',
  facturacion: 'Facturación',
  informes: 'Informes Semanales',
  consultas: 'Consultas y Filtros',
  configuracion: 'Configuración',
};

function RocoWorkspace() {
  const { session, isAdmin, logout } = useRoco();
  const [section, setSection] = useState<AppSection>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const topHeaderRef = useRef<HTMLDivElement | null>(null);
  const [topHeaderHeight, setTopHeaderHeight] = useState(180);

  useEffect(() => {
    const el = topHeaderRef.current;
    if (!el) return;
    const update = () => setTopHeaderHeight(Math.round(el.getBoundingClientRect().height));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [session]);

  if (!session) {
    return (
      <>
        <LoginView />
        <ToastStack />
      </>
    );
  }

  return (
    <div className="workspace-main min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Always-visible full-width official header image + slim clean navigation strip */}
      <div
        ref={topHeaderRef}
        className="no-print sticky top-0 z-40 w-full m-0 p-0"
      >
        <RocoHeaderBanner />

        <div className="h-12 bg-white border-b border-slate-200 shadow-sm px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap font-medium">
                SISTEMA ROCO
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {SECTION_TITLES[section]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-800 whitespace-nowrap shrink-0">
              {isAdmin ? (
                <Shield className="w-3.5 h-3.5 text-red-700" />
              ) : (
                <Truck className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>{session.username}</span>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Cerrar sesión y cambiar de cuenta"
            >
              <LogOut className="w-3.5 h-3.5 text-red-700" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main workspace beneath the sticky full-width header */}
      <div className="flex-1 flex min-w-0 bg-slate-50">
        <Sidebar
          active={section}
          onSelect={setSection}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          topOffset={topHeaderHeight}
        />

        <main className="flex-1 min-w-0 px-5 sm:px-8 lg:px-10 py-7 lg:py-8 max-w-[1440px] w-full mx-auto space-y-7">
          <LowStockAlertBanner onNavigate={setSection} />

          {section === 'resumen' && <ResumenView onNavigate={setSection} />}
          {section === 'inventario' && <InventarioView />}
          {section === 'ubicacion' && <UbicacionView />}
          {section === 'ingresos' && <IngresosView />}
          {section === 'importacion' && <ImportacionExcelView onNavigate={setSection} />}
          {section === 'pedidos' && <PedidosView />}
          {section === 'creditos' && <CreditosView />}
          {section === 'facturacion' && <FacturacionView />}
          {section === 'informes' && <InformesView />}
          {section === 'consultas' && <ConsultasView />}
          {section === 'configuracion' && <ConfiguracionView />}
        </main>
      </div>

      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <RocoProvider>
      <ConfirmProvider>
        <RocoWorkspace />
      </ConfirmProvider>
    </RocoProvider>
  );
}
