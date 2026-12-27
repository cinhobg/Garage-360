import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Fuel,
  Printer,
  Wrench,
} from 'lucide-react';
import {
  ENERGY_LABELS,
  EnergyType,
  Expense,
  EXPENSE_CATEGORY_LABELS,
  FuelLog,
  Maintenance,
  MaintenanceCategory,
  MaintenanceOption,
  MaintenanceType,
  TAX_CATEGORY_LABELS,
  TaxCategory,
  TaxRecord,
  UNIT_LABELS,
  Vehicle,
} from '../../types';
import {
  computeFuelMetrics,
  downloadCSV,
  efficiencyUnitLabel,
  evaluateTax,
  formatCurrency,
  formatDateBR,
  formatKm,
  formatNumber,
  monthLabelShort,
  todayISO,
} from '../../utils/format';
import { resolveMaintenanceOptions } from '../../utils/maintenanceOptions';

type ReportTab = 'overview' | 'fuel' | 'maintenance' | 'taxes';
type PeriodPreset = 'month' | '3m' | '6m' | 'year' | 'all' | 'custom';

interface ReportsViewProps {
  vehicles: Vehicle[];
  selectedVehicleId: string;
  onSelectVehicle: (id: string) => void;
  fuelLogs: FuelLog[];
  expenses: Expense[];
  maintenances: Maintenance[];
  maintenanceOptions: MaintenanceOption[];
  taxes: TaxRecord[];
  onNotify: (msg: string) => void;
}

function getPresetRange(preset: PeriodPreset): { start: string; end: string } {
  const today = todayISO();
  const now = new Date(`${today}T12:00:00`);
  if (preset === 'all') return { start: '', end: '' };
  if (preset === 'month') {
    const start = `${today.slice(0, 7)}-01`;
    return { start, end: today };
  }
  if (preset === '3m') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 2);
    return {
      start: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`,
      end: today,
    };
  }
  if (preset === '6m') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 5);
    return {
      start: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`,
      end: today,
    };
  }
  if (preset === 'year') {
    return { start: `${now.getFullYear()}-01-01`, end: `${now.getFullYear()}-12-31` };
  }
  return { start: '', end: '' };
}

