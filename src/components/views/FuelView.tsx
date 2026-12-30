import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Fuel, Pencil, Plus, Search, Trash2, Zap } from 'lucide-react';
import { FuelLogInput, removeFuelLog, saveFuelLog } from '../../data/firestoreService';
import {
  CHARGE_TYPE_LABELS,
  ChargeType,
  ENERGY_LABELS,
  EnergyType,
  FIELD_LIMITS,
  FuelLog,
  getAllowedEnergyTypes,
  getUnitForEnergy,
  UNIT_LABELS,
  Vehicle,
} from '../../types';
import {
  computeFuelMetrics,
  efficiencyUnitLabel,
  formatCurrency,
  formatDateBR,
  formatKm,
  formatNumber,
  todayISO,
} from '../../utils/format';
import { Modal } from '../Modal';

interface FuelViewProps {
  uid: string;
  vehicles: Vehicle[];
  selectedVehicleId: string;
  fuelLogs: FuelLog[];
  openCreateSignal: number;
  onRecordOdometerChange: (vehicleId: string, id: string, prevOdo: number, nextOdo: number | null) => void;
  onNotify: (msg: string) => void;
}

export const FuelView: React.FC<FuelViewProps> = ({
  uid,
  vehicles,
  selectedVehicleId,
  fuelLogs,
  openCreateSignal,
  onRecordOdometerChange,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [energyFilter, setEnergyFilter] = useState<'all' | EnergyType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FuelLog | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [autoField, setAutoField] = useState<'qty' | 'price' | 'total' | null>(null);
  const editedOrderRef = React.useRef<('qty' | 'price' | 'total')[]>([]);

  const defaultVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];

  const [form, setForm] = useState<FuelLogInput>({
    vehicleId: defaultVehicle?.id || '',
    date: todayISO(),
    odometer: defaultVehicle?.currentOdometer || 0,
    energyType: defaultVehicle ? getAllowedEnergyTypes(defaultVehicle)[0] : 'gasoline',
    unit: defaultVehicle ? getUnitForEnergy(getAllowedEnergyTypes(defaultVehicle)[0]) : 'L',
    quantity: 0,
    pricePerUnit: 0,
    totalCost: 0,
    fullTank: true,
    chargeType: 'home',
    batteryStart: 20,
    batteryEnd: 90,
    station: '',
    notes: '',
  });

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const enrichedAll = useMemo(() => computeFuelMetrics(fuelLogs), [fuelLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedAll
      .filter((log) => (selectedVehicleId === 'all' ? true : log.vehicleId === selectedVehicleId))
      .filter((log) => (energyFilter === 'all' ? true : log.energyType === energyFilter))
      .filter((log) => {
        if (!q) return true;
        const vName = vehicleMap.get(log.vehicleId)?.name.toLowerCase() || '';
        return (
          vName.includes(q) ||
          log.station.toLowerCase().includes(q) ||
          ENERGY_LABELS[log.energyType].toLowerCase().includes(q) ||
          log.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.odometer - a.odometer;
      });
  }, [enrichedAll, selectedVehicleId, energyFilter, search, vehicleMap]);

  const totals = useMemo(() => {
    const spent = filtered.reduce((s, i) => s + i.totalCost, 0);
    const validEff = filtered.filter((i) => i.efficiency !== null && i.efficiency > 0);
    const avgEff =
      validEff.length > 0
        ? validEff.reduce((s, i) => s + (i.efficiency || 0), 0) / validEff.length
        : null;
    const effUnit = validEff[0] ? efficiencyUnitLabel(validEff[0].unit) : '';
    return { spent, count: filtered.length, avgEff, effUnit };
  }, [filtered]);

  const trendData = useMemo(() => {
    return [...filtered]
      .filter((i) => i.efficiency !== null && i.efficiency > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer)
      .slice(-12)
      .map((i) => ({
        date: formatDateBR(i.date).slice(0, 5),
        eficiencia: Number((i.efficiency || 0).toFixed(2)),
        unit: efficiencyUnitLabel(i.unit),
      }));
  }, [filtered]);

  const openNew = () => {
    const targetV = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
    if (!targetV) return;
    const allowed = getAllowedEnergyTypes(targetV);
    const eType = allowed[0];
    setEditing(null);
    setForm({
      vehicleId: targetV.id,
      date: todayISO(),
      odometer: targetV.currentOdometer,
      energyType: eType,
      unit: getUnitForEnergy(eType),
      quantity: 0,
      pricePerUnit: eType === 'electric' ? 0.89 : eType === 'cng' ? 4.59 : 6.19,
      totalCost: 0,
      fullTank: true,
      chargeType: eType === 'electric' ? 'home' : '',
      batteryStart: 20,
      batteryEnd: 90,
      station: '',
      notes: '',
    });
    editedOrderRef.current = ['price'];
    setAutoField(null);
    setFormError('');
    setModalOpen(true);
  };

  const lastSignalRef = React.useRef(openCreateSignal);
  React.useEffect(() => {
    if (openCreateSignal > lastSignalRef.current) {
      lastSignalRef.current = openCreateSignal;
      openNew();
    }
  });

  const openEdit = (log: FuelLog) => {
    setEditing(log);
    setForm({
      vehicleId: log.vehicleId,
      date: log.date,
      odometer: log.odometer,
      energyType: log.energyType,
      unit: log.unit,
      quantity: log.quantity,
      pricePerUnit: log.pricePerUnit,
      totalCost: log.totalCost,
      fullTank: log.fullTank,
      chargeType: log.chargeType,
      batteryStart: log.batteryStart,
      batteryEnd: log.batteryEnd,
      station: log.station,
      notes: log.notes,
    });
    editedOrderRef.current = [
      ...(log.quantity > 0 ? (['qty'] as const) : []),
      ...(log.pricePerUnit > 0 ? (['price'] as const) : []),
    ];
    if (editedOrderRef.current.length < 2 && log.totalCost > 0) {
      editedOrderRef.current.push('total');
    }
    setAutoField(null);
    setFormError('');
    setModalOpen(true);
  };

  const formVehicle = vehicleMap.get(form.vehicleId) || vehicles[0];
  const allowedEnergies = formVehicle ? getAllowedEnergyTypes(formVehicle) : ['gasoline' as EnergyType];

  const handleVehicleChange = (vehId: string) => {
    const v = vehicleMap.get(vehId);
    if (!v) return;
    const eType = getAllowedEnergyTypes(v)[0];
    setForm((prev) => ({
      ...prev,
      vehicleId: vehId,
      odometer: v.currentOdometer,
      energyType: eType,
      unit: getUnitForEnergy(eType),
      chargeType: eType === 'electric' ? 'home' : '',
    }));
  };

  const handleMetricChange = (field: 'qty' | 'price' | 'total', rawValue: string) => {
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    const val = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

    const nextQty = field === 'qty' ? val : form.quantity;
    const nextPrice = field === 'price' ? val : form.pricePerUnit;
    const nextTotal = field === 'total' ? val : form.totalCost;

    if (val <= 0) {
      editedOrderRef.current = editedOrderRef.current.filter((f) => f !== field);
      setAutoField((af) => (af === field ? null : af));
      setForm((prev) => ({
        ...prev,
        quantity: nextQty,
        pricePerUnit: nextPrice,
        totalCost: nextTotal,
      }));
      return;
    }

    const nextOrder = [
      ...editedOrderRef.current.filter((f) => f !== field),
      field,
    ].slice(-2) as ('qty' | 'price' | 'total')[];
    editedOrderRef.current = nextOrder;

    let calcQty = nextQty;
    let calcPrice = nextPrice;
    let calcTotal = nextTotal;
    let nextAuto: 'qty' | 'price' | 'total' | null = null;

    if (nextOrder.length === 2) {
      const pair = new Set(nextOrder);
      if (!pair.has('total') && nextQty > 0 && nextPrice > 0) {
        calcTotal = Number((nextQty * nextPrice).toFixed(2));
        nextAuto = 'total';
      } else if (!pair.has('qty') && nextTotal > 0 && nextPrice > 0) {
        calcQty = Number((nextTotal / nextPrice).toFixed(2));
        nextAuto = 'qty';
      } else if (!pair.has('price') && nextTotal > 0 && nextQty > 0) {
        calcPrice = Number((nextTotal / nextQty).toFixed(3));
        nextAuto = 'price';
      }
    }

    setAutoField(nextAuto);
    setForm((prev) => ({
      ...prev,
      quantity: calcQty,
      pricePerUnit: calcPrice,
      totalCost: calcTotal,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vehicleId || form.quantity <= 0) {
      setFormError('Informe veículo e quantidade maior que zero.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const currentOdo = vehicleMap.get(form.vehicleId)?.currentOdometer || 0;
      await saveFuelLog(uid, form, currentOdo, editing?.id);
      if (editing) {
        onRecordOdometerChange(editing.vehicleId, editing.id, editing.odometer, Math.round(form.odometer));
      }
      onNotify(editing ? 'Registro atualizado.' : 'Abastecimento / recarga registrado.');
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (log: FuelLog) => {
    await removeFuelLog(log.id);
    onRecordOdometerChange(log.vehicleId, log.id, log.odometer, null);
    onNotify('Registro removido.');
  };

  const isEV = form.energyType === 'electric';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Consumo e abastecimentos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Combustível líquido (km/L), GNV (km/m³) e recarga elétrica (km/kWh)
          </p>
        </div>
        <button
          type="button"
          disabled={vehicles.length === 0}
          onClick={openNew}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Novo registro
        </button>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total gasto</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totals.spent)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Eficiência média</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {totals.avgEff ? `${formatNumber(totals.avgEff, 1)} ${totals.effUnit}` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Registros</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {totals.count}
          </p>
        </div>
      </div>

      {/* Trend Chart */}
      {trendData.length >= 2 && (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Evolução de eficiência ({trendData[0].unit})
          </h3>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [`${formatNumber(Number(v), 2)} ${trendData[0].unit}`, 'Consumo']}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="eficiencia"
                  stroke="#0F766E"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#0F766E' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Search & Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por posto, carregador ou veículo..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
          {(['all', 'gasoline', 'ethanol', 'cng', 'electric', 'diesel'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setEnergyFilter(key)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                energyFilter === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {key === 'all' ? 'Todos' : ENERGY_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Table / List */}
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Fuel className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhum abastecimento ou recarga encontrado
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Registre dois abastecimentos completos para calcular automaticamente km/L, km/m³ ou km/kWh.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((log) => {
              const v = vehicleMap.get(log.vehicleId);
              return (
                <div
                  key={log.id}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400">
                      {log.energyType === 'electric' ? (
                        <Zap className="h-4 w-4" />
                      ) : (
                        <Fuel className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                        <span>{ENERGY_LABELS[log.energyType]}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {formatNumber(log.quantity, 2)} {UNIT_LABELS[log.unit]}
                        </span>
                        {log.efficiency && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="font-mono tabular-nums text-xs font-semibold text-teal-700 dark:text-teal-400">
                              {formatNumber(log.efficiency, 1)} {efficiencyUnitLabel(log.unit)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {formatDateBR(log.date)} · {v?.name || 'Veículo'} ·{' '}
                        <span className="font-mono tabular-nums">{formatKm(log.odometer)}</span>
                        {log.station ? ` · ${log.station}` : ''}
                      </p>
                      {log.energyType === 'electric' && log.batteryEnd > log.batteryStart && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Bateria {log.batteryStart}% → {log.batteryEnd}%
                          {log.chargeType ? ` · ${CHARGE_TYPE_LABELS[log.chargeType]}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(log.totalCost)}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatCurrency(log.pricePerUnit)}/{UNIT_LABELS[log.unit]}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(log)}
                      aria-label="Editar"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(log)}
                      aria-label="Excluir"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Fuel Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar registro de energia' : isEV ? 'Registrar recarga elétrica' : 'Registrar abastecimento'}
        subtitle="O odômetro do veículo é atualizado automaticamente se maior"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Veículo
              </label>
              <select
                disabled={!!editing}
                value={form.vehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.brand} {v.model})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Data
              </label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Odômetro (km)
              </label>
              <input
                type="number"
                required
                step={1}
                min={0}
                max={9999999}
                value={form.odometer}
                onChange={(e) => setForm({ ...form, odometer: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            {allowedEnergies.length > 1 && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Combustível utilizado
                </label>
                <div className={`grid gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 ${allowedEnergies.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {allowedEnergies.map((et) => (
                    <button
                      key={et}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          energyType: et,
                          unit: getUnitForEnergy(et),
                          chargeType: et === 'electric' ? 'home' : '',
                        }))
                      }
                      className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        form.energyType === et
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {ENERGY_LABELS[et]} ({UNIT_LABELS[getUnitForEnergy(et)]})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                <span>Quantidade ({UNIT_LABELS[form.unit]})</span>
                {autoField === 'qty' && (
                  <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                    calculado
                  </span>
                )}
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                max={1000}
                required
                value={form.quantity || ''}
                onChange={(e) => handleMetricChange('qty', e.target.value)}
                placeholder={isEV ? 'Ex.: 42.5' : 'Ex.: 38.0'}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                <span>Preço por {UNIT_LABELS[form.unit]} (R$)</span>
                {autoField === 'price' && (
                  <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                    calculado
                  </span>
                )}
              </label>
              <input
                type="number"
                step="0.001"
                min={0}
                max={500}
                value={form.pricePerUnit || ''}
                onChange={(e) => handleMetricChange('price', e.target.value)}
                placeholder={isEV ? '0.89' : '6.19'}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                <span>Valor total (R$)</span>
                {autoField === 'total' && (
                  <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                    calculado
                  </span>
                )}
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={100000}
                value={form.totalCost || ''}
                onChange={(e) => handleMetricChange('total', e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Preencha 2 campos e o 3º é calculado automaticamente.
              </p>
            </div>

            {isEV && (
              <>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tipo de recarga
                  </label>
                  <select
                    value={form.chargeType}
                    onChange={(e) => setForm({ ...form, chargeType: e.target.value as ChargeType })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="home">{CHARGE_TYPE_LABELS.home}</option>
                    <option value="public_ac">{CHARGE_TYPE_LABELS.public_ac}</option>
                    <option value="fast_dc">{CHARGE_TYPE_LABELS.fast_dc}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bateria inicial (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.batteryStart}
                    onChange={(e) => setForm({ ...form, batteryStart: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bateria final (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.batteryEnd}
                    onChange={(e) => setForm({ ...form, batteryEnd: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.fullTank}
                  onChange={(e) => setForm({ ...form, fullTank: e.target.checked })}
                  className="h-4 w-4 rounded accent-teal-700"
                />
                <span>
                  {isEV ? 'Carga completa / referência para cálculo de km/kWh' : 'Tanque / cilindro cheio (calcula consumo médio)'}
                </span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isEV ? 'Local / Eletroposto' : 'Posto'}
              </label>
              <input
                maxLength={FIELD_LIMITS.station}
                value={form.station}
                onChange={(e) => setForm({ ...form, station: e.target.value })}
                placeholder={isEV ? 'Ex.: Wallbox Residencial' : 'Ex.: Posto Shell Centro'}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Observações
              </label>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.notes}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : editing ? 'Atualizar' : 'Salvar registro'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
