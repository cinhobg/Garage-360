import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, SlidersHorizontal, Trash2, Upload, Wrench } from 'lucide-react';
import {
  MaintenanceInput,
  removeMaintenance,
  saveMaintenance,
  saveReminder,
} from '../../data/firestoreService';
import {
  FIELD_LIMITS,
  Maintenance,
  MaintenanceCategory,
  MaintenanceOption,
  MaintenanceOptionKind,
  MaintenanceType,
  Vehicle,
} from '../../types';
import {
  addMonthsISO,
  downloadCSV,
  formatCurrency,
  formatDateBR,
  formatKm,
  formatNumber,
  todayISO,
} from '../../utils/format';
import { resolveMaintenanceOptions } from '../../utils/maintenanceOptions';
import { MaintenanceCsvModal } from '../MaintenanceCsvModal';
import { MaintenanceOptionsModal } from '../MaintenanceOptionsModal';
import { Modal } from '../Modal';

interface MaintenanceViewProps {
  uid: string;
  vehicles: Vehicle[];
  selectedVehicleId: string;
  maintenances: Maintenance[];
  maintenanceOptions: MaintenanceOption[];
  onRecordOdometerChange: (vehicleId: string, id: string, prevOdo: number, nextOdo: number | null) => void;
  onNotify: (msg: string) => void;
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  uid,
  vehicles,
  selectedVehicleId,
  maintenances,
  maintenanceOptions,
  onRecordOdometerChange,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MaintenanceType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [optionsModalOpen, setOptionsModalOpen] = useState(false);
  const [optionsModalTab, setOptionsModalTab] = useState<MaintenanceOptionKind>('category');
  const [editing, setEditing] = useState<Maintenance | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [autoField, setAutoField] = useState<'qty' | 'unit' | 'total' | null>(null);
  const editedOrderRef = React.useRef<('qty' | 'unit' | 'total')[]>([]);

  const [createNextReminder, setCreateNextReminder] = useState(false);
  const [nextKmInterval, setNextKmInterval] = useState(10000);
  const [nextMonthInterval, setNextMonthInterval] = useState(12);

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const typeOpts = useMemo(
    () => resolveMaintenanceOptions(maintenanceOptions, 'type'),
    [maintenanceOptions]
  );
  const categoryOpts = useMemo(
    () => resolveMaintenanceOptions(maintenanceOptions, 'category'),
    [maintenanceOptions]
  );

  React.useEffect(() => {
    if (typeFilter !== 'all' && !typeOpts.visible.some((t) => t.key === typeFilter)) {
      setTypeFilter('all');
    }
  }, [typeFilter, typeOpts.visible]);

  const openOptionsModal = (tab: MaintenanceOptionKind) => {
    setOptionsModalTab(tab);
    setOptionsModalOpen(true);
  };

