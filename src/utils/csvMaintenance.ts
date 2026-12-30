import {
  FIELD_LIMITS,
  MaintenanceCategory,
  MaintenanceType,
} from '../types';
import { todayISO } from './format';

export type CsvColumnField =
  | 'date'
  | 'odometer'
  | 'type'
  | 'category'
  | 'title'
  | 'quantity'
  | 'unitPrice'
  | 'cost'
  | 'workshop'
  | 'notes';

export interface CsvColumnMapping {
  date: number;
  odometer: number;
  type: number;
  category: number;
  title: number;
  quantity: number;
  unitPrice: number;
  cost: number;
  workshop: number;
  notes: number;
}

export interface ParsedMaintenanceRow {
  rowIndex: number;
  selected: boolean;
  date: string;
  odometer: number;
  type: MaintenanceType;
  category: MaintenanceCategory;
  title: string;
  quantity: number;
  unitPrice: number;
  cost: number;
  workshop: string;
  notes: string;
  warning?: string;
}

export interface RawCsvTable {
  delimiter: string;
  headers: string[];
  rows: string[][];
}

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function detectDelimiter(text: string): string {
  const firstLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);
  if (firstLines.length === 0) return ';';

  const candidates = [';', ',', '\t'];
  let best = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = firstLines.map((line) => splitCsvLine(line, delim).length);
    const maxCols = Math.max(...counts);
    const consistent = counts.every((c) => c === counts[0]);
    const score = (maxCols > 1 ? maxCols * 10 : 0) + (consistent && maxCols > 1 ? 20 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return best;
}

export function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseRawCsv(rawText: string): RawCsvTable {
  const cleanText = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) return { delimiter: ';', headers: [], rows: [] };

  const delimiter = detectDelimiter(cleanText);
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return { delimiter, headers: [], rows: [] };

  const headers = splitCsvLine(lines[0], delimiter);
  const rows = lines.slice(1).map((line) => splitCsvLine(line, delimiter));
  return { delimiter, headers, rows };
}

export function autoMapColumns(headers: string[]): CsvColumnMapping {
  const mapping: CsvColumnMapping = {
    date: -1,
    odometer: -1,
    type: -1,
    category: -1,
    title: -1,
    quantity: -1,
    unitPrice: -1,
    cost: -1,
    workshop: -1,
    notes: -1,
  };

  headers.forEach((h, idx) => {
    const n = stripAccents(h);
    if (mapping.date === -1 && (n.includes('data') || n.includes('date') || n === 'dt' || n.includes('dia'))) {
      mapping.date = idx;
    } else if (
      mapping.odometer === -1 &&
      (n.includes('odometro') ||
        n.includes('hodometro') ||
        n.includes('quilometr') ||
        n === 'km' ||
        n.includes('km ') ||
        n.includes(' km') ||
        n.includes('km_') ||
        n.includes('odometer') ||
        n.includes('mileage'))
    ) {
      mapping.odometer = idx;
    } else if (
      mapping.type === -1 &&
      (n === 'tipo' || n.includes('tipo ') || n.includes('type') || n.includes('natureza'))
    ) {
      mapping.type = idx;
    } else if (
      mapping.category === -1 &&
      (n.includes('categ') || n.includes('grupo') || n.includes('sistema'))
    ) {
      mapping.category = idx;
    } else if (
      mapping.title === -1 &&
      (n.includes('titulo') ||
        n.includes('servic') ||
        n.includes('descri') ||
        n.includes('item') ||
        n.includes('manut') ||
        n.includes('title') ||
        n.includes('nome'))
    ) {
      mapping.title = idx;
    } else if (
      mapping.quantity === -1 &&
      (n === 'qtd' ||
        n === 'qtde' ||
        n.includes('quant') ||
        n === 'qty' ||
        n.includes('unid'))
    ) {
      mapping.quantity = idx;
    } else if (
      mapping.unitPrice === -1 &&
      (n.includes('unit') ||
        n.includes('valor_unit') ||
        n.includes('vlr_unit') ||
        n.includes('preco_unit'))
    ) {
      mapping.unitPrice = idx;
    } else if (
      mapping.cost === -1 &&
      (n.includes('valor') ||
        n.includes('custo') ||
        n.includes('preco') ||
        n.includes('total') ||
        n.includes('cost') ||
        n.includes('amount') ||
        n === 'r$')
    ) {
      mapping.cost = idx;
    } else if (
      mapping.workshop === -1 &&
      (n.includes('oficina') ||
        n.includes('local') ||
        n.includes('fornec') ||
        n.includes('concession') ||
        n.includes('workshop') ||
        n.includes('prestador'))
    ) {
      mapping.workshop = idx;
    } else if (
      mapping.notes === -1 &&
      (n.includes('obs') ||
        n.includes('nota') ||
        n.includes('peca') ||
        n.includes('detalh') ||
        n.includes('coment') ||
        n.includes('note'))
    ) {
      mapping.notes = idx;
    }
  });

  // Fallback: if no title column found, try first unmapped text column
  if (mapping.title === -1 && headers.length > 0) {
    const used = new Set(Object.values(mapping));
    const fallbackIdx = headers.findIndex((_, i) => !used.has(i));
    if (fallbackIdx !== -1) mapping.title = fallbackIdx;
  }

  return mapping;
}

