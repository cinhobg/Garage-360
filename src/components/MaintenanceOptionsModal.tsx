import React, { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  removeMaintenanceOption,
  restoreDefaultMaintenanceOptions,
  saveMaintenanceOption,
} from '../data/firestoreService';
import {
  FIELD_LIMITS,
  MaintenanceOption,
  MaintenanceOptionKind,
} from '../types';
import {
  makeOptionKey,
  resolveMaintenanceOptions,
} from '../utils/maintenanceOptions';
import { Modal } from './Modal';

interface MaintenanceOptionsModalProps {
  open: boolean;
  initialTab?: MaintenanceOptionKind;
  onClose: () => void;
  uid: string;
  options: MaintenanceOption[];
  onNotify: (msg: string) => void;
}

export const MaintenanceOptionsModal: React.FC<MaintenanceOptionsModalProps> = ({
  open,
  initialTab = 'category',
  onClose,
  uid,
  options,
  onNotify,
}) => {
  const [tab, setTab] = useState<MaintenanceOptionKind>(initialTab);
  const [newLabel, setNewLabel] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setNewLabel('');
      setEditingKey(null);
      setEditingLabel('');
      setError('');
    }
  }, [open, initialTab]);

  const resolved = useMemo(
    () => resolveMaintenanceOptions(options, tab),
    [options, tab]
  );

  const visibleCount = resolved.visible.length;
  const kindSingular = tab === 'type' ? 'tipo' : 'categoria';
  const kindPlural = tab === 'type' ? 'tipos' : 'categorias';

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim().slice(0, FIELD_LIMITS.maintenanceOptionLabel);
    if (!trimmed) {
      setError(`Digite o nome do(a) ${kindSingular}.`);
      return;
    }

    const dup = resolved.all.find(
      (i) => i.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (dup && !dup.hidden) {
      setError(`Já existe ${tab === 'type' ? 'um tipo' : 'uma categoria'} com esse nome.`);
      return;
    }

    setBusyKey('__add__');
    setError('');
    try {
      if (dup && dup.hidden) {
        await saveMaintenanceOption(uid, tab, dup.key, trimmed, false, Boolean(dup.overrideId));
        onNotify(`${tab === 'type' ? 'Tipo reativado' : 'Categoria reativada'}: ${trimmed}.`);
      } else {
        let key = makeOptionKey(trimmed);
        const existingKeys = new Set(resolved.all.map((i) => i.key));
        if (existingKeys.has(key)) {
          key = `${key.slice(0, 35)}_${Math.random().toString(36).slice(2, 6)}`;
        }
        await saveMaintenanceOption(uid, tab, key, trimmed, false, false);
        onNotify(`${tab === 'type' ? 'Tipo criado' : 'Categoria criada'}: ${trimmed}.`);
      }
      setNewLabel('');
    } catch {
      setError('Não foi possível salvar agora. Tente novamente.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRename = async (key: string, hidden: boolean, hasExisting: boolean) => {
    const trimmed = editingLabel.trim().slice(0, FIELD_LIMITS.maintenanceOptionLabel);
    if (!trimmed) {
      setError('O nome não pode ficar vazio.');
      return;
    }
    setBusyKey(key);
    setError('');
    try {
      await saveMaintenanceOption(uid, tab, key, trimmed, hidden, hasExisting);
      setEditingKey(null);
      setEditingLabel('');
      onNotify(`${tab === 'type' ? 'Tipo atualizado.' : 'Categoria atualizada.'}`);
    } catch {
      setError('Não foi possível atualizar agora.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveOrHide = async (item: {
    key: string;
    label: string;
    isDefault: boolean;
    hidden: boolean;
    overrideId?: string;
  }) => {
    if (!item.hidden && visibleCount <= 1) {
      setError(`Mantenha pelo menos 1 ${kindSingular} visível.`);
      return;
    }
    setBusyKey(item.key);
    setError('');
    try {
      if (item.isDefault) {
        await saveMaintenanceOption(
          uid,
          tab,
          item.key,
          item.label,
          !item.hidden,
          Boolean(item.overrideId)
        );
        onNotify(
          item.hidden
            ? `${tab === 'type' ? 'Tipo exibido' : 'Categoria exibida'} novamente.`
            : `${tab === 'type' ? 'Tipo ocultado.' : 'Categoria ocultada.'}`
        );
      } else if (item.overrideId) {
        await removeMaintenanceOption(item.overrideId);
        onNotify(`${tab === 'type' ? 'Tipo removido.' : 'Categoria removida.'}`);
      }
    } catch {
      setError('Não foi possível atualizar agora.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRestoreDefaults = async () => {
    const toDelete = options.filter((o) => o.kind === tab).map((o) => o.id);
    if (toDelete.length === 0) return;
    setBusyKey('__reset__');
    setError('');
    try {
      await restoreDefaultMaintenanceOptions(toDelete);
      onNotify(`Padrão de ${kindPlural} restaurado.`);
    } catch {
      setError('Não foi possível restaurar agora.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editar tipos e categorias"
      subtitle="Personalize as opções exibidas em manutenções, relatórios e lembretes"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Tab switcher */}
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 flex-1">
            {(
              [
                { id: 'category', label: 'Categorias' },
                { id: 'type', label: 'Tipos' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setEditingKey(null);
                  setError('');
                }}
                className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {resolved.hasOverrides && (
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleRestoreDefaults()}
              title={`Restaurar ${kindPlural} padrão`}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar
            </button>
          )}
        </div>

        {/* Add new item form */}
        <form onSubmit={(e) => void handleAdd(e)} className="flex gap-2">
          <input
            value={newLabel}
            maxLength={FIELD_LIMITS.maintenanceOptionLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={
              tab === 'type'
                ? 'Ex.: Garantia, Recall, Melhoria...'
                : 'Ex.: Funilaria, Estética, Ar-condicionado...'
            }
            className="flex-1 min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="submit"
            disabled={busyKey !== null}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 text-xs sm:text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Adicionar
          </button>
        </form>

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        {/* Options list */}
        <div className="max-h-[340px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {resolved.all.map((item) => {
            const isEditing = editingKey === item.key;
            const isBusy = busyKey === item.key;
            return (
              <div
                key={item.key}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                  item.hidden ? 'bg-slate-50/70 dark:bg-slate-900/40 opacity-65' : ''
                }`}
              >
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      autoFocus
                      value={editingLabel}
                      maxLength={FIELD_LIMITS.maintenanceOptionLabel}
                      onChange={(e) => setEditingLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveRename(
                            item.key,
                            item.hidden,
                            Boolean(item.overrideId)
                          );
                        } else if (e.key === 'Escape') {
                          setEditingKey(null);
                        }
                      }}
                      className="flex-1 min-h-[36px] rounded-lg border border-teal-500 bg-white dark:bg-slate-900 px-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label="Salvar nome"
                      onClick={() =>
                        void handleSaveRename(
                          item.key,
                          item.hidden,
                          Boolean(item.overrideId)
                        )
                      }
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancelar edição"
                      onClick={() => setEditingKey(null)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          item.hidden
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        {item.isDefault
                          ? item.hidden
                            ? 'Padrão · oculta'
                            : 'Padrão'
                          : 'Personalizada'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Renomear ${item.label}`}
                        title="Renomear"
                        onClick={() => {
                          setEditingKey(item.key);
                          setEditingLabel(item.label);
                          setError('');
                        }}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={
                          item.isDefault
                            ? item.hidden
                              ? `Exibir ${item.label}`
                              : `Ocultar ${item.label}`
                            : `Excluir ${item.label}`
                        }
                        title={
                          item.isDefault
                            ? item.hidden
                              ? 'Exibir novamente'
                              : 'Ocultar opção'
                            : 'Excluir opção personalizada'
                        }
                        onClick={() => void handleRemoveOrHide(item)}
                        className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg cursor-pointer ${
                          item.isDefault && item.hidden
                            ? 'text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40'
                            : 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                        }`}
                      >
                        {item.isDefault ? (
                          item.hidden ? (
                            <Eye className="h-4 w-4" />
                          ) : (
                            <EyeOff className="h-4 w-4" />
                          )
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Registros antigos preservam seu histórico mesmo se um tipo ou categoria for renomeado ou ocultado.
        </p>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-lg bg-slate-900 dark:bg-teal-700 px-5 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-teal-800 cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>
    </Modal>
  );
};
