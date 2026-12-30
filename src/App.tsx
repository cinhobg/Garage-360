import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  BarChart3,
  BellRing,
  Car,
  FileText,
  Fuel,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Receipt,
  Sun,
  Wrench,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Modal } from './components/Modal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { DashboardView } from './components/views/DashboardView';
import { ExpensesView } from './components/views/ExpensesView';
import { FuelView } from './components/views/FuelView';
import { MaintenanceView } from './components/views/MaintenanceView';
import { RemindersView } from './components/views/RemindersView';
import { ReportsView } from './components/views/ReportsView';
import { TaxesView } from './components/views/TaxesView';
import { VehiclesView } from './components/views/VehiclesView';
import {
  ensureUserProfile,
  getMaxRegisteredOdometer,
  seedSampleData,
  subscribeCollection,
  updateVehicleOdometer,
} from './data/firestoreService';
import { auth } from './firebase';
import { useTheme } from './hooks/useTheme';
import {
  AppView,
  Expense,
  FuelLog,
  Maintenance,
  MaintenanceOption,
  Reminder,
  TaxRecord,
  Vehicle,
  VehiclePhoto,
} from './types';
import { evaluateReminder, evaluateTax } from './utils/format';

const NAV_ITEMS: { id: AppView; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Visão Geral', shortLabel: 'Início', icon: LayoutDashboard },
  { id: 'vehicles', label: 'Meus veículos', shortLabel: 'Veículos', icon: Car },
  { id: 'fuel', label: 'Consumo', shortLabel: 'Consumo', icon: Fuel },
  { id: 'expenses', label: 'Gastos', shortLabel: 'Gastos', icon: Receipt },
  { id: 'maintenance', label: 'Manutenções', shortLabel: 'Manut.', icon: Wrench },
  { id: 'taxes', label: 'Impostos', shortLabel: 'Impostos', icon: FileText },
  { id: 'reminders', label: 'Lembretes', shortLabel: 'Alertas', icon: BellRing },
  { id: 'reports', label: 'Relatórios', shortLabel: 'Relat.', icon: BarChart3 },
];

