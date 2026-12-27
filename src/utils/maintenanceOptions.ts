import {
  FIELD_LIMITS,
  MAINTENANCE_CATEGORY_LABELS,
  MAINTENANCE_TYPE_LABELS,
  MaintenanceOption,
  MaintenanceOptionKind,
} from '../types';

export interface ResolvedMaintenanceOption {
  key: string;
  label: string;
  isDefault: boolean;
  hidden: boolean;
  overrideId?: string;
}

export interface ResolvedMaintenanceOptionSet {
  all: ResolvedMaintenanceOption[];
  visible: ResolvedMaintenanceOption[];
  hiddenDefaults: ResolvedMaintenanceOption[];
  hasOverrides: boolean;
  getLabel: (key: string) => string;
}

export function sanitizeOptionKey(raw: string, fallback = 'other'): string {
  const cleaned = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, FIELD_LIMITS.maintenanceOptionKey);
  return cleaned || fallback;
}

export function makeOptionKey(label: string): string {
  const slug = sanitizeOptionKey(label, '');
  if (slug) return slug.slice(0, 42);
  const rand = Math.random().toString(36).slice(2, 8);
  return `opt_${rand}`;
}

export function makeOptionDocId(
  uid: string,
  kind: MaintenanceOptionKind,
  key: string
): string {
  return `${uid}_${kind}_${sanitizeOptionKey(key, 'item')}`;
}

export function resolveMaintenanceOptions(
  options: MaintenanceOption[],
  kind: MaintenanceOptionKind
): ResolvedMaintenanceOptionSet {
  const defaults: Record<string, string> =
    kind === 'type' ? MAINTENANCE_TYPE_LABELS : MAINTENANCE_CATEGORY_LABELS;
  const defaultKeys = Object.keys(defaults);

  const overrideMap = new Map<string, MaintenanceOption>();
  for (const opt of options) {
    if (opt.kind === kind) {
      overrideMap.set(opt.key, opt);
    }
  }

  const all: ResolvedMaintenanceOption[] = [];

  // Default entries (with optional rename or hidden override)
  for (const key of defaultKeys) {
    const ov = overrideMap.get(key);
    all.push({
      key,
      label: ov ? ov.label : defaults[key],
      isDefault: true,
      hidden: ov ? ov.hidden : false,
      overrideId: ov?.id,
    });
  }

  // Custom entries added by the user
  const customEntries: ResolvedMaintenanceOption[] = [];
  for (const opt of options) {
    if (opt.kind !== kind || Object.prototype.hasOwnProperty.call(defaults, opt.key)) {
      continue;
    }
    customEntries.push({
      key: opt.key,
      label: opt.label,
      isDefault: false,
      hidden: opt.hidden,
      overrideId: opt.id,
    });
  }
  customEntries.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  all.push(...customEntries);

  const visible = all.filter((item) => !item.hidden);
  const hiddenDefaults = all.filter((item) => item.isDefault && item.hidden);
  const labelMap = new Map<string, string>(all.map((item) => [item.key, item.label]));

  const getLabel = (key: string): string => {
    const found = labelMap.get(key);
    if (found) return found;
    if (Object.prototype.hasOwnProperty.call(defaults, key)) return defaults[key];
    return key.replace(/_/g, ' ');
  };

  return {
    all,
    visible,
    hiddenDefaults,
    hasOverrides: overrideMap.size > 0,
    getLabel,
  };
}
