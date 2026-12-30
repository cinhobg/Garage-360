import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Expense,
  FIELD_LIMITS,
  FuelLog,
  Maintenance,
  MaintenanceOptionKind,
  Reminder,
  TaxRecord,
  UserProfile,
  Vehicle,
  VehiclePhotoMode,
} from '../types';
import { addMonthsISO, todayISO } from '../utils/format';
import { isValidPhotoData } from '../utils/image';
import { makeOptionDocId, sanitizeOptionKey } from '../utils/maintenanceOptions';

function clip(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

function clampNum(value: number, min: number, max: number): number {
  const n = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, n));
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = 'users';
  const ref = doc(db, path, user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<UserProfile, 'id'>) };
    }
    const profileData = {
      ownerId: user.uid,
      displayName: clip(user.displayName || user.email?.split('@')[0] || 'Usuário', 100) || 'Usuário',
      email: clip(user.email || 'usuario@local', 160) || 'usuario@local',
      currency: 'BRL' as const,
      sampleLoaded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profileData);
    return {
      id: user.uid,
      ownerId: user.uid,
      displayName: profileData.displayName,
      email: profileData.email,
      currency: 'BRL',
      sampleLoaded: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${user.uid}`);
  }
}

export function subscribeCollection<T extends { id: string }>(
  colName: string,
  uid: string,
  maxItems: number,
  onData: (items: T[]) => void
): Unsubscribe {
  const q = query(
    collection(db, colName),
    where('ownerId', '==', uid),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  );
}

// --- Vehicles ---
export type VehicleInput = Omit<Vehicle, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export async function createVehicle(uid: string, input: VehicleInput): Promise<string> {
  const id = makeId('veh');
  const payload = {
    ownerId: uid,
    name: clip(input.name, FIELD_LIMITS.vehicleName) || 'Meu Veículo',
    type: input.type,
    propulsion: input.propulsion,
    defaultFuel: input.defaultFuel,
    brand: clip(input.brand, FIELD_LIMITS.brand) || 'Marca',
    model: clip(input.model, FIELD_LIMITS.model) || 'Modelo',
    year: Math.round(clampNum(input.year, 1950, 2035)),
    plate: clip(input.plate.toUpperCase(), FIELD_LIMITS.plate),
    color: clip(input.color, FIELD_LIMITS.color),
    currentOdometer: Math.round(clampNum(input.currentOdometer, 0, 9999999)),
    tankCapacity: clampNum(input.tankCapacity, 0, 500),
    notes: clip(input.notes, FIELD_LIMITS.vehicleNotes),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'vehicles', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vehicles/${id}`);
  }
}

export async function updateVehicle(vehicleId: string, input: VehicleInput): Promise<void> {
  const payload = {
    name: clip(input.name, FIELD_LIMITS.vehicleName) || 'Meu Veículo',
    type: input.type,
    propulsion: input.propulsion,
    defaultFuel: input.defaultFuel,
    brand: clip(input.brand, FIELD_LIMITS.brand) || 'Marca',
    model: clip(input.model, FIELD_LIMITS.model) || 'Modelo',
    year: Math.round(clampNum(input.year, 1950, 2035)),
    plate: clip(input.plate.toUpperCase(), FIELD_LIMITS.plate),
    color: clip(input.color, FIELD_LIMITS.color),
    currentOdometer: Math.round(clampNum(input.currentOdometer, 0, 9999999)),
    tankCapacity: clampNum(input.tankCapacity, 0, 500),
    notes: clip(input.notes, FIELD_LIMITS.vehicleNotes),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'vehicles', vehicleId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vehicles/${vehicleId}`);
  }
}

export async function updateVehicleOdometer(vehicleId: string, odometer: number): Promise<void> {
  try {
    await updateDoc(doc(db, 'vehicles', vehicleId), {
      currentOdometer: Math.round(clampNum(odometer, 0, 9999999)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vehicles/${vehicleId}`);
  }
}

