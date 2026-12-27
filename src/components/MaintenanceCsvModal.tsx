import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Download, FileSpreadsheet, Gauge, Upload } from 'lucide-react';
import { importMaintenancesBatch } from '../data/firestoreService';
import {
  MaintenanceOption,
  Vehicle,
} from '../types';
import {
  autoMapColumns,
  buildPreviewRows,
  CsvColumnField,
  CsvColumnMapping,
  MAINTENANCE_CSV_TEMPLATE,
  ParsedMaintenanceRow,
  parseRawCsv,
  RawCsvTable,
  readCsvFileText,
} from '../utils/csvMaintenance';
import { formatCurrency, formatDateBR, formatKm, formatNumber } from '../utils/format';
import { resolveMaintenanceOptions } from '../utils/maintenanceOptions';
import { Modal } from './Modal';

interface MaintenanceCsvModalProps {
  open: boolean;
  onClose: () => void;
  uid: string;
  vehicles: Vehicle[];
  defaultVehicleId: string;
  maintenanceOptions: MaintenanceOption[];
  onImported: (count: number, vehicleName: string, newOdometer?: number) => void;
}

const FIELD_LABELS: { key: CsvColumnField; label: string }[] = [
  { key: 'title', label: 'Serviço / Título' },
  { key: 'date', label: 'Data' },
  { key: 'odometer', label: 'Odômetro (km)' },
  { key: 'quantity', label: 'Quantidade' },
  { key: 'unitPrice', label: 'Valor unitário (R$)' },
  { key: 'cost', label: 'Valor total (R$)' },
  { key: 'type', label: 'Tipo' },
  { key: 'category', label: 'Categoria' },
  { key: 'workshop', label: 'Oficina / Local' },
  { key: 'notes', label: 'Observações' },
];