export function parseFlexibleDate(value: string): { date: string; valid: boolean } {
  const s = (value || '').trim();
  if (!s) return { date: todayISO(), valid: false };

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return { date: `${y}-${m}-${d}`, valid: Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 };
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const brMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (brMatch) {
    const d = brMatch[1].padStart(2, '0');
    const m = brMatch[2].padStart(2, '0');
    let y = brMatch[3];
    if (y.length === 2) {
      y = Number(y) >= 50 ? `19${y}` : `20${y}`;
    }
    return { date: `${y}-${m}-${d}`, valid: Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 };
  }

  return { date: todayISO(), valid: false };
}

export function parseFlexibleNumber(value: string, isOdometer = false): number {
  let s = (value || '').trim();
  if (!s) return 0;

  // Remove currency, units, and whitespace
  s = s.replace(/R\$|BRL|km|KM|\s/g, '');
  s = s.replace(/[^\d.,-]/g, '');
  if (!s) return 0;

  if (isOdometer) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot && lastDot !== -1) {
      // Brazilian format with decimals: "12.345,0" or "1.234.567,8"
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (lastDot > lastComma && lastComma !== -1) {
      // US format with decimals: "12,345.0" or "1,234,567.8"
      s = s.replace(/,/g, '');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      return Math.max(0, Math.round(Number(s.replace(/\./g, ''))));
    } else if (/^\d{1,3}(,\d{3})+$/.test(s)) {
      return Math.max(0, Math.round(Number(s.replace(/,/g, ''))));
    } else {
      s = s.replace(',', '.');
    }
    const n = Number(s);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  }

  // Monetary / decimal number
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    // Brazilian format: 1.234,56
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma && lastComma !== -1) {
    // US format: 1,234.56
    s = s.replace(/,/g, '');
  } else if (lastComma !== -1 && lastDot === -1) {
    s = s.replace(',', '.');
  }

  const n = Number(s);
  return Number.isFinite(n) ? Math.max(0, Number(n.toFixed(2))) : 0;
}

export interface MaintenanceOptionLookupItem {
  key: string;
  label: string;
}

export function inferMaintenanceType(
  raw: string,
  customTypes?: MaintenanceOptionLookupItem[]
): MaintenanceType {
  const n = stripAccents(raw);
  if (n && customTypes && customTypes.length > 0) {
    const exact = customTypes.find(
      (opt) => stripAccents(opt.label) === n || stripAccents(opt.key) === n
    );
    if (exact) return exact.key;
  }
  if (n.includes('corret') || n.includes('quebra') || n.includes('reparo') || n.includes('consert') || n.includes('correct')) {
    return 'corrective';
  }
  if (n.includes('inspec') || n.includes('vistori') || n.includes('inmetro') || n.includes('csv') || n.includes('check')) {
    return 'inspection';
  }
  return 'preventive';
}

export function inferMaintenanceCategory(
  rawCategory: string,
  rawTitle: string,
  customCategories?: MaintenanceOptionLookupItem[]
): MaintenanceCategory {
  const catNorm = stripAccents(rawCategory);
  if (catNorm && customCategories && customCategories.length > 0) {
    const exact = customCategories.find(
      (opt) => stripAccents(opt.label) === catNorm || stripAccents(opt.key) === catNorm
    );
    if (exact) return exact.key;
  }
  const n = `${catNorm} ${stripAccents(rawTitle)}`;
  if (customCategories && customCategories.length > 0) {
    const partial = customCategories.find((opt) => {
      const lbl = stripAccents(opt.label);
      return lbl.length >= 4 && catNorm.includes(lbl);
    });
    if (partial) return partial.key;
  }
  if (n.includes('oleo') || n.includes('oil') || n.includes('lubrif')) return 'oil';
  if (n.includes('pneu') || n.includes('alinh') || n.includes('balanc') || n.includes('rodizio') || n.includes('tire')) return 'tires';
  if (n.includes('freio') || n.includes('pastilha') || n.includes('disco') || n.includes('brake')) return 'brakes';
  if (n.includes('gnv') || n.includes('inmetro') || n.includes('csv') || n.includes('cilindro')) return 'cng_inspection';
  if (n.includes('bateria') || n.includes('battery')) return 'battery';
  if (n.includes('revisao eletr') || n.includes('arrefec') || n.includes('ev_') || n.includes('inversor')) return 'ev_service';
  if (n.includes('corrente') || n.includes('relacao') || n.includes('pinhao') || n.includes('coroa') || n.includes('chain')) return 'chain';
  if (n.includes('suspens') || n.includes('amortec') || n.includes('mola') || n.includes('piv')) return 'suspension';
  if (n.includes('filtro') || n.includes('filter')) return 'filters';
  if (n.includes('correia') || n.includes('vela') || n.includes('cabo') || n.includes('belt')) return 'belt';
  if (n.includes('eletric') || n.includes('farol') || n.includes('lampad') || n.includes('fusiv') || n.includes('alternador')) return 'electrical';
  return 'other';
}

