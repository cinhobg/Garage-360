import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BellRing,
  Car,
  CheckCircle2,
  Clock,
  Download,
  Fuel,
  Plus,
  Receipt,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { getMaxOdometerRecord } from '../../data/firestoreService';
import {
  AppView,
  ENERGY_LABELS,
  Expense,
  FuelLog,
  Maintenance,
  PROPULSION_LABELS,
  Reminder,
  TaxRecord,
  UNIT_LABELS,
  Vehicle,
  VEHICLE_TYPE_LABELS,
  VehiclePhoto,
} from '../../types';
import {
  computeFuelMetrics,
  currentMonthKey,
  downloadCSV,
  efficiencyUnitLabel,
  evaluateReminder,
  evaluateTax,
  formatCurrency,
  formatDateBR,
  formatKm,
  formatNumber,
  getLastNMonths,
  monthLabelShort,
} from '../../utils/format';
import { VehicleImage } from '../VehicleImage';

interface DashboardViewProps {
  vehicles: Vehicle[];
  vehiclePhotos: VehiclePhoto[];
  selectedVehicleId: string;
  fuelLogs: FuelLog[];
  expenses: Expense[];
  maintenances: Maintenance[];
  taxes: TaxRecord[];
  reminders: Reminder[];
  onNavigate: (view: AppView) => void;
  onAddVehicle: () => void;
  onAddFuel: () => void;
  onSyncOdometer?: (vehicleId: string, odometer: number) => void;
  onLoadSample: () => void;
  loadingSample: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  vehicles,
  vehiclePhotos,
  selectedVehicleId,
  fuelLogs,
  expenses,
  maintenances,
  taxes,
  reminders,
  onNavigate,
  onAddVehicle,
  onAddFuel,
  onSyncOdometer,
  onLoadSample,
  loadingSample,
}) => {
  const isFiltered = selectedVehicleId !== 'all';
  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId);
  const activePhoto = activeVehicle
    ? vehiclePhotos.find((p) => p.vehicleId === activeVehicle.id)
    : undefined;
  const activeMaxOdo = useMemo(
    () =>
      activeVehicle
        ? getMaxOdometerRecord(activeVehicle.id, fuelLogs, expenses, maintenances)
        : { odometer: 0, source: null, date: '' },
    [activeVehicle, fuelLogs, expenses, maintenances]
  );

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const fFuel = useMemo(
    () => (isFiltered ? fuelLogs.filter((i) => i.vehicleId === selectedVehicleId) : fuelLogs),
    [fuelLogs, selectedVehicleId, isFiltered]
  );
  const fExp = useMemo(
    () => (isFiltered ? expenses.filter((i) => i.vehicleId === selectedVehicleId) : expenses),
    [expenses, selectedVehicleId, isFiltered]
  );
  const fMnt = useMemo(
    () => (isFiltered ? maintenances.filter((i) => i.vehicleId === selectedVehicleId) : maintenances),
    [maintenances, selectedVehicleId, isFiltered]
  );
  const fTax = useMemo(
    () => (isFiltered ? taxes.filter((i) => i.vehicleId === selectedVehicleId) : taxes),
    [taxes, selectedVehicleId, isFiltered]
  );
  const fRem = useMemo(
    () => (isFiltered ? reminders.filter((i) => i.vehicleId === selectedVehicleId) : reminders),
    [reminders, selectedVehicleId, isFiltered]
  );

  const enrichedFuel = useMemo(() => computeFuelMetrics(fFuel), [fFuel]);
  const thisMonth = currentMonthKey();

  const monthSpend = useMemo(() => {
    const fuel = fFuel.filter((i) => i.date.startsWith(thisMonth)).reduce((s, i) => s + i.totalCost, 0);
    const exp = fExp.filter((i) => i.date.startsWith(thisMonth)).reduce((s, i) => s + i.amount, 0);
    const mnt = fMnt.filter((i) => i.date.startsWith(thisMonth)).reduce((s, i) => s + i.cost, 0);
    const tax = fTax
      .filter((i) => i.status === 'paid' && (i.paidDate || i.dueDate).startsWith(thisMonth))
      .reduce((s, i) => s + i.amount, 0);
    return { fuel, exp, mnt, tax, total: fuel + exp + mnt + tax };
  }, [fFuel, fExp, fMnt, fTax, thisMonth]);

  const consumptionSummary = useMemo(() => {
    const valid = enrichedFuel.filter((i) => i.efficiency !== null && i.efficiency > 0);
    if (valid.length === 0) return { avgLabel: '—', unitLabel: 'Registre 2 cheios', count: 0 };
    if (activeVehicle) {
      const targetUnit =
        activeVehicle.propulsion === 'electric'
          ? 'kWh'
          : activeVehicle.propulsion === 'cng'
            ? 'm3'
            : 'L';
      const byUnit = valid.filter((i) => i.unit === targetUnit);
      const pool = byUnit.length > 0 ? byUnit : valid;
      const avg = pool.reduce((s, i) => s + (i.efficiency || 0), 0) / pool.length;
      return {
        avgLabel: `${formatNumber(avg, 1)} ${efficiencyUnitLabel(pool[0].unit)}`,
        unitLabel: `Média de ${pool.length} ${pool.length === 1 ? 'ciclo' : 'ciclos'}`,
        count: pool.length,
      };
    }
    const latest = [...valid].sort((a, b) => b.date.localeCompare(a.date))[0];
    const sameUnit = valid.filter((i) => i.unit === latest.unit);
    const avg = sameUnit.reduce((s, i) => s + (i.efficiency || 0), 0) / sameUnit.length;
    return {
      avgLabel: `${formatNumber(avg, 1)} ${efficiencyUnitLabel(latest.unit)}`,
      unitLabel: `${ENERGY_LABELS[latest.energyType]}`,
      count: sameUnit.length,
    };
  }, [enrichedFuel, activeVehicle]);

  const costPerKm = useMemo(() => {
    const withCpk = enrichedFuel.filter((i) => i.costPerKm !== null && i.costPerKm > 0);
    if (withCpk.length === 0) return null;
    return withCpk.reduce((s, i) => s + (i.costPerKm || 0), 0) / withCpk.length;
  }, [enrichedFuel]);

  const alerts = useMemo(() => {
    const remAlerts = fRem
      .filter((r) => r.status === 'active')
      .map((r) => ({
        kind: 'reminder' as const,
        id: r.id,
        title: r.title,
        vehicleName: vehicleMap.get(r.vehicleId)?.name || 'Veículo',
        eval: evaluateReminder(r, vehicleMap.get(r.vehicleId)),
        dueText:
          r.targetOdometer > 0 && r.dueDate
            ? `${formatKm(r.targetOdometer)} · ${formatDateBR(r.dueDate)}`
            : r.targetOdometer > 0
              ? formatKm(r.targetOdometer)
              : formatDateBR(r.dueDate),
      }));

    const taxAlerts = fTax
      .filter((t) => t.status === 'pending')
      .map((t) => {
        const ev = evaluateTax(t);
        return {
          kind: 'tax' as const,
          id: t.id,
          title: t.title,
          vehicleName: vehicleMap.get(t.vehicleId)?.name || 'Veículo',
          eval: ev,
          dueText: `${formatCurrency(t.amount)} · ${formatDateBR(t.dueDate)}`,
        };
      });

    const combined = [...remAlerts, ...taxAlerts].sort((a, b) => {
      const rank = { overdue: 0, soon: 1, ok: 2, completed: 3 };
      return rank[a.eval.severity] - rank[b.eval.severity];
    });
    const urgentCount = combined.filter((i) => i.eval.severity === 'overdue' || i.eval.severity === 'soon').length;
    return { list: combined.slice(0, 6), totalActive: combined.length, urgentCount };
  }, [fRem, fTax, vehicleMap]);

  const chartData = useMemo(() => {
    const months = getLastNMonths(6);
    return months.map((m) => ({
      month: monthLabelShort(m),
      Combustível: Number(fFuel.filter((i) => i.date.startsWith(m)).reduce((s, i) => s + i.totalCost, 0).toFixed(2)),
      Manutenção: Number(fMnt.filter((i) => i.date.startsWith(m)).reduce((s, i) => s + i.cost, 0).toFixed(2)),
      Impostos: Number(
        fTax
          .filter((i) => i.status === 'paid' && (i.paidDate || i.dueDate).startsWith(m))
          .reduce((s, i) => s + i.amount, 0)
          .toFixed(2)
      ),
      Gastos: Number(fExp.filter((i) => i.date.startsWith(m)).reduce((s, i) => s + i.amount, 0).toFixed(2)),
    }));
  }, [fFuel, fMnt, fTax, fExp]);

  const recentFeed = useMemo(() => {
    const items = [
      ...fFuel.map((i) => ({
        id: `f_${i.id}`,
        date: i.date,
        type: 'Abastecimento',
        title: `${ENERGY_LABELS[i.energyType]} (${formatNumber(i.quantity, 1)} ${UNIT_LABELS[i.unit]})`,
        vehicle: vehicleMap.get(i.vehicleId)?.name || 'Veículo',
        value: i.totalCost,
        view: 'fuel' as AppView,
      })),
      ...fExp.map((i) => ({
        id: `e_${i.id}`,
        date: i.date,
        type: 'Gasto',
        title: i.title,
        vehicle: vehicleMap.get(i.vehicleId)?.name || 'Veículo',
        value: i.amount,
        view: 'expenses' as AppView,
      })),
      ...fMnt.map((i) => ({
        id: `m_${i.id}`,
        date: i.date,
        type: 'Manutenção',
        title: i.title,
        vehicle: vehicleMap.get(i.vehicleId)?.name || 'Veículo',
        value: i.cost,
        view: 'maintenance' as AppView,
      })),
      ...fTax.map((i) => ({
        id: `t_${i.id}`,
        date: i.paidDate || i.dueDate,
        type: i.status === 'paid' ? 'Imposto pago' : 'Imposto',
        title: i.title,
        vehicle: vehicleMap.get(i.vehicleId)?.name || 'Veículo',
        value: i.amount,
        view: 'taxes' as AppView,
      })),
    ];
    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  }, [fFuel, fExp, fMnt, fTax, vehicleMap]);

  const handleExportCSV = () => {
    const headers = ['Data', 'Tipo', 'Veículo', 'Descrição', 'Valor (BRL)'];
    const rows = [
      ...fFuel.map((i) => [
        formatDateBR(i.date),
        'Abastecimento/Recarga',
        vehicleMap.get(i.vehicleId)?.name || '',
        `${ENERGY_LABELS[i.energyType]} ${formatNumber(i.quantity, 2)} ${UNIT_LABELS[i.unit]}`,
        i.totalCost.toFixed(2).replace('.', ','),
      ]),
      ...fExp.map((i) => [
        formatDateBR(i.date),
        'Gasto',
        vehicleMap.get(i.vehicleId)?.name || '',
        i.title,
        i.amount.toFixed(2).replace('.', ','),
      ]),
      ...fMnt.map((i) => [
        formatDateBR(i.date),
        'Manutenção',
        vehicleMap.get(i.vehicleId)?.name || '',
        i.title,
        i.cost.toFixed(2).replace('.', ','),
      ]),
      ...fTax.map((i) => [
        formatDateBR(i.dueDate),
        `Imposto (${i.status === 'paid' ? 'Pago' : 'Pendente'})`,
        vehicleMap.get(i.vehicleId)?.name || '',
        i.title,
        i.amount.toFixed(2).replace('.', ','),
      ]),
    ];
    downloadCSV(`garagem360-extrato-${currentMonthKey()}.csv`, headers, rows);
  };

  if (vehicles.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-8 sm:p-12 text-center max-w-2xl mx-auto mt-6">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-400">
          <Car className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
          Bem-vindo à sua Garagem360
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          Cadastre seu primeiro carro ou moto (elétrico, GNV ou combustível líquido) para acompanhar
          consumo, gastos, manutenções, impostos e lembretes na nuvem.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onAddVehicle}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Cadastrar primeiro veículo
          </button>
          <button
            type="button"
            disabled={loadingSample}
            onClick={onLoadSample}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            {loadingSample ? 'Carregando...' : 'Carregar dados de exemplo'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header action strip for selected vehicle */}
      {activeVehicle && (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden grid sm:grid-cols-[240px_1fr] items-stretch">
          <div className="aspect-[16/9] sm:aspect-auto bg-slate-100 dark:bg-slate-800">
            <VehicleImage
              type={activeVehicle.type}
              propulsion={activeVehicle.propulsion}
              brand={activeVehicle.brand}
              model={activeVehicle.model}
              mode={activePhoto?.mode}
              photoData={activePhoto?.photoData}
              alt={`${activeVehicle.brand} ${activeVehicle.model}`}
              className="h-full w-full"
            />
          </div>
          <div className="p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{VEHICLE_TYPE_LABELS[activeVehicle.type]}</span>
                <span aria-hidden="true">·</span>
                <span>{PROPULSION_LABELS[activeVehicle.propulsion]}</span>
                {activeVehicle.plate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeVehicle.plate}</span>
                  </>
                )}
              </div>
              <h2 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
                {activeVehicle.name}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {activeVehicle.brand} {activeVehicle.model} · {activeVehicle.year}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Odômetro atual</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatKm(activeVehicle.currentOdometer)}
                </p>
                {activeMaxOdo.odometer > 0 && activeMaxOdo.odometer !== activeVehicle.currentOdometer && (
                  <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                    Maior registro: <span className="font-mono tabular-nums">{formatKm(activeMaxOdo.odometer)}</span>
                    {activeMaxOdo.source ? ` (${activeMaxOdo.source})` : ''}{' '}
                    {onSyncOdometer && (
                      <button
                        type="button"
                        onClick={() => onSyncOdometer(activeVehicle.id, activeMaxOdo.odometer)}
                        className="font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        Ajustar
                      </button>
                    )}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onAddFuel}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Fuel className="h-3.5 w-3.5" />
                  {activeVehicle.propulsion === 'electric' ? 'Registrar recarga' : 'Abastecer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Gasto no mês</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(monthSpend.total)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            Energia {formatCurrency(monthSpend.fuel)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Consumo médio</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {consumptionSummary.avgLabel}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {consumptionSummary.unitLabel}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Custo por km</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {costPerKm !== null ? `${formatCurrency(costPerKm)}` : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {costPerKm !== null ? 'Energia por quilômetro' : 'Aguardando intervalo'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Alertas ativos</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {alerts.urgentCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {alerts.totalActive} {alerts.totalActive === 1 ? 'pendência total' : 'pendências totais'}
          </p>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
        {/* Monthly Expenses Chart */}
        <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Despesas dos últimos 6 meses
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Combustível/recarga, manutenção, impostos e gastos
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Relatórios
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `R$${v}`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Combustível" stackId="a" fill="#0F766E" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Manutenção" stackId="a" fill="#334155" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Impostos" stackId="a" fill="#D97706" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Gastos" stackId="a" fill="#64748B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0F766E]" /> Combustível / Recarga
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#334155]" /> Manutenção
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D97706]" /> Impostos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#64748B]" /> Gastos
            </span>
          </div>
        </section>

        {/* Actionable Reminders & Taxes */}
        <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Lembretes e vencimentos
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Ver todos <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {alerts.list.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400 mb-2" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Tudo em dia</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Nenhum imposto pendente ou lembrete próximo.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {alerts.list.map((item) => {
                const isOverdue = item.eval.severity === 'overdue';
                const isSoon = item.eval.severity === 'soon';
                return (
                  <button
                    key={`${item.kind}_${item.id}`}
                    type="button"
                    onClick={() => onNavigate(item.kind === 'tax' ? 'taxes' : 'reminders')}
                    className="w-full py-3 flex items-start justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        {isOverdue ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                            <AlertCircle className="h-3.5 w-3.5" /> {item.eval.label}
                          </span>
                        ) : isSoon ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                            <Clock className="h-3.5 w-3.5" /> {item.eval.label}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            <BellRing className="h-3.5 w-3.5" /> {item.kind === 'tax' ? 'Imposto' : 'Manutenção'}
                          </span>
                        )}
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {item.vehicleName}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {item.dueText}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Activity */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Atividades recentes
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Últimos {recentFeed.length} registros
          </span>
        </div>

        {recentFeed.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Registre seu primeiro abastecimento, gasto ou manutenção para ver o resumo aqui.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <th className="px-5 py-3">Data</th>
                  <th className="px-5 py-3">Descrição</th>
                  <th className="px-5 py-3 hidden sm:table-cell">Veículo</th>
                  <th className="px-5 py-3 hidden md:table-cell">Tipo</th>
                  <th className="px-5 py-3 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentFeed.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onNavigate(item.view)}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateBR(item.date)}
                    </td>
                    <td className="px-5 py-3 text-slate-900 dark:text-slate-100 font-medium max-w-[240px] truncate">
                      {item.title}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                      {item.vehicle}
                    </td>
                    <td className="px-5 py-3 text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                      {item.type}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(item.value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quick shortcut strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Consumo', desc: 'Abastecimentos e kWh', view: 'fuel' as AppView, icon: Fuel },
          { label: 'Gastos', desc: 'Pedágio, seguro e mais', view: 'expenses' as AppView, icon: Receipt },
          { label: 'Manutenções', desc: 'Revisões e peças', view: 'maintenance' as AppView, icon: Wrench },
          { label: 'Impostos', desc: 'IPVA e documentação', view: 'taxes' as AppView, icon: AlertCircle },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => onNavigate(item.view)}
              className="rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-teal-500/60 dark:hover:border-teal-500/60 transition-colors cursor-pointer"
            >
              <Icon className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">{item.label}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