export async function deleteVehicleCascade(
  vehicleId: string,
  related: {
    fuelLogs: FuelLog[];
    expenses: Expense[];
    maintenances: Maintenance[];
    taxes: TaxRecord[];
    reminders: Reminder[];
  }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    related.fuelLogs.filter((i) => i.vehicleId === vehicleId).forEach((i) => batch.delete(doc(db, 'fuelLogs', i.id)));
    related.expenses.filter((i) => i.vehicleId === vehicleId).forEach((i) => batch.delete(doc(db, 'expenses', i.id)));
    related.maintenances.filter((i) => i.vehicleId === vehicleId).forEach((i) => batch.delete(doc(db, 'maintenances', i.id)));
    related.taxes.filter((i) => i.vehicleId === vehicleId).forEach((i) => batch.delete(doc(db, 'taxes', i.id)));
    related.reminders.filter((i) => i.vehicleId === vehicleId).forEach((i) => batch.delete(doc(db, 'reminders', i.id)));
    batch.delete(doc(db, 'vehiclePhotos', vehicleId));
    batch.delete(doc(db, 'vehicles', vehicleId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vehicles/${vehicleId}`);
  }
}

// --- Vehicle Photos ---
export async function saveVehiclePhoto(
  uid: string,
  vehicleId: string,
  mode: VehiclePhotoMode,
  photoData: string,
  hasExisting?: boolean
): Promise<void> {
  const safeData = mode === 'custom' ? photoData.trim() : '';
  if (mode === 'custom' && (!safeData || !isValidPhotoData(safeData))) {
    throw new Error('Foto ou URL inválida.');
  }
  const ref = doc(db, 'vehiclePhotos', vehicleId);
  try {
    const exists =
      typeof hasExisting === 'boolean' ? hasExisting : (await getDoc(ref)).exists();
    if (exists) {
      await updateDoc(ref, {
        mode,
        photoData: safeData,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        vehicleId,
        mode,
        photoData: safeData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `vehiclePhotos/${vehicleId}`);
  }
}

export async function removeVehiclePhoto(vehicleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'vehiclePhotos', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vehiclePhotos/${vehicleId}`);
  }
}

