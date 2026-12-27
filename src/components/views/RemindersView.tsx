import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  completeReminder,
  ReminderInput,
  removeReminder,
  saveReminder,
} from '../../data/firestoreService';
import {
  FIELD_LIMITS,
  getReminderPresets,
  MaintenanceCategory,
  MaintenanceOption,
  Reminder,
  REMINDER_TRIGGER_LABELS,
  ReminderTriggerType,
  Vehicle,
} from '../../types';
import { addMonthsISO, evaluateReminder, formatDateBR, formatKm, todayISO } from '../../utils/format';
import { resolveMaintenanceOptions } from '../../utils/maintenanceOptions';
import { Modal } from '../Modal';

interface RemindersViewProps {
  uid: string;
  vehicles: Vehicle[];
  selectedVehicleId: string;
  reminders: Reminder[];
  maintenanceOptions: MaintenanceOption[];
  onNotify: (msg: string) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  uid,
  vehicles,
  selectedVehicleId,
  reminders,
  maintenanceOptions,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'active' | 'completed'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [completeTarget, setCompleteTarget] = useState<Reminder | null>(null);
  const [logMnt, setLogMnt] = useState(true);
  const [createRec, setCreateRec] = useState(true);
  const [mntCost, setMntCost] = useState('');
  const [mntWorkshop, setMntWorkshop] = useState('');

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const categoryOpts = useMemo(
    () => resolveMaintenanceOptions(maintenanceOptions, 'category'),
    [maintenanceOptions]
  );

  const [form, setForm] = useState<ReminderInput>({
    vehicleId: vehicles[0]?.id || '',
    title: '',
    category: 'oil',
    triggerType: 'both',
    targetOdometer: 0,
    dueDate: addMonthsISO(todayISO(), 6),
    intervalKm: 10000,
    intervalMonths: 12,
    notes: '',
  });

  const filtered = useMemo(() => {
    return reminders
      .filter((r) => (selectedVehicleId === 'all' ? true : r.vehicleId === selectedVehicleId))
      .filter((r) => r.status === statusFilter)
      .sort((a, b) => {
        if (statusFilter === 'completed') return (b.completedAt || '').localeCompare(a.completedAt || '');
        const ea = evaluateReminder(a, vehicleMap.get(a.vehicleId));
        const eb = evaluateReminder(b, vehicleMap.get(b.vehicleId));
        const rank = { overdue: 0, soon: 1, ok: 2, completed: 3 };
        return rank[ea.severity] - rank[eb.severity];
      });
  }, [reminders, selectedVehicleId, statusFilter, vehicleMap]);

