import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { ExpenseInput, removeExpense, saveExpense } from '../../data/firestoreService';
import {
  Expense,
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  FIELD_LIMITS,
  Vehicle,
} from '../../types';
import { formatCurrency, formatDateBR, formatKm, todayISO } from '../../utils/format';
import { Modal } from '../Modal';

interface ExpensesViewProps {
  uid: string;
  vehicles: Vehicle[];
  selectedVehicleId: string;
  expenses: Expense[];
  onRecordOdometerChange: (vehicleId: string, id: string, prevOdo: number, nextOdo: number | null) => void;
  onNotify: (msg: string) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  uid,
  vehicles,
  selectedVehicleId,
  expenses,
  onRecordOdometerChange,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ExpenseCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const [form, setForm] = useState<ExpenseInput>({
    vehicleId: vehicles[0]?.id || '',
    date: todayISO(),
    category: 'parking',
    title: '',
    amount: 0,
    odometer: vehicles[0]?.currentOdometer || 0,
    notes: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((i) => (selectedVehicleId === 'all' ? true : i.vehicleId === selectedVehicleId))
      .filter((i) => (catFilter === 'all' ? true : i.category === catFilter))
      .filter((i) => {
        if (!q) return true;
        const vName = vehicleMap.get(i.vehicleId)?.name.toLowerCase() || '';
        return (
          i.title.toLowerCase().includes(q) ||
          vName.includes(q) ||
          EXPENSE_CATEGORY_LABELS[i.category].toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, selectedVehicleId, catFilter, search, vehicleMap]);

  const totalAmount = useMemo(() => filtered.reduce((s, i) => s + i.amount, 0), [filtered]);

  const byCategory = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    filtered.forEach((i) => map.set(i.category, (map.get(i.category) || 0) + i.amount));
    return Array.from(map.entries())
      .map(([cat, total]) => ({ name: EXPENSE_CATEGORY_LABELS[cat], total: Number(total.toFixed(2)) }))
      .sort((a, b) => b.total - a.total);
  }, [filtered]);

  const openNew = () => {
    const targetV = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
    if (!targetV) return;
    setEditing(null);
    setForm({
      vehicleId: targetV.id,
      date: todayISO(),
      category: 'parking',
      title: '',
      amount: 0,
      odometer: targetV.currentOdometer,
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: Expense) => {
    setEditing(item);
    setForm({
      vehicleId: item.vehicleId,
      date: item.date,
      category: item.category,
      title: item.title,
      amount: item.amount,
      odometer: item.odometer,
      notes: item.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || form.amount <= 0) {
      setFormError('Informe descrição e valor maior que zero.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const currentOdo = vehicleMap.get(form.vehicleId)?.currentOdometer || 0;
      await saveExpense(uid, form, currentOdo, editing?.id);
      if (editing) {
        onRecordOdometerChange(editing.vehicleId, editing.id, editing.odometer, Math.round(form.odometer));
      }
      onNotify(editing ? 'Gasto atualizado.' : 'Gasto registrado.');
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
            Gastos diversos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Estacionamento, pedágio, lavagem, seguro, acessórios e financiamento
          </p>
        </div>
        <button
          type="button"
          disabled={vehicles.length === 0}
          onClick={openNew}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Novo gasto
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total filtrado</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totalAmount)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lançamentos</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {filtered.length}
          </p>
        </div>
      </div>

      {byCategory.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Distribuição por categoria
          </h3>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => formatCurrency(Number(v))}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="total" fill="#0F766E" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar gastos..."
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'all' | ExpenseCategory)}
          className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
        >
          <option value="all">Todas as categorias</option>
          {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {EXPENSE_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Receipt className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhum gasto registrado
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Acompanhe seguro, pedágios, estacionamentos, lavagens e acessórios.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => {
              const v = vehicleMap.get(item.vehicleId);
              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {formatDateBR(item.date)} · {EXPENSE_CATEGORY_LABELS[item.category]} · {v?.name || 'Veículo'}
                      {item.odometer > 0 ? ` · ${formatKm(item.odometer)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(item.amount)}
                    </span>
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
                        await removeExpense(item.id);
                        onRecordOdometerChange(item.vehicleId, item.id, item.odometer, null);
                        onNotify('Gasto removido.');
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
        title={editing ? 'Editar gasto' : 'Novo gasto'}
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
                Descrição *
              </label>
              <input
                required
                maxLength={FIELD_LIMITS.expenseTitle}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: Lavagem completa, Pedágio Imigrantes"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Categoria
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>{EXPENSE_CATEGORY_LABELS[cat]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Valor (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                required
                value={form.amount || ''}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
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
              {saving ? 'Salvando...' : editing ? 'Atualizar' : 'Salvar gasto'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