// --- Fuel & Charging Logs ---
export type FuelLogInput = Omit<FuelLog, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export async function saveFuelLog(
  uid: string,
  input: FuelLogInput,
  currentVehicleOdometer: number,
  editId?: string
): Promise<void> {
  const safeOdo = Math.round(clampNum(input.odometer, 0, 9999999));
  const safeQty = clampNum(input.quantity, 0.01, 1000);
  const safePrice = clampNum(input.pricePerUnit, 0, 500);
  const safeTotal = clampNum(input.totalCost, 0, 100000);

  const common = {
    date: input.date.slice(0, 10),
    odometer: safeOdo,
    energyType: input.energyType,
    unit: input.unit,
    quantity: safeQty,
    pricePerUnit: safePrice,
    totalCost: safeTotal,
    fullTank: Boolean(input.fullTank),
    chargeType: input.energyType === 'electric' ? input.chargeType : ('' as const),
    batteryStart: input.energyType === 'electric' ? Math.round(clampNum(input.batteryStart, 0, 100)) : 0,
    batteryEnd: input.energyType === 'electric' ? Math.round(clampNum(input.batteryEnd, 0, 100)) : 0,
    station: clip(input.station, FIELD_LIMITS.station),
    notes: clip(input.notes, FIELD_LIMITS.notes),
    updatedAt: serverTimestamp(),
  };

  try {
    if (editId) {
      await updateDoc(doc(db, 'fuelLogs', editId), common);
    } else {
      const id = makeId('fuel');
      await setDoc(doc(db, 'fuelLogs', id), {
        ownerId: uid,
        vehicleId: input.vehicleId,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
    if (safeOdo > currentVehicleOdometer) {
      await updateVehicleOdometer(input.vehicleId, safeOdo);
    }
  } catch (error) {
    handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, editId ? `fuelLogs/${editId}` : 'fuelLogs');
  }
}

export async function removeFuelLog(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'fuelLogs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `fuelLogs/${id}`);
  }
}

// --- Expenses ---
export type ExpenseInput = Omit<Expense, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export async function saveExpense(
  uid: string,
  input: ExpenseInput,
  currentVehicleOdometer: number,
  editId?: string
): Promise<void> {
  const safeOdo = Math.round(clampNum(input.odometer, 0, 9999999));
  const common = {
    date: input.date.slice(0, 10),
    category: input.category,
    title: clip(input.title, FIELD_LIMITS.expenseTitle) || 'Gasto',
    amount: clampNum(input.amount, 0.01, 1000000),
    odometer: safeOdo,
    notes: clip(input.notes, FIELD_LIMITS.notes),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editId) {
      await updateDoc(doc(db, 'expenses', editId), common);
    } else {
      const id = makeId('exp');
      await setDoc(doc(db, 'expenses', id), {
        ownerId: uid,
        vehicleId: input.vehicleId,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
    if (safeOdo > currentVehicleOdometer) {
      await updateVehicleOdometer(input.vehicleId, safeOdo);
    }
  } catch (error) {
    handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, editId ? `expenses/${editId}` : 'expenses');
  }
}

export async function removeExpense(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${id}`);
  }
}

// --- Maintenances ---
export type MaintenanceInput = Omit<Maintenance, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export async function saveMaintenance(
  uid: string,
  input: MaintenanceInput,
  currentVehicleOdometer: number,
  editId?: string
): Promise<void> {
  const safeOdo = Math.round(clampNum(input.odometer, 0, 9999999));
  const safeQty = Number(clampNum(input.quantity ?? 1, 0, 100000).toFixed(3));
  const safeUnitPrice = Number(clampNum(input.unitPrice ?? 0, 0, 1000000).toFixed(2));
  const safeCost = Number(clampNum(input.cost, 0, 1000000).toFixed(2));
  const common = {
    date: input.date.slice(0, 10),
    odometer: safeOdo,
    type: sanitizeOptionKey(input.type, 'preventive'),
    category: sanitizeOptionKey(input.category, 'other'),
    title: clip(input.title, FIELD_LIMITS.maintenanceTitle) || 'Manutenção',
    quantity: safeQty,
    unitPrice: safeUnitPrice,
    cost: safeCost,
    workshop: clip(input.workshop, FIELD_LIMITS.workshop),
    notes: clip(input.notes, FIELD_LIMITS.maintenanceNotes),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editId) {
      await updateDoc(doc(db, 'maintenances', editId), common);
    } else {
      const id = makeId('mnt');
      await setDoc(doc(db, 'maintenances', id), {
        ownerId: uid,
        vehicleId: input.vehicleId,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
    if (safeOdo > currentVehicleOdometer) {
      await updateVehicleOdometer(input.vehicleId, safeOdo);
    }
  } catch (error) {
    handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, editId ? `maintenances/${editId}` : 'maintenances');
  }
}

export async function removeMaintenance(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'maintenances', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `maintenances/${id}`);
  }
}

export async function importMaintenancesBatch(
  uid: string,
  vehicleId: string,
  rows: Omit<MaintenanceInput, 'vehicleId'>[],
  updateOdometer: boolean,
  currentVehicleOdometer: number
): Promise<{ count: number; updatedOdometer?: number }> {
  const CHUNK_SIZE = 400;
  let maxOdo = 0;

  try {
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const chunk = rows.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const row of chunk) {
        const safeOdo = Math.round(clampNum(row.odometer, 0, 9999999));
        if (safeOdo > maxOdo) maxOdo = safeOdo;
        const id = makeId('mnt');
        batch.set(doc(db, 'maintenances', id), {
          ownerId: uid,
          vehicleId,
          date: row.date.slice(0, 10),
          odometer: safeOdo,
          type: sanitizeOptionKey(row.type, 'preventive'),
          category: sanitizeOptionKey(row.category, 'other'),
          title: clip(row.title, FIELD_LIMITS.maintenanceTitle) || 'Manutenção',
          quantity: Number(clampNum(row.quantity ?? 1, 0, 100000).toFixed(3)),
          unitPrice: Number(clampNum(row.unitPrice ?? 0, 0, 1000000).toFixed(2)),
          cost: Number(clampNum(row.cost, 0, 1000000).toFixed(2)),
          workshop: clip(row.workshop, FIELD_LIMITS.workshop),
          notes: clip(row.notes, FIELD_LIMITS.maintenanceNotes),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    if (updateOdometer && maxOdo > currentVehicleOdometer) {
      await updateVehicleOdometer(vehicleId, maxOdo);
      return { count: rows.length, updatedOdometer: maxOdo };
    }
    return { count: rows.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'maintenances');
  }
}

// --- Maintenance Custom Options (Types & Categories) ---
export async function saveMaintenanceOption(
  uid: string,
  kind: MaintenanceOptionKind,
  key: string,
  label: string,
  hidden: boolean,
  hasExisting?: boolean
): Promise<string> {
  const safeKey = sanitizeOptionKey(key, 'item');
  const safeLabel = clip(label, FIELD_LIMITS.maintenanceOptionLabel) || safeKey;
  const docId = makeOptionDocId(uid, kind, safeKey);
  const ref = doc(db, 'maintenanceOptions', docId);
  try {
    const exists =
      typeof hasExisting === 'boolean' ? hasExisting : (await getDoc(ref)).exists();
    if (exists) {
      await updateDoc(ref, {
        label: safeLabel,
        hidden: Boolean(hidden),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        kind,
        key: safeKey,
        label: safeLabel,
        hidden: Boolean(hidden),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return safeKey;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `maintenanceOptions/${docId}`);
  }
}

export async function removeMaintenanceOption(optionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'maintenanceOptions', optionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `maintenanceOptions/${optionId}`);
  }
}

export async function restoreDefaultMaintenanceOptions(optionIds: string[]): Promise<void> {
  if (optionIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of optionIds) {
      batch.delete(doc(db, 'maintenanceOptions', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'maintenanceOptions');
  }
}

export function getMaxRegisteredOdometer(
  vehicleId: string,
  fuelLogs: FuelLog[],
  expenses: Expense[],
  maintenances: Maintenance[],
  exclude?: { kind: 'fuel' | 'expense' | 'maintenance'; id: string }
): number {
  let max = 0;
  for (const l of fuelLogs) {
    if (exclude?.kind === 'fuel' && l.id === exclude.id) continue;
    if (l.vehicleId === vehicleId && l.odometer > max) max = l.odometer;
  }
  for (const e of expenses) {
    if (exclude?.kind === 'expense' && e.id === exclude.id) continue;
    if (e.vehicleId === vehicleId && e.odometer > max) max = e.odometer;
  }
  for (const m of maintenances) {
    if (exclude?.kind === 'maintenance' && m.id === exclude.id) continue;
    if (m.vehicleId === vehicleId && m.odometer > max) max = m.odometer;
  }
  return max;
}

export function getMaxOdometerRecord(
  vehicleId: string,
  fuelLogs: FuelLog[],
  expenses: Expense[],
  maintenances: Maintenance[]
): { odometer: number; source: 'Abastecimento' | 'Gasto' | 'Manutenção' | null; date: string } {
  let best = {
    odometer: 0,
    source: null as 'Abastecimento' | 'Gasto' | 'Manutenção' | null,
    date: '',
  };
  for (const l of fuelLogs) {
    if (l.vehicleId === vehicleId && l.odometer > best.odometer) {
      best = { odometer: l.odometer, source: 'Abastecimento', date: l.date };
    }
  }
  for (const e of expenses) {
    if (e.vehicleId === vehicleId && e.odometer > best.odometer) {
      best = { odometer: e.odometer, source: 'Gasto', date: e.date };
    }
  }
  for (const m of maintenances) {
    if (m.vehicleId === vehicleId && m.odometer > best.odometer) {
      best = { odometer: m.odometer, source: 'Manutenção', date: m.date };
    }
  }
  return best;
}

// --- Taxes ---
export type TaxInput = Omit<TaxRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export async function saveTax(uid: string, input: TaxInput, editId?: string): Promise<void> {
  const common = {
    title: clip(input.title, FIELD_LIMITS.taxTitle) || 'Imposto',
    category: input.category,
    referenceYear: Math.round(clampNum(input.referenceYear, 2000, 2100)),
    amount: clampNum(input.amount, 0, 1000000),
    dueDate: input.dueDate.slice(0, 10),
    status: input.status,
    paidDate: input.status === 'paid' ? (input.paidDate || todayISO()).slice(0, 10) : '',
    installment: clip(input.installment, FIELD_LIMITS.installment),
    notes: clip(input.notes, FIELD_LIMITS.notes),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editId) {
      await updateDoc(doc(db, 'taxes', editId), common);
    } else {
      const id = makeId('tax');
      await setDoc(doc(db, 'taxes', id), {
        ownerId: uid,
        vehicleId: input.vehicleId,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, editId ? `taxes/${editId}` : 'taxes');
  }
}

export async function toggleTaxStatus(tax: TaxRecord): Promise<void> {
  const nextStatus = tax.status === 'paid' ? 'pending' : 'paid';
  try {
    await updateDoc(doc(db, 'taxes', tax.id), {
      status: nextStatus,
      paidDate: nextStatus === 'paid' ? todayISO() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `taxes/${tax.id}`);
  }
}

export async function removeTax(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'taxes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `taxes/${id}`);
  }
}

// --- Reminders ---
export type ReminderInput = Omit<Reminder, 'id' | 'ownerId' | 'status' | 'completedAt' | 'createdAt' | 'updatedAt'>;

export async function saveReminder(uid: string, input: ReminderInput, editId?: string): Promise<void> {
  const common = {
    title: clip(input.title, FIELD_LIMITS.reminderTitle) || 'Lembrete',
    category: sanitizeOptionKey(input.category, 'other'),
    triggerType: input.triggerType,
    targetOdometer: Math.round(clampNum(input.targetOdometer, 0, 9999999)),
    dueDate: input.triggerType === 'odometer' ? '' : (input.dueDate || '').slice(0, 10),
    intervalKm: Math.round(clampNum(input.intervalKm, 0, 500000)),
    intervalMonths: Math.round(clampNum(input.intervalMonths, 0, 120)),
    notes: clip(input.notes, FIELD_LIMITS.notes),
    updatedAt: serverTimestamp(),
  };
  try {
    if (editId) {
      await updateDoc(doc(db, 'reminders', editId), common);
    } else {
      const id = makeId('rem');
      await setDoc(doc(db, 'reminders', id), {
        ownerId: uid,
        vehicleId: input.vehicleId,
        ...common,
        status: 'active',
        completedAt: '',
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, editId ? `reminders/${editId}` : 'reminders');
  }
}

export async function completeReminder(
  uid: string,
  reminder: Reminder,
  vehicle: Vehicle | undefined,
  options: { createRecurring: boolean; logMaintenance: boolean; maintenanceCost?: number; workshop?: string }
): Promise<void> {
  const today = todayISO();
  const currentKm = vehicle?.currentOdometer ?? reminder.targetOdometer;
  try {
    await updateDoc(doc(db, 'reminders', reminder.id), {
      status: 'completed',
      completedAt: today,
      updatedAt: serverTimestamp(),
    });

    if (options.logMaintenance) {
      await saveMaintenance(
        uid,
        {
          vehicleId: reminder.vehicleId,
          date: today,
          odometer: currentKm,
          type: 'preventive',
          category: reminder.category,
          title: reminder.title,
          quantity: 1,
          unitPrice: options.maintenanceCost ?? 0,
          cost: options.maintenanceCost ?? 0,
          workshop: options.workshop ?? '',
          notes: 'Gerado a partir do lembrete concluído.',
        },
        currentKm
      );
    }

    if (options.createRecurring && (reminder.intervalKm > 0 || reminder.intervalMonths > 0)) {
      const nextTargetKm = reminder.intervalKm > 0 ? currentKm + reminder.intervalKm : 0;
      const nextDueDate = reminder.intervalMonths > 0 ? addMonthsISO(today, reminder.intervalMonths) : '';
      const nextTrigger =
        nextTargetKm > 0 && nextDueDate ? 'both' : nextTargetKm > 0 ? 'odometer' : 'date';
      await saveReminder(uid, {
        vehicleId: reminder.vehicleId,
        title: reminder.title,
        category: reminder.category,
        triggerType: nextTrigger,
        targetOdometer: nextTargetKm,
        dueDate: nextDueDate,
        intervalKm: reminder.intervalKm,
        intervalMonths: reminder.intervalMonths,
        notes: reminder.notes,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reminders/${reminder.id}`);
  }
}