export const MaintenanceCsvModal: React.FC<MaintenanceCsvModalProps> = ({
  open,
  onClose,
  uid,
  vehicles,
  defaultVehicleId,
  maintenanceOptions,
  onImported,
}) => {
  const typeOpts = useMemo(
    () => resolveMaintenanceOptions(maintenanceOptions, 'type'),
    [maintenanceOptions]
  );
  const categoryOpts = useMemo(
    () => resolveMaintenanceOptions(maintenanceOptions, 'category'),
    [maintenanceOptions]
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetVehicleId, setTargetVehicleId] = useState(defaultVehicleId);
  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [pastedText, setPastedText] = useState('');
  const [fileName, setFileName] = useState('');
  const [rawTable, setRawTable] = useState<RawCsvTable | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [rows, setRows] = useState<ParsedMaintenanceRow[]>([]);
  const [showMapping, setShowMapping] = useState(false);
  const [updateOdo, setUpdateOdo] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (open) {
      const validDefault = vehicles.some((v) => v.id === defaultVehicleId)
        ? defaultVehicleId
        : vehicles[0]?.id || '';
      setTargetVehicleId(validDefault);
      setRawTable(null);
      setMapping(null);
      setRows([]);
      setFileName('');
      setPastedText('');
      setError('');
      setShowMapping(false);
      setUpdateOdo(true);
    }
  }, [open, defaultVehicleId, vehicles]);

  const targetVehicle = useMemo(
    () => vehicles.find((v) => v.id === targetVehicleId) || vehicles[0],
    [vehicles, targetVehicleId]
  );

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const maxImportedOdometer = useMemo(
    () => selectedRows.reduce((max, r) => Math.max(max, r.odometer), 0),
    [selectedRows]
  );
  const willAdvanceOdo =
    updateOdo && targetVehicle && maxImportedOdometer > targetVehicle.currentOdometer;

  const totalCost = useMemo(
    () => selectedRows.reduce((sum, r) => sum + r.cost, 0),
    [selectedRows]
  );

  const applyCsvText = (text: string, label: string) => {
    setError('');
    const parsed = parseRawCsv(text);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setError('Não encontramos linhas de dados nesse CSV. Verifique se há cabeçalho e ao menos uma linha.');
      return;
    }
    const auto = autoMapColumns(parsed.headers);
    const preview = buildPreviewRows(parsed, auto, typeOpts.all, categoryOpts.all);
    if (preview.length === 0) {
      setError('Nenhuma linha válida foi encontrada no arquivo.');
      return;
    }
    setFileName(label);
    setRawTable(parsed);
    setMapping(auto);
    setRows(preview);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await readCsvFileText(file);
      applyCsvText(text, file.name);
    } catch {
      setError('Não foi possível ler o arquivo selecionado.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleMappingChange = (field: CsvColumnField, colIdx: number) => {
    if (!rawTable || !mapping) return;
    const next = { ...mapping, [field]: colIdx };
    setMapping(next);
    setRows(buildPreviewRows(rawTable, next, typeOpts.all, categoryOpts.all));
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([`\uFEFF${MAINTENANCE_CSV_TEMPLATE}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'modelo-manutencoes-garagem360.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (!targetVehicle || selectedRows.length === 0) return;
    setImporting(true);
    setError('');
    try {
      const result = await importMaintenancesBatch(
        uid,
        targetVehicle.id,
        selectedRows.map((r) => ({
          date: r.date,
          odometer: r.odometer,
          type: r.type,
          category: r.category,
          title: r.title,
          quantity: r.quantity,
          unitPrice: r.unitPrice,
          cost: r.cost,
          workshop: r.workshop,
          notes: r.notes,
        })),
        updateOdo,
        targetVehicle.currentOdometer
      );
      onImported(result.count, targetVehicle.name, result.updatedOdometer);
      onClose();
    } catch {
      setError('Falha ao salvar os registros na nuvem. Verifique o formato dos dados e tente novamente.');
    } finally {
      setImporting(false);
    }
  };

  const toggleAllRows = (checked: boolean) => {
    setRows((prev) => prev.map((r) => ({ ...r, selected: checked })));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importar manutenções via CSV"
      subtitle="Escolha o veículo de destino e revise as linhas antes de salvar"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Step 1: Target vehicle + template */}
        <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Veículo de destino *
            </label>
            <select
              value={targetVehicleId}
              onChange={(e) => setTargetVehicleId(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.brand} {v.model} ({formatKm(v.currentOdometer)})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Baixar modelo CSV
          </button>
        </div>

        {/* Step 2: Upload or paste */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setInputMode('file')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              inputMode === 'file'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Enviar arquivo .csv
          </button>
          <button
            type="button"
            onClick={() => setInputMode('paste')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              inputMode === 'paste'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Colar texto CSV
          </button>
        </div>

        {inputMode === 'file' ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-5 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <FileSpreadsheet className="mx-auto h-8 w-8 text-teal-700 dark:text-teal-400" />
            <p className="mt-2 text-sm font-medium text-slate-900 dark:text-slate-100">
              {fileName ? `Arquivo carregado: ${fileName}` : 'Selecione seu arquivo CSV de manutenções'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Aceita separador por vírgula (,) ou ponto e vírgula (;), datas BR ou ISO e valores em R$.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-teal-700 px-4 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-teal-800 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              {fileName ? 'Trocar arquivo' : 'Escolher arquivo CSV'}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={'Data;Odometro;Tipo;Categoria;Titulo;Quantidade;Valor Unitario;Valor Total;Oficina;Observacoes\n15/01/2026;42000;Preventiva;Oleo;Óleo 0W20;4;85,00;340,00;Oficina Central;'}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="button"
              onClick={() => applyCsvText(pastedText, 'Texto colado')}
              className="min-h-[38px] inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-teal-700 px-4 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-teal-800 cursor-pointer"
            >
              Ler dados colados
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 3: Mapping & Preview */}
        {rawTable && mapping && rows.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Pré-visualização ({selectedRows.length} de {rows.length} selecionadas ·{' '}
                <span className="font-mono tabular-nums">{formatCurrency(totalCost)}</span>)
              </p>
              <button
                type="button"
                onClick={() => setShowMapping((s) => !s)}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                {showMapping ? 'Ocultar mapeamento de colunas' : 'Ajustar colunas do CSV'}
              </button>
            </div>

            {showMapping && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                {FIELD_LABELS.map(({ key, label }) => (
                  <div key={key}>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {label}
                    </label>
                    <select
                      value={mapping[key]}
                      onChange={(e) => handleMappingChange(key, Number(e.target.value))}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value={-1}>— Ignorar —</option>
                      {rawTable.headers.map((h, i) => (
                        <option key={`${h}_${i}`} value={i}>
                          {h || `Coluna ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}

            <div className="max-h-[240px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-2.5 w-8">
                      <input
                        type="checkbox"
                        checked={selectedRows.length === rows.length && rows.length > 0}
                        onChange={(e) => toggleAllRows(e.target.checked)}
                        className="h-3.5 w-3.5 accent-teal-700"
                      />
                    </th>
                    <th className="p-2.5">Data</th>
                    <th className="p-2.5">Serviço</th>
                    <th className="p-2.5 hidden sm:table-cell">Tipo · Categoria</th>
                    <th className="p-2.5 text-right">Odômetro</th>
                    <th className="p-2.5 text-right hidden md:table-cell">Qtd</th>
                    <th className="p-2.5 text-right hidden md:table-cell">Unitário</th>
                    <th className="p-2.5 text-right">Valor total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((r) => (
                    <tr
                      key={r.rowIndex}
                      className={r.selected ? 'bg-white dark:bg-[#111827]' : 'bg-slate-50/70 dark:bg-slate-900/40 opacity-55'}
                    >
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item) =>
                                item.rowIndex === r.rowIndex
                                  ? { ...item, selected: e.target.checked }
                                  : item
                              )
                            )
                          }
                          className="h-3.5 w-3.5 accent-teal-700"
                        />
                      </td>
                      <td className="p-2.5 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatDateBR(r.date)}
                      </td>
                      <td className="p-2.5 text-slate-900 dark:text-slate-100 font-medium max-w-[200px] truncate">
                        {r.title}
                        {r.warning && (
                          <span className="block text-[10px] font-normal text-amber-600 dark:text-amber-400">
                            {r.warning}
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 hidden sm:table-cell text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {typeOpts.getLabel(r.type)} · {categoryOpts.getLabel(r.category)}
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {formatKm(r.odometer)}
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums whitespace-nowrap hidden md:table-cell text-slate-600 dark:text-slate-300">
                        {formatNumber(r.quantity, r.quantity % 1 === 0 ? 0 : 2)}
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums whitespace-nowrap hidden md:table-cell text-slate-600 dark:text-slate-300">
                        {formatCurrency(r.unitPrice)}
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums whitespace-nowrap font-medium text-slate-900 dark:text-slate-100">
                        {formatCurrency(r.cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Odometer sync checkbox */}
            {targetVehicle && maxImportedOdometer > 0 && (
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateOdo}
                  onChange={(e) => setUpdateOdo(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-teal-700 shrink-0"
                />
                <span className="leading-relaxed">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-slate-100">
                    <Gauge className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                    Atualizar odômetro de {targetVehicle.name}
                  </span>
                  <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                    {willAdvanceOdo
                      ? `Odômetro atual: ${formatKm(targetVehicle.currentOdometer)} → será atualizado para ${formatKm(maxImportedOdometer)}.`
                      : `Maior km encontrado no CSV (${formatKm(maxImportedOdometer)}) não ultrapassa o odômetro atual (${formatKm(targetVehicle.currentOdometer)}).`}
                  </span>
                </span>
              </label>
            )}
          </div>
        )}

        {/* Footer actions */}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 px-4 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={importing || !targetVehicle || selectedRows.length === 0}
            onClick={() => void handleImport()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            <Check className="h-4 w-4" />
            {importing
              ? 'Importando...'
              : selectedRows.length > 0
                ? `Importar ${selectedRows.length} ${selectedRows.length === 1 ? 'registro' : 'registros'}`
                : 'Importar registros'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