function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [view, setView] = useState<AppView>('dashboard');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('all');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
  const [maintenanceOptions, setMaintenanceOptions] = useState<MaintenanceOption[]>([]);
  const [taxes, setTaxes] = useState<TaxRecord[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [vehiclePhotos, setVehiclePhotos] = useState<VehiclePhoto[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadingSample, setLoadingSample] = useState(false);

  const [createVehicleSignal, setCreateVehicleSignal] = useState(0);
  const [createFuelSignal, setCreateFuelSignal] = useState(0);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void ensureUserProfile(u).catch(() => undefined);
      } else {
        setVehicles([]);
        setFuelLogs([]);
        setExpenses([]);
        setMaintenances([]);
        setMaintenanceOptions([]);
        setTaxes([]);
        setReminders([]);
        setVehiclePhotos([]);
        setSelectedVehicleId('all');
        setView('dashboard');
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);

    let firstLoaded = false;
    const unsubs = [
      subscribeCollection<Vehicle>('vehicles', uid, 50, (items) => {
        setVehicles(items);
        if (!firstLoaded) {
          firstLoaded = true;
          setDataLoading(false);
        }
      }),
      subscribeCollection<FuelLog>('fuelLogs', uid, 200, setFuelLogs),
      subscribeCollection<Expense>('expenses', uid, 200, setExpenses),
      subscribeCollection<Maintenance>('maintenances', uid, 200, setMaintenances),
      subscribeCollection<MaintenanceOption>('maintenanceOptions', uid, 150, setMaintenanceOptions),
      subscribeCollection<TaxRecord>('taxes', uid, 100, setTaxes),
      subscribeCollection<Reminder>('reminders', uid, 100, setReminders),
      subscribeCollection<VehiclePhoto>('vehiclePhotos', uid, 50, setVehiclePhotos),
    ];

    return () => unsubs.forEach((fn) => fn());
  }, [authReady, uid]);

  useEffect(() => {
    if (
      !dataLoading &&
      selectedVehicleId !== 'all' &&
      !vehicles.some((v) => v.id === selectedVehicleId)
    ) {
      setSelectedVehicleId('all');
    }
  }, [dataLoading, selectedVehicleId, vehicles]);

  const urgentCount = useMemo(() => {
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
    const remUrgent = reminders.filter((r) => {
      if (r.status !== 'active') return false;
      if (selectedVehicleId !== 'all' && r.vehicleId !== selectedVehicleId) return false;
      const ev = evaluateReminder(r, vehicleMap.get(r.vehicleId));
      return ev.severity === 'overdue' || ev.severity === 'soon';
    }).length;
    const taxUrgent = taxes.filter((t) => {
      if (selectedVehicleId !== 'all' && t.vehicleId !== selectedVehicleId) return false;
      const ev = evaluateTax(t);
      return ev.severity === 'overdue' || ev.severity === 'soon';
    }).length;
    return remUrgent + taxUrgent;
  }, [vehicles, reminders, taxes, selectedVehicleId]);

  const handleLoadSample = async () => {
    if (!uid) return;
    setLoadingSample(true);
    try {
      await seedSampleData(uid);
      notify('Dados de exemplo carregados na nuvem.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleOpenAddVehicle = () => {
    setView('vehicles');
    setCreateVehicleSignal((s) => s + 1);
  };

  const handleOpenAddFuel = () => {
    if (vehicles.length === 0) {
      handleOpenAddVehicle();
      return;
    }
    setView('fuel');
    setCreateFuelSignal((s) => s + 1);
  };

  const handleRecordOdometerChange = async (
    kind: 'fuel' | 'expense' | 'maintenance',
    vehicleId: string,
    recordId: string,
    previousOdo: number,
    nextOdo: number | null
  ) => {
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return;
    if (previousOdo !== vehicle.currentOdometer) return;
    if (nextOdo !== null && nextOdo >= previousOdo) return;

    const maxOther = getMaxRegisteredOdometer(vehicleId, fuelLogs, expenses, maintenances, {
      kind,
      id: recordId,
    });
    const nextMax = nextOdo === null ? maxOther : Math.max(nextOdo, maxOther);
    if (nextMax > 0 && nextMax !== vehicle.currentOdometer) {
      await updateVehicleOdometer(vehicleId, nextMax);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] dark:bg-[#0B0F17]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
            <Gauge className="h-5 w-5" />
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Carregando sua garagem...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen />
        <OfflineIndicator />
      </>
    );
  }

  const currentNav = NAV_ITEMS.find((i) => i.id === view) || NAV_ITEMS[0];
  const userInitial = (user.displayName || user.email || 'U').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 px-4 py-5 print:hidden">
        <button
          type="button"
          onClick={() => setView('dashboard')}
          className="flex items-center gap-2.5 px-2 mb-6 cursor-pointer text-left"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white shrink-0">
            <Gauge className="h-4.5 w-4.5" strokeWidth={2.2} />
          </div>
          <span className="text-lg font-semibold tracking-tight whitespace-nowrap">Garagem360</span>
        </button>

        {/* Vehicle selector dropdown */}
        {vehicles.length > 0 && (
          <div className="mb-4 px-1">
            <label
              htmlFor="sidebar-vehicle-select"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 px-1"
            >
              Veículo ativo
            </label>
            <select
              id="sidebar-vehicle-select"
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
            >
              <option value="all">Todos os veículos</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            const showCount = item.id === 'reminders' && urgentCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`w-full min-h-[42px] flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {showCount && (
                  <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    {urgentCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <PWAInstallButton />

          <button
            type="button"
            onClick={toggleTheme}
            className="w-full min-h-[40px] flex items-center gap-2.5 rounded-lg px-3 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
          </button>

          <div className="flex items-center justify-between gap-2 px-2 pt-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Usuário'}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-semibold shrink-0">
                  {userInitial}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || 'Usuário'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              title="Sair da conta"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-600 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile sticky top bar */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-700 text-white shrink-0">
              <Gauge className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight truncate">
              {currentNav.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {vehicles.length > 0 && (
              <select
                aria-label="Filtrar veículo"
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="h-9 max-w-[138px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="all">Todos</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleOpenAddFuel}
              aria-label="Novo abastecimento"
              className="h-9 w-9 flex items-center justify-center rounded-lg bg-teal-700 text-white cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Desktop top bar */}
        <header className="hidden lg:flex h-16 px-8 items-center justify-between gap-6 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#111827]/80 backdrop-blur-sm sticky top-0 z-20 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {currentNav.label}
            </h1>
            {selectedVehicleId !== 'all' && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">/</span>
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
                  {vehicles.find((v) => v.id === selectedVehicleId)?.name}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {view !== 'reports' && (
              <button
                type="button"
                onClick={() => setView('reports')}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BarChart3 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                Relatórios
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenAddVehicle}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Car className="h-4 w-4 text-slate-500" />
              Novo veículo
            </button>
            <button
              type="button"
              onClick={handleOpenAddFuel}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Registrar consumo
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10">
          {dataLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : view === 'dashboard' ? (
            <DashboardView
              vehicles={vehicles}
              vehiclePhotos={vehiclePhotos}
              selectedVehicleId={selectedVehicleId}
              fuelLogs={fuelLogs}
              expenses={expenses}
              maintenances={maintenances}
              taxes={taxes}
              reminders={reminders}
              onNavigate={setView}
              onAddVehicle={handleOpenAddVehicle}
              onAddFuel={handleOpenAddFuel}
              onSyncOdometer={(vehicleId, odometer) => {
                void updateVehicleOdometer(vehicleId, odometer).then(() => {
                  notify(`Odômetro ajustado para ${odometer.toLocaleString('pt-BR')} km.`);
                });
              }}
              onLoadSample={() => void handleLoadSample()}
              loadingSample={loadingSample}
            />
          ) : view === 'vehicles' ? (
            <VehiclesView
              uid={user.uid}
              vehicles={vehicles}
              vehiclePhotos={vehiclePhotos}
              selectedVehicleId={selectedVehicleId}
              onSelectVehicle={setSelectedVehicleId}
              fuelLogs={fuelLogs}
              expenses={expenses}
              maintenances={maintenances}
              taxes={taxes}
              reminders={reminders}
              openCreateSignal={createVehicleSignal}
              onNotify={notify}
            />
          ) : view === 'fuel' ? (
            <FuelView
              uid={user.uid}
              vehicles={vehicles}
              selectedVehicleId={selectedVehicleId}
              fuelLogs={fuelLogs}
              openCreateSignal={createFuelSignal}
              onRecordOdometerChange={(vehicleId, id, prevOdo, nextOdo) =>
                void handleRecordOdometerChange('fuel', vehicleId, id, prevOdo, nextOdo)
              }
              onNotify={notify}
            />
          ) : view === 'expenses' ? (
            <ExpensesView
              uid={user.uid}
              vehicles={vehicles}
              selectedVehicleId={selectedVehicleId}
              expenses={expenses}
              onRecordOdometerChange={(vehicleId, id, prevOdo, nextOdo) =>
                void handleRecordOdometerChange('expense', vehicleId, id, prevOdo, nextOdo)
              }
              onNotify={notify}
            />
          ) : view === 'maintenance' ? (
            <MaintenanceView
              uid={user.uid}
              vehicles={vehicles}
              selectedVehicleId={selectedVehicleId}
              maintenances={maintenances}
              maintenanceOptions={maintenanceOptions}
              onRecordOdometerChange={(vehicleId, id, prevOdo, nextOdo) =>
                void handleRecordOdometerChange('maintenance', vehicleId, id, prevOdo, nextOdo)
              }
              onNotify={notify}
            />
          ) : view === 'taxes' ? (
            <TaxesView
              uid={user.uid}
              vehicles={vehicles}
              selectedVehicleId={selectedVehicleId}
              taxes={taxes}
              onNotify={notify}
            />
          ) : view === 'reminders' ? (
            <RemindersView
              uid={user.uid}
              vehicles={vehicles}
              selectedVehicleId={selectedVehicleId}
              reminders={reminders}
              maintenanceOptions={maintenanceOptions}
              onNotify={notify}
            />
          ) : (
            <ReportsView
              vehicles={vehicles}
              selectedVehicleId={selectedVehicleId}
              onSelectVehicle={setSelectedVehicleId}
              fuelLogs={fuelLogs}
              expenses={expenses}
              maintenances={maintenances}
              maintenanceOptions={maintenanceOptions}
              taxes={taxes}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe print:hidden"
      >
        <div className="grid grid-cols-5 h-15 items-center">
          {(
            [
              { id: 'dashboard', label: 'Início', icon: LayoutDashboard },
              { id: 'fuel', label: 'Consumo', icon: Fuel },
              { id: 'maintenance', label: 'Manut.', icon: Wrench },
              { id: 'taxes', label: 'Impostos', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-medium tracking-tight">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreMenuOpen(true)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              view === 'vehicles' || view === 'expenses' || view === 'reminders' || view === 'reports'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span className="text-[10px] font-medium tracking-tight">Mais</span>
          </button>
        </div>
      </nav>

      {/* Mobile "Mais" Drawer */}
      <Modal
        open={moreMenuOpen}
        onClose={() => setMoreMenuOpen(false)}
        title="Menu e conta"
        subtitle={user.email || undefined}
      >
        <div className="space-y-2">
          {(
            [
              { id: 'vehicles', label: 'Meus veículos', icon: Car },
              { id: 'reports', label: 'Relatórios', icon: BarChart3 },
              { id: 'expenses', label: 'Gastos diversos', icon: Receipt },
              {
                id: 'reminders',
                label: urgentCount > 0 ? `Lembretes (${urgentCount})` : 'Lembretes de manutenção',
                icon: BellRing,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setMoreMenuOpen(false);
                }}
                className="w-full min-h-[48px] flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
              >
                <Icon className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2 space-y-2 border-t border-slate-100 dark:border-slate-800">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full min-h-[46px] flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                void signOut(auth);
              }}
              className="w-full min-h-[46px] flex items-center gap-3 rounded-xl border border-red-200 dark:border-red-900/50 px-4 text-sm font-medium text-red-600 dark:text-red-400 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair da conta</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 z-50 rounded-xl bg-slate-900 dark:bg-teal-700 px-4 py-2.5 text-xs font-medium text-white shadow-lg print:hidden"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
