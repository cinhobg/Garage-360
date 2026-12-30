import React, { useMemo, useState } from 'react';
import { Bike, Camera, Car, Gauge, Pencil, Plus, RefreshCw, Trash2, Zap } from 'lucide-react';
import {
  createVehicle,
  deleteVehicleCascade,
  getMaxOdometerRecord,
  updateVehicle,
  updateVehicleOdometer,
  VehicleInput,
} from '../../data/firestoreService';
import {
  DefaultFuelType,
  Expense,
  FIELD_LIMITS,
  FUEL_LABELS,
  FuelLog,
  Maintenance,
  PROPULSION_LABELS,
  PropulsionType,
  Reminder,
  TaxRecord,
  Vehicle,
  VEHICLE_TYPE_LABELS,
  VehiclePhoto,
  VehicleType,
} from '../../types';
import { formatKm, formatNumber } from '../../utils/format';
import { Modal } from '../Modal';
import { VehicleImage } from '../VehicleImage';
import { VehiclePhotoModal } from '../VehiclePhotoModal';

interface VehiclesViewProps {
  uid: string;
  vehicles: Vehicle[];
  vehiclePhotos: VehiclePhoto[];
  selectedVehicleId: string;
  onSelectVehicle: (id: string) => void;
  fuelLogs: FuelLog[];
  expenses: Expense[];
  maintenances: Maintenance[];
  taxes: TaxRecord[];
  reminders: Reminder[];
  openCreateSignal: number;
  onNotify: (msg: string) => void;
}

const emptyForm: VehicleInput = {
  name: '',
  type: 'car',
  propulsion: 'liquid',
  defaultFuel: 'flex',
  brand: '',
  model: '',
  year: new Date().getFullYear(),
  plate: '',
  color: '',
  currentOdometer: 0,
  tankCapacity: 50,
  notes: '',
};