export function buildPreviewRows(
  table: RawCsvTable,
  mapping: CsvColumnMapping,
  customTypes?: MaintenanceOptionLookupItem[],
  customCategories?: MaintenanceOptionLookupItem[]
): ParsedMaintenanceRow[] {
  const get = (row: string[], idx: number) => (idx >= 0 && idx < row.length ? row[idx] : '');

  return table.rows
    .map((row, idx): ParsedMaintenanceRow | null => {
      // Skip completely empty rows
      if (row.every((cell) => !cell.trim())) return null;

      const rawTitle = get(row, mapping.title).trim();
      const rawDate = get(row, mapping.date);
      const rawOdo = get(row, mapping.odometer);
      const rawType = get(row, mapping.type);
      const rawCat = get(row, mapping.category);
      const rawQty = get(row, mapping.quantity);
      const rawUnitPrice = get(row, mapping.unitPrice);
      const rawCost = get(row, mapping.cost);
      const rawWorkshop = get(row, mapping.workshop);
      const rawNotes = get(row, mapping.notes);

      const { date, valid: dateValid } = parseFlexibleDate(rawDate);
      const odometer = parseFlexibleNumber(rawOdo, true);
      const parsedQty = mapping.quantity >= 0 ? parseFlexibleNumber(rawQty, false) : 0;
      const parsedUnit = mapping.unitPrice >= 0 ? parseFlexibleNumber(rawUnitPrice, false) : 0;
      const parsedCost = mapping.cost >= 0 ? parseFlexibleNumber(rawCost, false) : 0;

      const quantity = parsedQty > 0 ? Math.min(100000, parsedQty) : 1;
      const cost =
        parsedCost > 0
          ? Math.min(1000000, parsedCost)
          : parsedUnit > 0
            ? Math.min(1000000, Number((quantity * parsedUnit).toFixed(2)))
            : 0;
      const unitPrice =
        parsedUnit > 0
          ? Math.min(1000000, parsedUnit)
          : cost > 0 && quantity > 0
            ? Math.min(1000000, Number((cost / quantity).toFixed(2)))
            : 0;
      const title = (rawTitle || rawCat || `Manutenção ${idx + 1}`).slice(0, FIELD_LIMITS.maintenanceTitle);

      const warnings: string[] = [];
      if (mapping.date >= 0 && rawDate && !dateValid) warnings.push('Data ajustada para hoje');
      if (!rawTitle) warnings.push('Título preenchido automaticamente');

      return {
        rowIndex: idx + 1,
        selected: true,
        date,
        odometer: Math.min(9999999, Math.max(0, odometer)),
        type: inferMaintenanceType(rawType, customTypes),
        category: inferMaintenanceCategory(rawCat, title, customCategories),
        title,
        quantity,
        unitPrice,
        cost,
        workshop: rawWorkshop.trim().slice(0, FIELD_LIMITS.workshop),
        notes: rawNotes.trim().slice(0, FIELD_LIMITS.maintenanceNotes),
        warning: warnings.length > 0 ? warnings.join(' · ') : undefined,
      };
    })
    .filter((r): r is ParsedMaintenanceRow => r !== null);
}

export async function readCsvFileText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  // If Excel saved as Windows-1252 / Latin-1, UTF-8 decoding produces replacement chars
  if (utf8.includes('\uFFFD')) {
    return new TextDecoder('windows-1252').decode(buffer);
  }
  return utf8;
}

export const MAINTENANCE_CSV_TEMPLATE = [
  'Data;Odometro;Tipo;Categoria;Titulo;Quantidade;Valor Unitario;Valor Total;Oficina;Observacoes',
  '15/01/2026;42000;Preventiva;Oleo;Óleo 0W20;4;85,00;340,00;Auto Center Norte;Próxima troca em 52.000 km',
  '20/03/2026;45500;Preventiva;Pneus;Alinhamento e balanceamento;1;180,00;180,00;Pneus Express;Rodízio dianteiro/traseiro',
  '10/06/2026;48900;Inspecao;GNV;Inspeção anual GNV / CSV;1;340,00;340,00;Vistoria Inmetro;Certificado renovado',
].join('\n');