function inRange(dateStr: string, start: string, end: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

const PERIOD_LABELS: Record<PeriodPreset, string> = {
  month: 'Este mês',
  '3m': '3 meses',
  '6m': '6 meses',
  year: 'Este ano',
  all: 'Tudo',
  custom: 'Período',
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  fuelLogs,
  expenses,
  maintenances,
  maintenanceOptions,
  taxes,
  onNotify,
}) => {
  const typeOpts = useMemo(
    () => resolveMaintenanceOptions(maintenanceOptions, 'type'),
    [maintenanceOptions]
  );
  const categoryOpts = useMemo(
    () => resolveMaintenanceOptions(maintenanceOptions, 'category'),
    [maintenanceOptions]
  );
  const [tab, setTab] = useState<ReportTab>('overview');
  const [preset, setPreset] = useState<PeriodPreset>('6m');
  const [customStart, setCustomStart] = useState(() => getPresetRange('6m').start);
  const [customEnd, setCustomEnd] = useState(() => todayISO());

  const range = useMemo(
    () => (preset === 'custom' ? { start: customStart, end: customEnd } : getPresetRange(preset)),
    [preset, customStart, customEnd]
  );

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  const scopedFuel = useMemo(() => {
    const byVeh = selectedVehicleId === 'all' ? fuelLogs : fuelLogs.filter((i) => i.vehicleId === selectedVehicleId);
    // Compute metrics over full vehicle history first so boundary efficiency stays accurate
    return computeFuelMetrics(byVeh)
      .filter((i) => inRange(i.date, range.start, range.end))
      .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  }, [fuelLogs, selectedVehicleId, range]);

  const scopedExpenses = useMemo(
    () =>
      expenses
        .filter((i) => (selectedVehicleId === 'all' ? true : i.vehicleId === selectedVehicleId))
        .filter((i) => inRange(i.date, range.start, range.end))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, selectedVehicleId, range]
  );

  const scopedMaintenances = useMemo(
    () =>
      maintenances
        .filter((i) => (selectedVehicleId === 'all' ? true : i.vehicleId === selectedVehicleId))
        .filter((i) => inRange(i.date, range.start, range.end))
        .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer),
    [maintenances, selectedVehicleId, range]
  );

  const scopedTaxes = useMemo(
    () =>
      taxes
        .filter((i) => (selectedVehicleId === 'all' ? true : i.vehicleId === selectedVehicleId))
        .filter((i) => inRange(i.status === 'paid' && i.paidDate ? i.paidDate : i.dueDate, range.start, range.end))
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [taxes, selectedVehicleId, range]
  );

  // Totals
  const totals = useMemo(() => {
    const fuel = scopedFuel.reduce((s, i) => s + i.totalCost, 0);
    const exp = scopedExpenses.reduce((s, i) => s + i.amount, 0);
    const mnt = scopedMaintenances.reduce((s, i) => s + i.cost, 0);
    const taxPaid = scopedTaxes.filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount, 0);
    const taxPending = scopedTaxes.filter((i) => i.status === 'pending').reduce((s, i) => s + i.amount, 0);
    const taxOverdue = scopedTaxes.filter((i) => evaluateTax(i).severity === 'overdue').length;
    return {
      fuel,
      exp,
      mnt,
      taxPaid,
      taxPending,
      taxTotal: taxPaid + taxPending,
      taxOverdue,
      grandTotal: fuel + exp + mnt + taxPaid,
    };
  }, [scopedFuel, scopedExpenses, scopedMaintenances, scopedTaxes]);

  // Fuel breakdown by energy type
  const fuelByEnergy = useMemo(() => {
    const map = new Map<
      EnergyType,
      {
        energyType: EnergyType;
        unit: 'L' | 'm3' | 'kWh';
        count: number;
        totalQty: number;
        totalCost: number;
        effSum: number;
        effCount: number;
        cpkSum: number;
        cpkCount: number;
      }
    >();

    for (const log of scopedFuel) {
      const existing = map.get(log.energyType) || {
        energyType: log.energyType,
        unit: log.unit,
        count: 0,
        totalQty: 0,
        totalCost: 0,
        effSum: 0,
        effCount: 0,
        cpkSum: 0,
        cpkCount: 0,
      };
      existing.count += 1;
      existing.totalQty += log.quantity;
      existing.totalCost += log.totalCost;
      if (log.efficiency && log.efficiency > 0) {
        existing.effSum += log.efficiency;
        existing.effCount += 1;
      }
      if (log.costPerKm && log.costPerKm > 0) {
        existing.cpkSum += log.costPerKm;
        existing.cpkCount += 1;
      }
      map.set(log.energyType, existing);
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        avgPrice: item.totalQty > 0 ? item.totalCost / item.totalQty : 0,
        avgEfficiency: item.effCount > 0 ? item.effSum / item.effCount : null,
        avgCostPerKm: item.cpkCount > 0 ? item.cpkSum / item.cpkCount : null,
      }))
      .sort((a, b) => b.totalCost - a.totalCost);
  }, [scopedFuel]);

  const fuelTrend = useMemo(() => {
    return [...scopedFuel]
      .filter((i) => i.efficiency !== null && i.efficiency > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer)
      .map((i) => ({
        label: formatDateBR(i.date).slice(0, 5),
        eficiencia: Number((i.efficiency || 0).toFixed(2)),
        unit: efficiencyUnitLabel(i.unit),
      }));
  }, [scopedFuel]);

  // Monthly consolidated evolution
  const monthlyData = useMemo(() => {
    const keys = new Set<string>();
    scopedFuel.forEach((i) => keys.add(i.date.slice(0, 7)));
    scopedExpenses.forEach((i) => keys.add(i.date.slice(0, 7)));
    scopedMaintenances.forEach((i) => keys.add(i.date.slice(0, 7)));
    scopedTaxes.forEach((i) => keys.add((i.paidDate || i.dueDate).slice(0, 7)));

    return Array.from(keys)
      .sort()
      .map((m) => ({
        month: `${monthLabelShort(m)}/${m.slice(2, 4)}`,
        Combustível: Number(scopedFuel.filter((i) => i.date.startsWith(m)).reduce((s, i) => s + i.totalCost, 0).toFixed(2)),
        Manutenção: Number(scopedMaintenances.filter((i) => i.date.startsWith(m)).reduce((s, i) => s + i.cost, 0).toFixed(2)),
        Impostos: Number(
          scopedTaxes
            .filter((i) => i.status === 'paid' && (i.paidDate || i.dueDate).startsWith(m))
            .reduce((s, i) => s + i.amount, 0)
            .toFixed(2)
        ),
        Gastos: Number(scopedExpenses.filter((i) => i.date.startsWith(m)).reduce((s, i) => s + i.amount, 0).toFixed(2)),
      }));
  }, [scopedFuel, scopedExpenses, scopedMaintenances, scopedTaxes]);

  // Maintenance breakdown
  const mntByCategory = useMemo(() => {
    const map = new Map<MaintenanceCategory, { cost: number; count: number }>();
    for (const m of scopedMaintenances) {
      const cur = map.get(m.category) || { cost: 0, count: 0 };
      map.set(m.category, { cost: cur.cost + m.cost, count: cur.count + 1 });
    }
    return Array.from(map.entries())
      .map(([cat, data]) => ({
        category: categoryOpts.getLabel(cat),
        total: Number(data.cost.toFixed(2)),
        count: data.count,
      }))
      .sort((a, b) => b.total - a.total);
  }, [scopedMaintenances, categoryOpts]);

  const mntByType = useMemo(() => {
    const map = new Map<MaintenanceType, { cost: number; count: number }>();
    for (const m of scopedMaintenances) {
      const cur = map.get(m.type) || { cost: 0, count: 0 };
      map.set(m.type, { cost: cur.cost + m.cost, count: cur.count + 1 });
    }
    const keys: string[] = [];
    for (const opt of typeOpts.visible) {
      if (!keys.includes(opt.key)) keys.push(opt.key);
    }
    for (const key of map.keys()) {
      if (!keys.includes(key)) keys.push(key);
    }
    return keys.map((t) => ({
      type: t,
      label: typeOpts.getLabel(t),
      cost: map.get(t)?.cost || 0,
      count: map.get(t)?.count || 0,
    }));
  }, [scopedMaintenances, typeOpts]);

  // Taxes breakdown
  const taxByCategory = useMemo(() => {
    const map = new Map<TaxCategory, { paid: number; pending: number }>();
    for (const t of scopedTaxes) {
      const cur = map.get(t.category) || { paid: 0, pending: 0 };
      if (t.status === 'paid') cur.paid += t.amount;
      else cur.pending += t.amount;
      map.set(t.category, cur);
    }
    return Array.from(map.entries())
      .map(([cat, vals]) => ({
        category: TAX_CATEGORY_LABELS[cat],
        Pago: Number(vals.paid.toFixed(2)),
        Pendente: Number(vals.pending.toFixed(2)),
        total: vals.paid + vals.pending,
      }))
      .sort((a, b) => b.total - a.total);
  }, [scopedTaxes]);

  const handleExportActiveCSV = () => {
    const vehSlug = activeVehicle
      ? activeVehicle.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      : 'todos';
    const stamp = todayISO();

    if (tab === 'fuel') {
      downloadCSV(
        `relatorio-consumo-${vehSlug}-${stamp}.csv`,
        ['Data', 'Veículo', 'Odometro', 'Energia', 'Quantidade', 'Unidade', 'PrecoUnit', 'Total', 'Eficiencia', 'CustoPorKm', 'Posto'],
        scopedFuel.map((i) => [
          formatDateBR(i.date),
          vehicleMap.get(i.vehicleId)?.name || '',
          i.odometer,
          ENERGY_LABELS[i.energyType],
          i.quantity.toFixed(2).replace('.', ','),
          UNIT_LABELS[i.unit],
          i.pricePerUnit.toFixed(3).replace('.', ','),
          i.totalCost.toFixed(2).replace('.', ','),
          i.efficiency ? `${i.efficiency.toFixed(2).replace('.', ',')} ${efficiencyUnitLabel(i.unit)}` : '',
          i.costPerKm ? i.costPerKm.toFixed(2).replace('.', ',') : '',
          i.station,
        ])
      );
      onNotify('Relatório de consumo exportado em CSV.');
      return;
    }

    if (tab === 'maintenance') {
      downloadCSV(
        `relatorio-manutencoes-${vehSlug}-${stamp}.csv`,
        ['Data', 'Veículo', 'Odometro', 'Tipo', 'Categoria', 'Servico', 'Valor', 'Oficina', 'Observacoes'],
        scopedMaintenances.map((i) => [
          formatDateBR(i.date),
          vehicleMap.get(i.vehicleId)?.name || '',
          i.odometer,
          typeOpts.getLabel(i.type),
          categoryOpts.getLabel(i.category),
          i.title,
          i.cost.toFixed(2).replace('.', ','),
          i.workshop,
          i.notes,
        ])
      );
      onNotify('Relatório de manutenções exportado em CSV.');
      return;
    }

    if (tab === 'taxes') {
      downloadCSV(
        `relatorio-impostos-${vehSlug}-${stamp}.csv`,
        ['Vencimento', 'Veículo', 'Categoria', 'Titulo', 'AnoRef', 'Parcela', 'Status', 'DataPagamento', 'Valor'],
        scopedTaxes.map((i) => [
          formatDateBR(i.dueDate),
          vehicleMap.get(i.vehicleId)?.name || '',
          TAX_CATEGORY_LABELS[i.category],
          i.title,
          i.referenceYear,
          i.installment,
          i.status === 'paid' ? 'Pago' : evaluateTax(i).label,
          i.paidDate ? formatDateBR(i.paidDate) : '',
          i.amount.toFixed(2).replace('.', ','),
        ])
      );
      onNotify('Relatório de impostos exportado em CSV.');
      return;
    }

    // Consolidated general CSV
    downloadCSV(
      `relatorio-geral-${vehSlug}-${stamp}.csv`,
      ['Data', 'Origem', 'Veículo', 'Descricao', 'Status', 'Valor'],
      [
        ...scopedFuel.map((i) => [
          formatDateBR(i.date),
          'Consumo',
          vehicleMap.get(i.vehicleId)?.name || '',
          `${ENERGY_LABELS[i.energyType]} (${formatNumber(i.quantity, 2)} ${UNIT_LABELS[i.unit]})`,
          'Realizado',
          i.totalCost.toFixed(2).replace('.', ','),
        ]),
        ...scopedMaintenances.map((i) => [
          formatDateBR(i.date),
          'Manutenção',
          vehicleMap.get(i.vehicleId)?.name || '',
          i.title,
          typeOpts.getLabel(i.type),
          i.cost.toFixed(2).replace('.', ','),
        ]),
        ...scopedTaxes.map((i) => [
          formatDateBR(i.paidDate || i.dueDate),
          'Imposto',
          vehicleMap.get(i.vehicleId)?.name || '',
          i.title,
          i.status === 'paid' ? 'Pago' : 'Pendente',
          i.amount.toFixed(2).replace('.', ','),
        ]),
        ...scopedExpenses.map((i) => [
          formatDateBR(i.date),
          'Gasto',
          vehicleMap.get(i.vehicleId)?.name || '',
          `${i.title} (${EXPENSE_CATEGORY_LABELS[i.category]})`,
          'Realizado',
          i.amount.toFixed(2).replace('.', ','),
        ]),
      ]
    );
    onNotify('Relatório geral exportado em CSV.');
  };

  const periodText =
    preset === 'all'
      ? 'Todo o histórico'
      : range.start && range.end
        ? `${formatDateBR(range.start)} até ${formatDateBR(range.end)}`
        : PERIOD_LABELS[preset];

  const shareList = [
    { label: 'Combustível / Recarga', value: totals.fuel, color: '#0F766E' },
    { label: 'Manutenções', value: totals.mnt, color: '#334155' },
    { label: 'Impostos pagos', value: totals.taxPaid, color: '#D97706' },
    { label: 'Gastos diversos', value: totals.exp, color: '#64748B' },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Relatórios da garagem
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {activeVehicle ? `${activeVehicle.name} · ${activeVehicle.brand} ${activeVehicle.model}` : 'Todos os veículos'} · {periodText}
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            Imprimir / PDF
          </button>
          <button
            type="button"
            onClick={handleExportActiveCSV}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs sm:text-sm font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Filters (hidden in print) */}
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Report type tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-x-auto">
            {(
              [
                { id: 'overview', label: 'Geral', icon: BarChart3 },
                { id: 'fuel', label: 'Consumo', icon: Fuel },
                { id: 'maintenance', label: 'Manutenções', icon: Wrench },
                { id: 'taxes', label: 'Impostos', icon: FileText },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Vehicle filter */}
          <select
            aria-label="Filtrar por veículo"
            value={selectedVehicleId}
            onChange={(e) => onSelectVehicle(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer shrink-0"
          >
            <option value="all">Todos os veículos</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(['month', '3m', '6m', 'year', 'all', 'custom'] as PeriodPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPreset(p)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                preset === p
                  ? 'bg-slate-900 dark:bg-teal-700 text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
              />
              <span className="text-xs text-slate-400">até</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total no período</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totals.grandTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Energia + manut. + impostos pagos + gastos
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Combustível / Recarga</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totals.fuel)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {scopedFuel.length} {scopedFuel.length === 1 ? 'registro' : 'registros'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Manutenções</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totals.mnt)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {scopedMaintenances.length} {scopedMaintenances.length === 1 ? 'serviço' : 'serviços'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Impostos</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totals.taxPaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {totals.taxPending > 0 ? `${formatCurrency(totals.taxPending)} pendente` : 'Tudo quitado'}
          </p>
        </div>
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid lg:grid-cols-[1.45fr_1fr] gap-5">
          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Evolução mensal de custos
            </h3>
            {monthlyData.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Sem movimentações neste período.
              </p>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '12px' }} />
                    <Bar dataKey="Combustível" stackId="a" fill="#0F766E" />
                    <Bar dataKey="Manutenção" stackId="a" fill="#334155" />
                    <Bar dataKey="Impostos" stackId="a" fill="#D97706" />
                    <Bar dataKey="Gastos" stackId="a" fill="#64748B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Participação por área
            </h3>
            <div className="space-y-4">
              {shareList.map((item) => {
                const pct = totals.grandTotal > 0 ? (item.value / totals.grandTotal) * 100 : 0;
                return (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-700 dark:text-slate-300">{item.label}</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(item.value)} · {formatNumber(pct, 1)}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(pct > 0 ? 2 : 0, pct)}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB: FUEL */}
      {tab === 'fuel' && (
        <div className="space-y-5">
          {fuelTrend.length >= 2 && (
            <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Curva de eficiência ({fuelTrend[0].unit})
              </h3>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={fuelTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => [`${formatNumber(Number(v), 2)} ${fuelTrend[0].unit}`, 'Eficiência']} contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '12px' }} />
                    <Line type="monotone" dataKey="eficiencia" stroke="#0F766E" strokeWidth={2.5} dot={{ r: 3.5, fill: '#0F766E' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Resumo por combustível / energia
              </h3>
            </div>
            {fuelByEnergy.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum abastecimento ou recarga neste período.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <th className="px-5 py-3">Energia</th>
                      <th className="px-5 py-3 text-right">Volume</th>
                      <th className="px-5 py-3 text-right">Preço médio</th>
                      <th className="px-5 py-3 text-right">Consumo médio</th>
                      <th className="px-5 py-3 text-right">Custo/km</th>
                      <th className="px-5 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {fuelByEnergy.map((row) => (
                      <tr key={row.energyType}>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {ENERGY_LABELS[row.energyType]}
                          <span className="ml-1.5 text-xs font-normal text-slate-500">({row.count})</span>
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatNumber(row.totalQty, 2)} {UNIT_LABELS[row.unit]}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatCurrency(row.avgPrice)}/{UNIT_LABELS[row.unit]}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                          {row.avgEfficiency ? `${formatNumber(row.avgEfficiency, 1)} ${efficiencyUnitLabel(row.unit)}` : '—'}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {row.avgCostPerKm ? formatCurrency(row.avgCostPerKm) : '—'}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrency(row.totalCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: MAINTENANCE */}
      {tab === 'maintenance' && (
        <div className="space-y-5">
          <div className={`grid gap-3 ${mntByType.length > 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-3'}`}>
            {mntByType.map((item) => (
              <div
                key={item.type}
                className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(item.cost)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {item.count} {item.count === 1 ? 'serviço' : 'serviços'}
                </p>
              </div>
            ))}
          </div>

          {mntByCategory.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Gastos por categoria de manutenção
              </h3>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mntByCategory} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                    <YAxis type="category" dataKey="category" width={130} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '12px' }} />
                    <Bar dataKey="total" fill="#334155" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Detalhamento de manutenções
              </h3>
            </div>
            {scopedMaintenances.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhuma manutenção registrada neste período.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <th className="px-5 py-3">Data</th>
                      <th className="px-5 py-3">Serviço</th>
                      <th className="px-5 py-3 hidden sm:table-cell">Veículo</th>
                      <th className="px-5 py-3 hidden md:table-cell">Categoria</th>
                      <th className="px-5 py-3 text-right">Odômetro</th>
                      <th className="px-5 py-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scopedMaintenances.map((m) => (
                      <tr key={m.id}>
                        <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                          {formatDateBR(m.date)}
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {m.title}
                        </td>
                        <td className="px-5 py-3 text-slate-600 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                          {vehicleMap.get(m.vehicleId)?.name || '—'}
                        </td>
                        <td className="px-5 py-3 text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                          {categoryOpts.getLabel(m.category)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatKm(m.odometer)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrency(m.cost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: TAXES */}
      {tab === 'taxes' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total pago</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatCurrency(totals.taxPaid)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total pendente</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {formatCurrency(totals.taxPending)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Em atraso</p>
              <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${totals.taxOverdue > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>
                {totals.taxOverdue}
              </p>
            </div>
          </div>

          {taxByCategory.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Impostos pagos vs pendentes por categoria
              </h3>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={taxByCategory} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', color: '#0f172a', fontSize: '12px' }} />
                    <Bar dataKey="Pago" stackId="t" fill="#0F766E" />
                    <Bar dataKey="Pendente" stackId="t" fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Detalhamento de impostos e documentação
              </h3>
            </div>
            {scopedTaxes.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum imposto registrado neste período.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <th className="px-5 py-3">Vencimento</th>
                      <th className="px-5 py-3">Título</th>
                      <th className="px-5 py-3 hidden sm:table-cell">Veículo</th>
                      <th className="px-5 py-3 hidden md:table-cell">Categoria</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scopedTaxes.map((t) => {
                      const ev = evaluateTax(t);
                      return (
                        <tr key={t.id}>
                          <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                            {formatDateBR(t.dueDate)}
                          </td>
                          <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                            {t.title}
                          </td>
                          <td className="px-5 py-3 text-slate-600 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                            {vehicleMap.get(t.vehicleId)?.name || '—'}
                          </td>
                          <td className="px-5 py-3 text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                            {TAX_CATEGORY_LABELS[t.category]}
                          </td>
                          <td className="px-5 py-3 text-xs whitespace-nowrap">
                            {ev.severity === 'completed' ? (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Pago
                              </span>
                            ) : ev.severity === 'overdue' ? (
                              <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                                <AlertCircle className="h-3.5 w-3.5" /> Vencido
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                {ev.label}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatCurrency(t.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