  const openNew = () => {
    const targetV = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
    if (!targetV) return;
    setEditing(null);
    const defaultIntervalKm = targetV.type === 'motorcycle' ? 3000 : 10000;
    const defaultMonths = targetV.type === 'motorcycle' ? 6 : 12;
    setForm({
      vehicleId: targetV.id,
      title: '',
      category: targetV.propulsion === 'electric' ? 'tires' : 'oil',
      triggerType: 'both',
      targetOdometer: targetV.currentOdometer + defaultIntervalKm,
      dueDate: addMonthsISO(todayISO(), defaultMonths),
      intervalKm: defaultIntervalKm,
      intervalMonths: defaultMonths,
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (r: Reminder) => {
    setEditing(r);
    setForm({
      vehicleId: r.vehicleId,
      title: r.title,
      category: r.category,
      triggerType: r.triggerType,
      targetOdometer: r.targetOdometer,
      dueDate: r.dueDate,
      intervalKm: r.intervalKm,
      intervalMonths: r.intervalMonths,
      notes: r.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const formVehicle = vehicleMap.get(form.vehicleId) || vehicles[0];
  const presets = formVehicle ? getReminderPresets(formVehicle.type, formVehicle.propulsion) : [];

  const handleApplyPreset = (presetTitle: string) => {
    const p = presets.find((i) => i.title === presetTitle);
    if (!p || !formVehicle) return;
    setForm((prev) => ({
      ...prev,
      title: p.title,
      category: p.category,
      triggerType: p.triggerType,
      intervalKm: p.intervalKm,
      intervalMonths: p.intervalMonths,
      targetOdometer: p.intervalKm > 0 ? formVehicle.currentOdometer + p.intervalKm : 0,
      dueDate: p.intervalMonths > 0 ? addMonthsISO(todayISO(), p.intervalMonths) : '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Informe o título do lembrete.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await saveReminder(uid, form, editing?.id);
      onNotify(editing ? 'Lembrete atualizado.' : 'Lembrete criado.');
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    setSaving(true);
    try {
      const v = vehicleMap.get(completeTarget.vehicleId);
      await completeReminder(uid, completeTarget, v, {
        createRecurring: createRec,
        logMaintenance: logMnt,
        maintenanceCost: Number(mntCost) || 0,
        workshop: mntWorkshop,
      });
      onNotify('Lembrete concluído!');
      setCompleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Lembretes de manutenção
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Alertas automáticos por odômetro (km) e/ou data com recorrência
          </p>
        </div>
        <button
          type="button"
          disabled={vehicles.length === 0}
          onClick={openNew}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Novo lembrete
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setStatusFilter('active')}
          className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            statusFilter === 'active'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Ativos
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('completed')}
          className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            statusFilter === 'completed'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Concluídos
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-10 text-center">
          <BellRing className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            {statusFilter === 'active' ? 'Nenhum lembrete ativo' : 'Nenhum lembrete concluído'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Crie alertas para troca de óleo, pneus, inspeção GNV/CSV ou revisões de bateria.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map((r) => {
            const v = vehicleMap.get(r.vehicleId);
            const ev = evaluateReminder(r, v);
            const barColor =
              ev.severity === 'overdue'
                ? 'bg-red-600'
                : ev.severity === 'soon'
                  ? 'bg-amber-500'
                  : ev.severity === 'completed'
                    ? 'bg-emerald-600'
                    : 'bg-teal-600';

            return (
              <div
                key={r.id}
                className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {ev.severity === 'overdue' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                          <AlertCircle className="h-3.5 w-3.5" /> Atrasado
                        </span>
                      ) : ev.severity === 'soon' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                          <Clock className="h-3.5 w-3.5" /> Próximo
                        </span>
                      ) : ev.severity === 'completed' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Concluído
                        </span>
                      ) : (
                        <span className="text-teal-700 dark:text-teal-400 font-medium">Em dia</span>
                      )}
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        {v?.name || 'Veículo'}
                      </span>
                    </div>
                    <span className="text-slate-400 dark:text-slate-500 shrink-0">
                      {categoryOpts.getLabel(r.category)}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {r.title}
                  </h3>

                  {r.status === 'active' && (
                    <>
                      <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.max(4, Math.min(100, ev.progress))}%` }}
                        />
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {ev.kmRemaining !== null && (
                          <span className="font-mono tabular-nums">
                            {ev.kmRemaining <= 0
                              ? `${formatKm(Math.abs(ev.kmRemaining))} além do prazo`
                              : `Faltam ${formatKm(ev.kmRemaining)} (alvo ${formatKm(r.targetOdometer)})`}
                          </span>
                        )}
                        {ev.daysRemaining !== null && (
                          <span className="font-mono tabular-nums">
                            {ev.daysRemaining < 0
                              ? `${Math.abs(ev.daysRemaining)} dias atrasado`
                              : ev.daysRemaining === 0
                                ? 'Vence hoje'
                                : `Faltam ${ev.daysRemaining} dias (${formatDateBR(r.dueDate)})`}
                          </span>
                        )}
                      </div>
                    </>
                  )}

                  {r.status === 'completed' && (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      Concluído em {formatDateBR(r.completedAt)}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {r.status === 'active' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setCompleteTarget(r);
                          setLogMnt(true);
                          setCreateRec(r.intervalKm > 0 || r.intervalMonths > 0);
                          setMntCost('');
                          setMntWorkshop('');
                        }}
                        className="flex-1 min-h-[40px] rounded-lg bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer"
                      >
                        Concluir lembrete
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        aria-label="Editar"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await removeReminder(r.id);
                      onNotify('Lembrete excluído.');
                    }}
                    aria-label="Excluir"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Reminder Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar lembrete' : 'Novo lembrete de manutenção'}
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
                  setForm({
                    ...form,
                    vehicleId: e.target.value,
                    targetOdometer: (v?.currentOdometer || 0) + (form.intervalKm || 10000),
                  });
                }}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>

            {!editing && presets.length > 0 && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Sugestões rápidas para este veículo
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p) => (
                    <button
                      key={p.title}
                      type="button"
                      onClick={() => handleApplyPreset(p.title)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
                    >
                      {p.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Título *
              </label>
              <input
                required
                maxLength={FIELD_LIMITS.reminderTitle}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: Troca de óleo do motor"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Categoria
              </label>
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
                Gatilho do alerta
              </label>
              <select
                value={form.triggerType}
                onChange={(e) => setForm({ ...form, triggerType: e.target.value as ReminderTriggerType })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {(Object.keys(REMINDER_TRIGGER_LABELS) as ReminderTriggerType[]).map((tr) => (
                  <option key={tr} value={tr}>{REMINDER_TRIGGER_LABELS[tr]}</option>
                ))}
              </select>
            </div>

            {(form.triggerType === 'odometer' || form.triggerType === 'both') && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Odômetro alvo (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.targetOdometer}
                    onChange={(e) => setForm({ ...form, targetOdometer: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Repetir a cada (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.intervalKm}
                    onChange={(e) => setForm({ ...form, intervalKm: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </>
            )}

            {(form.triggerType === 'date' || form.triggerType === 'both') && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Data limite
                  </label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Repetir a cada (meses)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.intervalMonths}
                    onChange={(e) => setForm({ ...form, intervalMonths: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Observações
              </label>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.notes}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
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
              {saving ? 'Salvando...' : editing ? 'Atualizar' : 'Criar lembrete'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Reminder Modal */}
      <Modal
        open={!!completeTarget}
        onClose={() => setCompleteTarget(null)}
        title="Concluir lembrete"
        subtitle={completeTarget?.title}
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmComplete(e)} className="space-y-4">
          <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={logMnt}
              onChange={(e) => setLogMnt(e.target.checked)}
              className="h-4 w-4 rounded accent-teal-700"
            />
            <span>Registrar automaticamente no histórico de manutenções</span>
          </label>

          {logMnt && (
            <div className="grid grid-cols-2 gap-3 pl-6">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={mntCost}
                  onChange={(e) => setMntCost(e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Oficina
                </label>
                <input
                  value={mntWorkshop}
                  onChange={(e) => setMntWorkshop(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>
          )}

          {completeTarget && (completeTarget.intervalKm > 0 || completeTarget.intervalMonths > 0) && (
            <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={createRec}
                onChange={(e) => setCreateRec(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              <span>Criar próximo lembrete recorrente automaticamente</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCompleteTarget(null)}
              className="min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Concluindo...' : 'Confirmar conclusão'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