export async function removeReminder(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reminders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reminders/${id}`);
  }
}

// --- Explicit one-time demo seed (exactly 10 documents across 2 batches) ---
export async function seedSampleData(uid: string): Promise<void> {
  const today = todayISO();
  const vEvId = makeId('veh');
  const vCngId = makeId('veh');
  const vMotoId = makeId('veh');

  // Batch 1: commit 3 vehicles first so rules `get()` vehicle owner check succeeds in Batch 2
  const batch1 = writeBatch(db);
  batch1.set(doc(db, 'vehicles', vEvId), {
    ownerId: uid,
    name: 'SUV Elétrico',
    type: 'car',
    propulsion: 'electric',
    defaultFuel: 'electric',
    brand: 'BYD',
    model: 'Yuan Plus EV',
    year: 2025,
    plate: 'EVX4G21',
    color: 'Prata',
    currentOdometer: 18420,
    tankCapacity: 60.5,
    notes: 'Recarga principal no Wallbox residencial.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch1.set(doc(db, 'vehicles', vCngId), {
    ownerId: uid,
    name: 'Sedan GNV',
    type: 'car',
    propulsion: 'cng',
    defaultFuel: 'cng',
    brand: 'Toyota',
    model: 'Corolla Flex + GNV',
    year: 2022,
    plate: 'GNV2K88',
    color: 'Branco',
    currentOdometer: 54200,
    tankCapacity: 17,
    notes: 'Kit GNV 5ª geração homologado.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch1.set(doc(db, 'vehicles', vMotoId), {
    ownerId: uid,
    name: 'Moto Urbana',
    type: 'motorcycle',
    propulsion: 'liquid',
    defaultFuel: 'flex',
    brand: 'Honda',
    model: 'CB 300F Twister',
    year: 2024,
    plate: 'MTO7B14',
    color: 'Grafite',
    currentOdometer: 9380,
    tankCapacity: 14.1,
    notes: 'Uso diário para deslocamento urbano.',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch1.commit();

    // Batch 2: 7 realistic records (total = 10 docs)
    const batch2 = writeBatch(db);
    batch2.set(doc(db, 'fuelLogs', makeId('fuel')), {
      ownerId: uid,
      vehicleId: vEvId,
      date: today,
      odometer: 18420,
      energyType: 'electric',
      unit: 'kWh',
      quantity: 42.5,
      pricePerUnit: 0.89,
      totalCost: 37.83,
      fullTank: true,
      chargeType: 'home',
      batteryStart: 25,
      batteryEnd: 95,
      station: 'Wallbox Residencial',
      notes: 'Tarifa convencional fora de ponta.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'fuelLogs', makeId('fuel')), {
      ownerId: uid,
      vehicleId: vCngId,
      date: today,
      odometer: 54200,
      energyType: 'cng',
      unit: 'm3',
      quantity: 14.2,
      pricePerUnit: 4.59,
      totalCost: 65.18,
      fullTank: true,
      chargeType: '',
      batteryStart: 0,
      batteryEnd: 0,
      station: 'Posto Central GNV',
      notes: 'Pressão ótima no abastecimento.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'fuelLogs', makeId('fuel')), {
      ownerId: uid,
      vehicleId: vMotoId,
      date: today,
      odometer: 9380,
      energyType: 'gasoline',
      unit: 'L',
      quantity: 10.4,
      pricePerUnit: 6.19,
      totalCost: 64.38,
      fullTank: true,
      chargeType: '',
      batteryStart: 0,
      batteryEnd: 0,
      station: 'Posto Avenida',
      notes: 'Gasolina aditivada.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'expenses', makeId('exp')), {
      ownerId: uid,
      vehicleId: vEvId,
      date: today,
      category: 'wash',
      title: 'Lavagem completa + cristalização',
      amount: 120,
      odometer: 18400,
      notes: 'Estética automotiva mensal.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'taxes', makeId('tax')), {
      ownerId: uid,
      vehicleId: vCngId,
      title: 'Inspeção Anual GNV / CSV',
      category: 'cng_csv',
      referenceYear: new Date().getFullYear(),
      amount: 340,
      dueDate: addMonthsISO(today, 1),
      status: 'pending',
      paidDate: '',
      installment: 'Cota única',
      notes: 'Agendar em organismo acreditado pelo Inmetro.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'reminders', makeId('rem')), {
      ownerId: uid,
      vehicleId: vMotoId,
      title: 'Troca de óleo do motor',
      category: 'oil',
      triggerType: 'both',
      targetOdometer: 10000,
      dueDate: addMonthsISO(today, 1),
      intervalKm: 3000,
      intervalMonths: 6,
      status: 'active',
      completedAt: '',
      notes: 'Verificar nível antes de viagens longas.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'maintenances', makeId('mnt')), {
      ownerId: uid,
      vehicleId: vCngId,
      date: today,
      odometer: 54000,
      type: 'preventive',
      category: 'oil',
      title: 'Troca de óleo 0W20 e filtros',
      quantity: 1,
      unitPrice: 480,
      cost: 480,
      workshop: 'Auto Center Norte',
      notes: 'Próxima troca prevista em 10.000 km.',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'vehicles');
  }
}
