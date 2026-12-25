import { EnergyUnit, FuelLog, Reminder, TaxRecord, Vehicle } from '../types';

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatKm(value: number): string {
  return `${formatNumber(value, 0)} km`;
}

export function formatDateBR(dateStr: string): string {
  if (!dateStr || dateStr.length < 10) return '—';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayISO().slice(0, 7);
}

export function addMonthsISO(dateStr: string, months: number): string {
  const base = dateStr && dateStr.length === 10 ? new Date(`${dateStr}T12:00:00`) : new Date();
  base.setMonth(base.getMonth() + months);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntil(dateStr: string): number {
  const today = new Date(`${todayISO()}T12:00:00`);
  const target = new Date(`${dateStr}T12:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function monthLabelShort(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
}

export function getLastNMonths(n: number): string[] {
  const now = new Date();
  const result: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    result.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return result;
}

export interface ComputedFuelLog extends FuelLog {
  distanceKm: number | null;
  efficiency: number | null; // km/unit (km/L, km/m³, km/kWh)
  costPerKm: number | null;
}

/**
 * Computes per-log distance, efficiency (km/L, km/m³, km/kWh), and cost/km
 * grouped per vehicle and energy unit so multi-fuel (e.g. GNV + Gasolina) works accurately.
 */
export function computeFuelMetrics(logs: FuelLog[]): ComputedFuelLog[] {
  const byVehicle = new Map<string, FuelLog[]>();
  for (const log of logs) {
    const arr = byVehicle.get(log.vehicleId) || [];
    arr.push(log);
    byVehicle.set(log.vehicleId, arr);
  }

  const enrichedMap = new Map<string, ComputedFuelLog>();

  for (const [, vLogs] of byVehicle.entries()) {
    const sorted = [...vLogs].sort((a, b) => {
      if (a.odometer !== b.odometer) return a.odometer - b.odometer;
      return a.date.localeCompare(b.date);
    });

    // Track last log by unit for accurate consumption when switching GNV <-> Gasolina
    const lastFullByUnit = new Map<EnergyUnit, { odometer: number; accQty: number; accCost: number }>();
    let prevOdometer: number | null = null;

    for (const log of sorted) {
      const distanceKm = prevOdometer !== null && log.odometer > prevOdometer ? log.odometer - prevOdometer : null;
      prevOdometer = log.odometer;

      let efficiency: number | null = null;
      let costPerKm: number | null = null;

      const tracker = lastFullByUnit.get(log.unit);
      if (tracker) {
        const totalQty = tracker.accQty + log.quantity;
        const totalCost = tracker.accCost + log.totalCost;
        const deltaKm = log.odometer - tracker.odometer;

        if (log.fullTank && deltaKm > 0 && totalQty > 0) {
          efficiency = deltaKm / totalQty;
          costPerKm = totalCost / deltaKm;
          lastFullByUnit.set(log.unit, { odometer: log.odometer, accQty: 0, accCost: 0 });
        } else {
          lastFullByUnit.set(log.unit, { odometer: tracker.odometer, accQty: totalQty, accCost: totalCost });
        }
      } else if (log.fullTank) {
        lastFullByUnit.set(log.unit, { odometer: log.odometer, accQty: 0, accCost: 0 });
      }

      if (costPerKm === null && distanceKm && distanceKm > 0 && log.totalCost > 0) {
        costPerKm = log.totalCost / distanceKm;
      }

      enrichedMap.set(log.id, {
        ...log,
        distanceKm,
        efficiency,
        costPerKm,
      });
    }
  }

  return logs.map((l) => enrichedMap.get(l.id) || { ...l, distanceKm: null, efficiency: null, costPerKm: null });
}

export function efficiencyUnitLabel(unit: EnergyUnit): string {
  if (unit === 'kWh') return 'km/kWh';
  if (unit === 'm3') return 'km/m³';
  return 'km/L';
}

export type AlertSeverity = 'overdue' | 'soon' | 'ok' | 'completed';

export interface ReminderEvaluation {
  severity: AlertSeverity;
  label: string;
  kmRemaining: number | null;
  daysRemaining: number | null;
  progress: number; // 0 to 100
}

export function evaluateReminder(reminder: Reminder, vehicle?: Vehicle): ReminderEvaluation {
  if (reminder.status === 'completed') {
    return { severity: 'completed', label: 'Concluído', kmRemaining: null, daysRemaining: null, progress: 100 };
  }

  const currentKm = vehicle?.currentOdometer ?? 0;
  let kmRemaining: number | null = null;
  let daysRemaining: number | null = null;
  let severity: AlertSeverity = 'ok';
  let progress = 25;

  if ((reminder.triggerType === 'odometer' || reminder.triggerType === 'both') && reminder.targetOdometer > 0) {
    kmRemaining = reminder.targetOdometer - currentKm;
    const span = reminder.intervalKm > 0 ? reminder.intervalKm : 10000;
    const kmRatio = Math.min(100, Math.max(0, ((span - kmRemaining) / span) * 100));
    progress = Math.max(progress, kmRatio);
    if (kmRemaining <= 0) {
      severity = 'overdue';
    } else if (kmRemaining <= 1000 && severity === 'ok') {
      severity = 'soon';
    }
  }

  if ((reminder.triggerType === 'date' || reminder.triggerType === 'both') && reminder.dueDate) {
    daysRemaining = daysUntil(reminder.dueDate);
    const spanDays = reminder.intervalMonths > 0 ? reminder.intervalMonths * 30 : 180;
    const dateRatio = Math.min(100, Math.max(0, ((spanDays - daysRemaining) / spanDays) * 100));
    progress = Math.max(progress, dateRatio);
    if (daysRemaining < 0) {
      severity = 'overdue';
    } else if (daysRemaining <= 15 && severity === 'ok') {
      severity = 'soon';
    }
  }

  const label =
    severity === 'overdue' ? 'Atrasado' : severity === 'soon' ? 'Próximo' : 'Em dia';

  return { severity, label, kmRemaining, daysRemaining, progress };
}

export function evaluateTax(tax: TaxRecord): { severity: AlertSeverity; label: string; daysRemaining: number } {
  const remaining = daysUntil(tax.dueDate);
  if (tax.status === 'paid') {
    return { severity: 'completed', label: 'Pago', daysRemaining: remaining };
  }
  if (remaining < 0) {
    return { severity: 'overdue', label: 'Vencido', daysRemaining: remaining };
  }
  if (remaining <= 15) {
    return { severity: 'soon', label: 'Vence em breve', daysRemaining: remaining };
  }
  return { severity: 'ok', label: 'Pendente', daysRemaining: remaining };
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes('"') || str.includes(';') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