  const [form, setForm] = useState<MaintenanceInput>({
    vehicleId: vehicles[0]?.id || '',
    date: todayISO(),
    odometer: vehicles[0]?.currentOdometer || 0,
    type: 'preventive',
    category: 'oil',
    title: '',
    quantity: 1,
    unitPrice: 0,
    cost: 0,
    workshop: '',
    notes: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return maintenances
      .filter((i) => (selectedVehicleId === 'all' ? true : i.vehicleId === selectedVehicleId))
      .filter((i) => (typeFilter === 'all' ? true : i.type === typeFilter))
      .filter((i) => {
        if (!q) return true;
        const vName = vehicleMap.get(i.vehicleId)?.name.toLowerCase() || '';
        return (
          i.title.toLowerCase().includes(q) ||
          i.workshop.toLowerCase().includes(q) ||
          vName.includes(q) ||
          categoryOpts.getLabel(i.category).toLowerCase().includes(q) ||
          typeOpts.getLabel(i.type).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  }, [maintenances, selectedVehicleId, typeFilter, search, vehicleMap, categoryOpts, typeOpts]);

  const totalCost = useMemo(() => filtered.reduce((s, i) => s + i.cost, 0), [filtered]);

  const openNew = () => {
    const targetV = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
    if (!targetV) return;
    setEditing(null);
    const preferredCat = targetV.propulsion === 'electric' ? 'ev_service' : 'oil';
    const defaultCategory = categoryOpts.visible.some((c) => c.key === preferredCat)
      ? preferredCat
      : categoryOpts.visible[0]?.key || 'other';
    const defaultType = typeOpts.visible.some((t) => t.key === 'preventive')
      ? 'preventive'
      : typeOpts.visible[0]?.key || 'preventive';
    setForm({
      vehicleId: targetV.id,
      date: todayISO(),
      odometer: targetV.currentOdometer,
      type: defaultType,
      category: defaultCategory,
      title: '',
      quantity: 1,
      unitPrice: 0,
      cost: 0,
      workshop: '',
      notes: '',
    });
    editedOrderRef.current = ['qty'];
    setAutoField(null);
    setCreateNextReminder(false);
    setNextKmInterval(targetV.type === 'motorcycle' ? 3000 : 10000);
    setNextMonthInterval(targetV.type === 'motorcycle' ? 6 : 12);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: Maintenance) => {
    const qty = item.quantity && item.quantity > 0 ? item.quantity : 1;
    const unit =
      typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
        ? item.unitPrice
        : Number((item.cost / qty).toFixed(2));
    setEditing(item);
    setForm({
      vehicleId: item.vehicleId,
      date: item.date,
      odometer: item.odometer,
      type: item.type,
      category: item.category,
      title: item.title,
      quantity: qty,
      unitPrice: unit,
      cost: item.cost,
      workshop: item.workshop,
      notes: item.notes,
    });
    editedOrderRef.current = [
      ...(qty > 0 ? (['qty'] as const) : []),
      ...(unit > 0 ? (['unit'] as const) : []),
    ];
    if (editedOrderRef.current.length < 2 && item.cost > 0) {
      editedOrderRef.current.push('total');
    }
    setAutoField(null);
    setCreateNextReminder(false);
    setFormError('');
    setModalOpen(true);
  };

  const handleCostMetricChange = (field: 'qty' | 'unit' | 'total', rawValue: string) => {
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    const val = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

    const currentQty = form.quantity ?? 0;
    const currentUnit = form.unitPrice ?? 0;
    const currentTotal = form.cost ?? 0;

    const nextQty = field === 'qty' ? val : currentQty;
    const nextUnit = field === 'unit' ? val : currentUnit;
    const nextTotal = field === 'total' ? val : currentTotal;

    if (val <= 0) {
      editedOrderRef.current = editedOrderRef.current.filter((f) => f !== field);
      setAutoField((af) => (af === field ? null : af));
      setForm((prev) => ({
        ...prev,
        quantity: nextQty,
        unitPrice: nextUnit,
        cost: nextTotal,
      }));
      return;
    }

    const nextOrder = [
      ...editedOrderRef.current.filter((f) => f !== field),
      field,
    ].slice(-2) as ('qty' | 'unit' | 'total')[];
    editedOrderRef.current = nextOrder;

    let calcQty = nextQty;
    let calcUnit = nextUnit;
    let calcTotal = nextTotal;
    let nextAuto: 'qty' | 'unit' | 'total' | null = null;

    if (nextOrder.length === 2) {
      const pair = new Set(nextOrder);
      if (!pair.has('total') && nextQty > 0 && nextUnit > 0) {
        calcTotal = Number((nextQty * nextUnit).toFixed(2));
        nextAuto = 'total';
      } else if (!pair.has('qty') && nextTotal > 0 && nextUnit > 0) {
        calcQty = Number((nextTotal / nextUnit).toFixed(2));
        nextAuto = 'qty';
      } else if (!pair.has('unit') && nextTotal > 0 && nextQty > 0) {
        calcUnit = Number((nextTotal / nextQty).toFixed(2));
        nextAuto = 'unit';
      }
    }

    setAutoField(nextAuto);
    setForm((prev) => ({
      ...prev,
      quantity: calcQty,
      unitPrice: calcUnit,
      cost: calcTotal,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Informe o serviço realizado.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const currentOdo = vehicleMap.get(form.vehicleId)?.currentOdometer || 0;
      await saveMaintenance(uid, form, currentOdo, editing?.id);
      if (editing) {
        onRecordOdometerChange(editing.vehicleId, editing.id, editing.odometer, Math.round(form.odometer));
      }

      if (!editing && createNextReminder && (nextKmInterval > 0 || nextMonthInterval > 0)) {
        const targetOdo = nextKmInterval > 0 ? form.odometer + nextKmInterval : 0;
        const dueDate = nextMonthInterval > 0 ? addMonthsISO(form.date, nextMonthInterval) : '';
        await saveReminder(uid, {
          vehicleId: form.vehicleId,
          title: form.title,
          category: form.category,
          triggerType: targetOdo > 0 && dueDate ? 'both' : targetOdo > 0 ? 'odometer' : 'date',
          targetOdometer: targetOdo,
          dueDate,
          intervalKm: Math.max(0, nextKmInterval),
          intervalMonths: Math.max(0, nextMonthInterval),
          notes: `Baseado na manutenção de ${formatDateBR(form.date)}.`,
        });
      }

      onNotify(
        editing
          ? 'Manutenção atualizada.'
          : createNextReminder
            ? 'Manutenção registrada e próximo lembrete agendado.'
            : 'Manutenção registrada.'
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Manutenções e revisões
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Histórico completo com opção de agendar o próximo lembrete automaticamente
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => {
              const targetLabel =
                selectedVehicleId === 'all'
                  ? 'todos'
                  : (vehicleMap.get(selectedVehicleId)?.name || 'veiculo')
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-');
              downloadCSV(
                `manutencoes-${targetLabel}-${todayISO()}.csv`,
                ['Data', 'Veículo', 'Odometro', 'Tipo', 'Categoria', 'Titulo', 'Quantidade', 'Valor Unitario', 'Valor Total', 'Oficina', 'Observacoes'],
                filtered.map((item) => {
                  const qty = item.quantity && item.quantity > 0 ? item.quantity : 1;
                  const unit =
                    typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
                      ? item.unitPrice
                      : Number((item.cost / qty).toFixed(2));
                  return [
                    formatDateBR(item.date),
                    vehicleMap.get(item.vehicleId)?.name || '',
                    item.odometer,
                    typeOpts.getLabel(item.type),
                    categoryOpts.getLabel(item.category),
                    item.title,
                    String(qty).replace('.', ','),
                    unit.toFixed(2).replace('.', ','),
                    item.cost.toFixed(2).replace('.', ','),
                    item.workshop,
                    item.notes,
                  ];
                })
              );
              onNotify('CSV de manutenções exportado.');
            }}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => openOptionsModal('category')}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            Tipos e categorias
          </button>
          <button
            type="button"
            disabled={vehicles.length === 0}
            onClick={() => setCsvOpen(true)}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-3.5 py-2 text-xs sm:text-sm font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Importar CSV
          </button>
          <button
            type="button"
            disabled={vehicles.length === 0}
            onClick={openNew}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Nova manutenção
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Investimento total</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totalCost)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Serviços registrados</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {filtered.length}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar serviço, oficina ou veículo..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              typeFilter === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Todas
          </button>
          {typeOpts.visible.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTypeFilter(t.key)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                typeFilter === t.key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Wrench className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhuma manutenção registrada
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Guarde revisões, trocas de óleo, pneus, freios, inspeção GNV e serviços elétricos.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => {
              const v = vehicleMap.get(item.vehicleId);
              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-4 flex items-start justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{typeOpts.getLabel(item.type)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{categoryOpts.getLabel(item.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{v?.name || 'Veículo'}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatDateBR(item.date)} ·{' '}
                      <span className="font-mono tabular-nums">{formatKm(item.odometer)}</span>
                      {item.workshop ? ` · ${item.workshop}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <span className="block font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(item.cost)}
                      </span>
                      {typeof item.quantity === 'number' && item.quantity > 0 && item.quantity !== 1 && (
                        <span className="block font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {formatNumber(item.quantity, item.quantity % 1 === 0 ? 0 : 2)} ×{' '}
                          {formatCurrency(
                            typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
                              ? item.unitPrice
                              : item.cost / item.quantity
                          )}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label="Editar"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeMaintenance(item.id);
                        onRecordOdometerChange(item.vehicleId, item.id, item.odometer, null);
                        onNotify('Manutenção removida.');
                      }}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar manutenção' : 'Registrar manutenção'}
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
                onChange={(e) => {
                  const v = vehicleMap.get(e.target.value);
                  setForm({ ...form, vehicleId: e.target.value, odometer: v?.currentOdometer || 0 });
                }}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Serviço realizado *
              </label>
              <input
                required
                maxLength={FIELD_LIMITS.maintenanceTitle}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: Troca de óleo e filtros, Revisão 20.000 km"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Tipo
                </label>
                <button
                  type="button"
                  onClick={() => openOptionsModal('type')}
                  className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Editar
                </button>
              </div>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as MaintenanceType })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {typeOpts.visible.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
                {!typeOpts.visible.some((t) => t.key === form.type) && (
                  <option value={form.type}>{typeOpts.getLabel(form.type)}</option>
                )}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Categoria
                </label>
                <button
                  type="button"
                  onClick={() => openOptionsModal('category')}
                  className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Editar
                </button>
              </div>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as MaintenanceCategory })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {categoryOpts.visible.map((cat) => (
                  <option key={cat.key} value={cat.key}>{cat.label}</option>
                ))}
                {!categoryOpts.visible.some((cat) => cat.key === form.category) && (
                  <option value={form.category}>{categoryOpts.getLabel(form.category)}</option>
                )}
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
                step={1}
                min={0}
                max={9999999}
                value={form.odometer}
                onChange={(e) => setForm({ ...form, odometer: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  <span>Quantidade</span>
                  {autoField === 'qty' && (
                    <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                      calculado
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  max={100000}
                  value={form.quantity || ''}
                  onChange={(e) => handleCostMetricChange('qty', e.target.value)}
                  placeholder="1"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  <span>Valor unitário (R$)</span>
                  {autoField === 'unit' && (
                    <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                      calculado
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={1000000}
                  value={form.unitPrice || ''}
                  onChange={(e) => handleCostMetricChange('unit', e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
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
                  max={1000000}
                  value={form.cost || ''}
                  onChange={(e) => handleCostMetricChange('total', e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <p className="sm:col-span-3 -mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Preencha 2 campos e o 3º é calculado automaticamente.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Oficina / Concessionária
              </label>
              <input
                maxLength={FIELD_LIMITS.workshop}
                value={form.workshop}
                onChange={(e) => setForm({ ...form, workshop: e.target.value })}
                placeholder="Ex.: Oficina Central"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Peças / Observações
              </label>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.maintenanceNotes}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            {!editing && (
              <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={createNextReminder}
                    onChange={(e) => setCreateNextReminder(e.target.checked)}
                    className="h-4 w-4 rounded accent-teal-700"
                  />
                  <span>Agendar próximo lembrete automaticamente</span>
                </label>
                {createNextReminder && (
                  <div className="grid grid-cols-2 gap-3 pl-6">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        A cada (km)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={nextKmInterval}
                        onChange={(e) => setNextKmInterval(Number(e.target.value))}
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        A cada (meses)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={nextMonthInterval}
                        onChange={(e) => setNextMonthInterval(Number(e.target.value))}
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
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
              {saving ? 'Salvando...' : editing ? 'Atualizar' : 'Salvar manutenção'}
            </button>
          </div>
        </form>
      </Modal>

      <MaintenanceCsvModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        uid={uid}
        vehicles={vehicles}
        defaultVehicleId={selectedVehicleId === 'all' ? vehicles[0]?.id || '' : selectedVehicleId}
        maintenanceOptions={maintenanceOptions}
        onImported={(count, vehicleName, updatedOdometer) => {
          const odoMsg = updatedOdometer
            ? ` Odômetro atualizado para ${formatKm(updatedOdometer)}.`
            : '';
          onNotify(`${count} ${count === 1 ? 'manutenção importada' : 'manutenções importadas'} para ${vehicleName}.${odoMsg}`);
        }}
      />

      <MaintenanceOptionsModal
        open={optionsModalOpen}
        initialTab={optionsModalTab}
        onClose={() => setOptionsModalOpen(false)}
        uid={uid}
        options={maintenanceOptions}
        onNotify={onNotify}
      />
    </div>
  );
};