export const VehiclesView: React.FC<VehiclesViewProps> = ({
  uid,
  vehicles,
  vehiclePhotos,
  selectedVehicleId,
  onSelectVehicle,
  fuelLogs,
  expenses,
  maintenances,
  taxes,
  reminders,
  openCreateSignal,
  onNotify,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleInput>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [odoTarget, setOdoTarget] = useState<Vehicle | null>(null);
  const [odoValue, setOdoValue] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [photoTarget, setPhotoTarget] = useState<Vehicle | null>(null);
  const photoMap = useMemo(
    () => new Map(vehiclePhotos.map((p) => [p.vehicleId, p])),
    [vehiclePhotos]
  );

  const lastSignalRef = React.useRef(openCreateSignal);
  React.useEffect(() => {
    if (openCreateSignal > lastSignalRef.current) {
      lastSignalRef.current = openCreateSignal;
      openNew();
    }
  }, [openCreateSignal]);

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setForm({
      name: v.name,
      type: v.type,
      propulsion: v.propulsion,
      defaultFuel: v.defaultFuel,
      brand: v.brand,
      model: v.model,
      year: v.year,
      plate: v.plate,
      color: v.color,
      currentOdometer: v.currentOdometer,
      tankCapacity: v.tankCapacity,
      notes: v.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleTypeChange = (type: VehicleType) => {
    // Motorcycles don't support GNV
    const propulsion: PropulsionType = type === 'motorcycle' && form.propulsion === 'cng' ? 'liquid' : form.propulsion;
    const defaultFuel: DefaultFuelType =
      propulsion === 'electric' ? 'electric' : propulsion === 'cng' ? 'cng' : 'flex';
    setForm((prev) => ({
      ...prev,
      type,
      propulsion,
      defaultFuel,
      tankCapacity: type === 'motorcycle' ? (propulsion === 'electric' ? 5 : 14) : propulsion === 'electric' ? 60 : propulsion === 'cng' ? 16 : 50,
    }));
  };

  const handlePropulsionChange = (propulsion: PropulsionType) => {
    const defaultFuel: DefaultFuelType =
      propulsion === 'electric' ? 'electric' : propulsion === 'cng' ? 'cng' : 'flex';
    setForm((prev) => ({
      ...prev,
      propulsion,
      defaultFuel,
      tankCapacity:
        prev.type === 'motorcycle'
          ? propulsion === 'electric'
            ? 5
            : 14
          : propulsion === 'electric'
            ? 60
            : propulsion === 'cng'
              ? 16
              : 50,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.brand.trim() || !form.model.trim()) {
      setFormError('Preencha apelido, marca e modelo.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await updateVehicle(editing.id, form);
        onNotify('Veículo atualizado na nuvem.');
      } else {
        const id = await createVehicle(uid, form);
        onSelectVehicle(id);
        onNotify('Veículo cadastrado na nuvem.');
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleOdoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!odoTarget) return;
    const next = Number(odoValue);
    if (!Number.isFinite(next) || next < 0) return;
    setSaving(true);
    try {
      await updateVehicleOdometer(odoTarget.id, next);
      onNotify(`Odômetro atualizado para ${formatKm(next)}.`);
      setOdoTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteVehicleCascade(deleteTarget.id, { fuelLogs, expenses, maintenances, taxes, reminders });
      if (selectedVehicleId === deleteTarget.id) {
        onSelectVehicle('all');
      }
      onNotify('Veículo e registros vinculados removidos.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const capacityUnit = form.propulsion === 'electric' ? 'kWh' : form.propulsion === 'cng' ? 'm³' : 'L';
  const capacityLabel =
    form.propulsion === 'electric'
      ? 'Bateria (kWh)'
      : form.propulsion === 'cng'
        ? 'Cilindro GNV (m³)'
        : 'Tanque (L)';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Meus veículos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {vehicles.length} {vehicles.length === 1 ? 'veículo cadastrado' : 'veículos cadastrados'} · Carros e motos
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Adicionar veículo
        </button>
      </div>

      {vehicles.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-10 text-center">
          <Car className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            Nenhum veículo na garagem ainda
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Adicione um carro (elétrico, GNV ou combustível líquido) ou uma moto (elétrica ou combustível líquido).
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-5 min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Cadastrar veículo
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {vehicles.map((v) => {
            const isSelected = selectedVehicleId === v.id;
            const capUnit = v.propulsion === 'electric' ? 'kWh' : v.propulsion === 'cng' ? 'm³' : 'L';
            const logsCount = fuelLogs.filter((l) => l.vehicleId === v.id).length;
            const mntCount = maintenances.filter((m) => m.vehicleId === v.id).length;
            const maxOdoInfo = getMaxOdometerRecord(v.id, fuelLogs, expenses, maintenances);
            const maxRegisteredOdo = maxOdoInfo.odometer;
            const hasHigherOdo = maxRegisteredOdo > v.currentOdometer;
            const hasLowerMaxOdo = maxRegisteredOdo > 0 && maxRegisteredOdo < v.currentOdometer;

            return (
              <article
                key={v.id}
                className={`rounded-2xl bg-white dark:bg-[#111827] border overflow-hidden flex flex-col transition-colors ${
                  isSelected
                    ? 'border-teal-600 dark:border-teal-500'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="relative aspect-[16/9] bg-slate-100 dark:bg-slate-800">
                  <VehicleImage
                    type={v.type}
                    propulsion={v.propulsion}
                    brand={v.brand}
                    model={v.model}
                    mode={photoMap.get(v.id)?.mode}
                    photoData={photoMap.get(v.id)?.photoData}
                    alt={`${v.brand} ${v.model}`}
                    className="h-full w-full"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoTarget(v)}
                    title="Alterar foto do veículo"
                    className="absolute top-2.5 right-2.5 min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900/70 hover:bg-slate-900/85 backdrop-blur-sm px-2.5 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{photoMap.get(v.id)?.mode === 'custom' ? 'Trocar foto' : 'Foto'}</span>
                  </button>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{VEHICLE_TYPE_LABELS[v.type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        {v.propulsion === 'electric' && <Zap className="h-3 w-3 text-teal-600 dark:text-teal-400" />}
                        {PROPULSION_LABELS[v.propulsion]}
                      </span>
                      {v.plate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{v.plate}</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {v.name}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {v.brand} {v.model} · {v.year}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Odômetro</span>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatKm(v.currentOdometer)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">
                          {v.propulsion === 'electric' ? 'Bateria' : v.propulsion === 'cng' ? 'Cilindro' : 'Tanque'}
                        </span>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatNumber(v.tankCapacity, v.tankCapacity % 1 === 0 ? 0 : 1)} {capUnit}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      {logsCount} {logsCount === 1 ? 'registro de energia' : 'registros de energia'} · {mntCount} {mntCount === 1 ? 'manutenção' : 'manutenções'}
                    </p>
                    {hasHigherOdo && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateVehicleOdometer(v.id, maxRegisteredOdo);
                          onNotify(`Odômetro de ${v.name} sincronizado para ${formatKm(maxRegisteredOdo)}.`);
                        }}
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/50 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3 shrink-0" />
                        <span>
                          Sincronizar km ({formatKm(maxRegisteredOdo)}
                          {maxOdoInfo.source ? ` · ${maxOdoInfo.source}` : ''})
                        </span>
                      </button>
                    )}
                    {hasLowerMaxOdo && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                        <span>
                          Maior registro: <strong className="font-mono tabular-nums">{formatKm(maxRegisteredOdo)}</strong>
                          {maxOdoInfo.source ? ` (${maxOdoInfo.source})` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await updateVehicleOdometer(v.id, maxRegisteredOdo);
                            onNotify(`Odômetro de ${v.name} ajustado para ${formatKm(maxRegisteredOdo)}.`);
                          }}
                          className="font-semibold text-teal-800 dark:text-teal-300 hover:underline cursor-pointer"
                        >
                          Ajustar
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onSelectVehicle(isSelected ? 'all' : v.id)}
                      className={`flex-1 min-h-[40px] rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isSelected ? 'Filtrando este' : 'Filtrar este'}
                    </button>
                    <button
                      type="button"
                      title="Atualizar odômetro"
                      onClick={() => {
                        setOdoTarget(v);
                        setOdoValue(String(v.currentOdometer));
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Gauge className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Editar veículo"
                      onClick={() => openEdit(v)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Excluir veículo"
                      onClick={() => setDeleteTarget(v)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Vehicle Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar veículo' : 'Cadastrar veículo'}
        subtitle="Suporta carro (Elétrico, GNV, Líquido) e moto (Elétrica, Líquido)"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Type segmented */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Tipo de veículo
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {(['car', 'motorcycle'] as VehicleType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className={`min-h-[42px] flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    form.type === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t === 'car' ? <Car className="h-4 w-4" /> : <Bike className="h-4 w-4" />}
                  {VEHICLE_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          {/* Propulsion segmented */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Propulsão
            </label>
            <div className={`grid gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 ${form.type === 'car' ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {(form.type === 'car'
                ? (['liquid', 'cng', 'electric'] as PropulsionType[])
                : (['liquid', 'electric'] as PropulsionType[])
              ).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePropulsionChange(p)}
                  className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer px-2 ${
                    form.propulsion === p
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {p === 'liquid' ? 'Comb. Líquido' : PROPULSION_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          {form.propulsion === 'liquid' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Combustível principal
              </label>
              <select
                value={form.defaultFuel}
                onChange={(e) => setForm({ ...form, defaultFuel: e.target.value as DefaultFuelType })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="flex">{FUEL_LABELS.flex}</option>
                <option value="gasoline">{FUEL_LABELS.gasoline}</option>
                <option value="ethanol">{FUEL_LABELS.ethanol}</option>
                {form.type === 'car' && <option value="diesel">{FUEL_LABELS.diesel}</option>}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nome / Apelido *
              </label>
              <input
                required
                maxLength={FIELD_LIMITS.vehicleName}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex.: Carro da Família, Moto Diária"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Marca *
              </label>
              <input
                required
                maxLength={FIELD_LIMITS.brand}
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="Ex.: BYD, Toyota, Honda"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Modelo *
              </label>
              <input
                required
                maxLength={FIELD_LIMITS.model}
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Ex.: Dolphin, Corolla, CB 300F"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Ano
              </label>
              <input
                type="number"
                min={1950}
                max={2035}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Placa
              </label>
              <input
                maxLength={FIELD_LIMITS.plate}
                value={form.plate}
                onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })}
                placeholder="ABC1D23"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Odômetro atual (km)
              </label>
              <input
                type="number"
                step={1}
                min={0}
                max={9999999}
                value={form.currentOdometer}
                onChange={(e) => setForm({ ...form, currentOdometer: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {capacityLabel}
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={500}
                  value={form.tankCapacity}
                  onChange={(e) => setForm({ ...form, tankCapacity: Number(e.target.value) })}
                  className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 pr-12 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  {capacityUnit}
                </span>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Cor
              </label>
              <input
                maxLength={FIELD_LIMITS.color}
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                placeholder="Ex.: Prata, Branco Pérola, Grafite"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Observações
              </label>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.vehicleNotes}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Informações úteis, apólice, kit GNV, carregador..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar veículo'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Odometer Modal */}
      <Modal
        open={!!odoTarget}
        onClose={() => setOdoTarget(null)}
        title="Atualizar odômetro"
        subtitle={odoTarget?.name}
        maxWidth="max-w-sm"
      >
        <form onSubmit={(e) => void handleOdoSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Quilometragem atual (km)
            </label>
            <input
              type="number"
              required
              step={1}
              min={0}
              max={9999999}
              value={odoValue}
              onChange={(e) => setOdoValue(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-base font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            {odoTarget && (() => {
              const maxInfo = getMaxOdometerRecord(odoTarget.id, fuelLogs, expenses, maintenances);
              if (maxInfo.odometer <= 0) return null;
              return (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Maior registro: <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{formatKm(maxInfo.odometer)}</strong>
                    {maxInfo.source ? ` (${maxInfo.source})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOdoValue(String(maxInfo.odometer))}
                    className="font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Usar este valor
                  </button>
                </div>
              );
            })()}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOdoTarget(null)}
              className="min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
            >
              Salvar km
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Excluir veículo"
        subtitle={deleteTarget?.name}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Tem certeza que deseja excluir <strong>{deleteTarget?.name}</strong>? Todos os
          abastecimentos, gastos, manutenções, impostos e lembretes vinculados serão removidos
          permanentemente.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleConfirmDelete()}
            className="min-h-[42px] rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {deleting ? 'Excluindo...' : 'Excluir veículo'}
          </button>
        </div>
      </Modal>

      {/* Vehicle Photo Modal */}
      <VehiclePhotoModal
        open={!!photoTarget}
        uid={uid}
        vehicle={photoTarget}
        currentPhoto={photoTarget ? photoMap.get(photoTarget.id) : undefined}
        onClose={() => setPhotoTarget(null)}
        onNotify={onNotify}
      />
    </div>
  );
};
