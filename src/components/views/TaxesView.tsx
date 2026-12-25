import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { removeTax, saveTax, TaxInput, toggleTaxStatus } from '../../data/firestoreService';
import {
  FIELD_LIMITS,
  TAX_CATEGORY_LABELS,
  TaxCategory,
  TaxRecord,
  TaxStatus,
  Vehicle,
} from '../../types';
import { evaluateTax, formatCurrency, formatDateBR, todayISO } from '../../utils/format';
import { Modal } from '../Modal';

interface TaxesViewProps {
  uid: string;
  vehicles: Vehicle[];
  selectedVehicleId: string;
  taxes: TaxRecord[];
  onNotify: (msg: string) => void;
}

export const TaxesView: React.FC<TaxesViewProps> = ({
  uid,
  vehicles,
  selectedVehicleId,
  taxes,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaxRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const [form, setForm] = useState<TaxInput>({
    vehicleId: vehicles[0]?.id || '',
    title: '',
    category: 'ipva',
    referenceYear: new Date().getFullYear(),
    amount: 0,
    dueDate: todayISO(),
    status: 'pending',
    paidDate: '',
    installment: '',
    notes: '',
  });

  const filtered = useMemo(() => {
    return taxes
      .filter((i) => (selectedVehicleId === 'all' ? true : i.vehicleId === selectedVehicleId))
      .filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter))
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [taxes, selectedVehicleId, statusFilter]);

  const summary = useMemo(() => {
    const scope = selectedVehicleId === 'all' ? taxes : taxes.filter((i) => i.vehicleId === selectedVehicleId);
    const pending = scope.filter((i) => i.status === 'pending').reduce((s, i) => s + i.amount, 0);
    const paid = scope.filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount, 0);
    const overdueCount = scope.filter((i) => evaluateTax(i).severity === 'overdue').length;
    return { pending, paid, overdueCount };
  }, [taxes, selectedVehicleId]);

  const openNew = () => {
    const targetV = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
    if (!targetV) return;
    setEditing(null);
    setForm({
      vehicleId: targetV.id,
      title: `IPVA ${new Date().getFullYear()}`,
      category: 'ipva',
      referenceYear: new Date().getFullYear(),
      amount: 0,
      dueDate: todayISO(),
      status: 'pending',
      paidDate: '',
      installment: 'Cota única',
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: TaxRecord) => {
    setEditing(item);
    setForm({
      vehicleId: item.vehicleId,
      title: item.title,
      category: item.category,
      referenceYear: item.referenceYear,
      amount: item.amount,
      dueDate: item.dueDate,
      status: item.status,
      paidDate: item.paidDate,
      installment: item.installment,
      notes: item.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Informe o título do imposto ou documento.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await saveTax(uid, form, editing?.id);
      onNotify(editing ? 'Imposto atualizado.' : 'Imposto cadastrado.');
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
            Impostos e documentação
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            IPVA, licenciamento, inspeção anual GNV (CSV/Inmetro) e multas
          </p>
        </div>
        <button
          type="button"
          disabled={vehicles.length === 0}
          onClick={openNew}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Novo imposto
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Em aberto</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(summary.pending)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total pago</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatCurrency(summary.paid)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Vencidos</p>
          <p className={`mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums ${summary.overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>
            {summary.overdueCount}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit">
        {(['all', 'pending', 'paid'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === st
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {st === 'all' ? 'Todos' : st === 'pending' ? 'Pendentes' : 'Pagos'}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhum imposto cadastrado
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Controle datas de vencimento de IPVA, licenciamento, CSV/GNV e multas.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => {
              const ev = evaluateTax(item);
              const v = vehicleMap.get(item.vehicleId);
              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {ev.severity === 'completed' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Pago
                        </span>
                      ) : ev.severity === 'overdue' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                          <AlertCircle className="h-3.5 w-3.5" /> Vencido
                        </span>
                      ) : ev.severity === 'soon' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                          <Clock className="h-3.5 w-3.5" /> Vence em breve
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Pendente</span>
                      )}
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {TAX_CATEGORY_LABELS[item.category]}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-500 dark:text-slate-400">{v?.name || 'Veículo'}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Vencimento {formatDateBR(item.dueDate)}
                      {item.installment ? ` · ${item.installment}` : ''}
                      {item.status === 'paid' && item.paidDate ? ` · Pago em ${formatDateBR(item.paidDate)}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 mr-1">
                      {formatCurrency(item.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleTaxStatus(item);
                        onNotify(item.status === 'paid' ? 'Marcado como pendente.' : 'Marcado como pago.');
                      }}
                      className={`min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        item.status === 'paid'
                          ? 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          : 'bg-teal-700 text-white hover:bg-teal-800'
                      }`}
                    >
                      {item.status === 'paid' ? 'Reabrir' : 'Marcar pago'}
                    </button>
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
                        await removeTax(item.id);
                        onNotify('Imposto removido.');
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
        title={editing ? 'Editar imposto' : 'Cadastrar imposto / documento'}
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
                onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Título *
              </label>
              <input
                required
                maxLength={FIELD_LIMITS.taxTitle}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: IPVA 2026 - Cota única"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Categoria
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as TaxCategory })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {(Object.keys(TAX_CATEGORY_LABELS) as TaxCategory[]).map((cat) => (
                  <option key={cat} value={cat}>{TAX_CATEGORY_LABELS[cat]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Ano de referência
              </label>
              <input
                type="number"
                min={2000}
                max={2100}
                value={form.referenceYear}
                onChange={(e) => setForm({ ...form, referenceYear: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Valor (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={form.amount || ''}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Vencimento
              </label>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Parcela
              </label>
              <input
                maxLength={FIELD_LIMITS.installment}
                value={form.installment}
                onChange={(e) => setForm({ ...form, installment: e.target.value })}
                placeholder="Ex.: 1/5 ou Cota única"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as TaxStatus })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="pending">Pendente</option>
                <option value="paid">Pago</option>
              </select>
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
              {saving ? 'Salvando...' : editing ? 'Atualizar' : 'Salvar imposto'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
