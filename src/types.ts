import { Timestamp } from 'firebase/firestore';
import heroAuthImg from './assets/images/hero_garage_auth_1797976399065.jpg';
import carElectricImg from './assets/images/vehicle_electric_car_1797976399218.jpg';
import carCngImg from './assets/images/vehicle_cng_sedan_1797976399722.jpg';
import motoElectricImg from './assets/images/vehicle_electric_moto_1797976400952.jpg';
import motoLiquidImg from './assets/images/vehicle_motorcycle_1797976400156.jpg';

export type VehicleType = 'car' | 'motorcycle';
export type PropulsionType = 'electric' | 'cng' | 'liquid';
export type DefaultFuelType = 'gasoline' | 'ethanol' | 'diesel' | 'flex' | 'cng' | 'electric';
export type EnergyType = 'gasoline' | 'ethanol' | 'diesel' | 'cng' | 'electric';
export type EnergyUnit = 'L' | 'm3' | 'kWh';
export type ChargeType = '' | 'home' | 'public_ac' | 'fast_dc';

export type ExpenseCategory =
  | 'parking'
  | 'toll'
  | 'wash'
  | 'insurance'
  | 'financing'
  | 'accessory'
  | 'fine'
  | 'other';

export type DefaultMaintenanceType = 'preventive' | 'corrective' | 'inspection';
export type MaintenanceType = DefaultMaintenanceType | (string & {});

export type DefaultMaintenanceCategory =
  | 'oil'
  | 'tires'
  | 'brakes'
  | 'battery'
  | 'ev_service'
  | 'cng_inspection'
  | 'chain'
  | 'suspension'
  | 'filters'
  | 'electrical'
  | 'belt'
  | 'other';
export type MaintenanceCategory = DefaultMaintenanceCategory | (string & {});

export type MaintenanceOptionKind = 'type' | 'category';

export interface MaintenanceOption {
  id: string;
  ownerId: string;
  kind: MaintenanceOptionKind;
  key: string;
  label: string;
  hidden: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type TaxCategory =
  | 'ipva'
  | 'licensing'
  | 'mandatory_insurance'
  | 'cng_csv'
  | 'fine'
  | 'other';

export type TaxStatus = 'pending' | 'paid';
export type ReminderTriggerType = 'odometer' | 'date' | 'both';
export type ReminderStatus = 'active' | 'completed';

export interface UserProfile {
  id: string;
  ownerId: string;
  displayName: string;
  email: string;
  currency: 'BRL';
  sampleLoaded: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  name: string;
  type: VehicleType;
  propulsion: PropulsionType;
  defaultFuel: DefaultFuelType;
  brand: string;
  model: string;
  year: number;
  plate: string;
  color: string;
  currentOdometer: number;
  tankCapacity: number;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type VehiclePhotoMode = 'icon' | 'generic' | 'custom';

export interface VehiclePhoto {
  id: string;
  ownerId: string;
  vehicleId: string;
  mode: VehiclePhotoMode;
  photoData: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FuelLog {
  id: string;
  ownerId: string;
  vehicleId: string;
  date: string;
  odometer: number;
  energyType: EnergyType;
  unit: EnergyUnit;
  quantity: number;
  pricePerUnit: number;
  totalCost: number;
  fullTank: boolean;
  chargeType: ChargeType;
  batteryStart: number;
  batteryEnd: number;
  station: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Expense {
  id: string;
  ownerId: string;
  vehicleId: string;
  date: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  odometer: number;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Maintenance {
  id: string;
  ownerId: string;
  vehicleId: string;
  date: string;
  odometer: number;
  type: MaintenanceType;
  category: MaintenanceCategory;
  title: string;
  quantity?: number;
  unitPrice?: number;
  cost: number;
  workshop: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TaxRecord {
  id: string;
  ownerId: string;
  vehicleId: string;
  title: string;
  category: TaxCategory;
  referenceYear: number;
  amount: number;
  dueDate: string;
  status: TaxStatus;
  paidDate: string;
  installment: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Reminder {
  id: string;
  ownerId: string;
  vehicleId: string;
  title: string;
  category: MaintenanceCategory;
  triggerType: ReminderTriggerType;
  targetOdometer: number;
  dueDate: string;
  intervalKm: number;
  intervalMonths: number;
  status: ReminderStatus;
  completedAt: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AppView =
  | 'dashboard'
  | 'vehicles'
  | 'fuel'
  | 'expenses'
  | 'maintenance'
  | 'taxes'
  | 'reminders'
  | 'reports';

export const VEHICLE_IMAGES = {
  heroAuth: heroAuthImg,
  carElectric: carElectricImg,
  carCng: carCngImg,
  carLiquid: carCngImg,
  motoElectric: motoElectricImg,
  motoLiquid: motoLiquidImg,
};

export function getVehicleImage(type: VehicleType, propulsion: PropulsionType): string {
  if (type === 'motorcycle') {
    return propulsion === 'electric' ? VEHICLE_IMAGES.motoElectric : VEHICLE_IMAGES.motoLiquid;
  }
  if (propulsion === 'electric') return VEHICLE_IMAGES.carElectric;
  if (propulsion === 'cng') return VEHICLE_IMAGES.carCng;
  return VEHICLE_IMAGES.carLiquid;
}

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  car: 'Carro',
  motorcycle: 'Moto',
};

export const PROPULSION_LABELS: Record<PropulsionType, string> = {
  electric: 'Elétrico',
  cng: 'GNV',
  liquid: 'Combustível líquido',
};

export const FUEL_LABELS: Record<DefaultFuelType, string> = {
  gasoline: 'Gasolina',
  ethanol: 'Etanol',
  diesel: 'Diesel',
  flex: 'Flex',
  cng: 'GNV',
  electric: 'Elétrico',
};

export const ENERGY_LABELS: Record<EnergyType, string> = {
  gasoline: 'Gasolina',
  ethanol: 'Etanol',
  diesel: 'Diesel',
  cng: 'GNV',
  electric: 'Elétrico',
};

export const UNIT_LABELS: Record<EnergyUnit, string> = {
  L: 'L',
  m3: 'm³',
  kWh: 'kWh',
};

export const CHARGE_TYPE_LABELS: Record<ChargeType, string> = {
  '': 'Não informado',
  home: 'Residencial (Wallbox/Tomada)',
  public_ac: 'Público AC',
  fast_dc: 'Carga rápida DC',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  parking: 'Estacionamento',
  toll: 'Pedágio',
  wash: 'Lavagem',
  insurance: 'Seguro',
  financing: 'Financiamento',
  accessory: 'Acessórios',
  fine: 'Multa',
  other: 'Outros',
};

export const MAINTENANCE_TYPE_LABELS: Record<DefaultMaintenanceType, string> = {
  preventive: 'Preventiva',
  corrective: 'Corretiva',
  inspection: 'Inspeção',
};

export const MAINTENANCE_CATEGORY_LABELS: Record<DefaultMaintenanceCategory, string> = {
  oil: 'Óleo e lubrificação',
  tires: 'Pneus e alinhamento',
  brakes: 'Freios',
  battery: 'Bateria 12V / tração',
  ev_service: 'Revisão elétrica',
  cng_inspection: 'Inspeção GNV / CSV',
  chain: 'Relação e corrente',
  suspension: 'Suspensão',
  filters: 'Filtros',
  electrical: 'Sistema elétrico',
  belt: 'Correias e velas',
  other: 'Outros',
};

export const TAX_CATEGORY_LABELS: Record<TaxCategory, string> = {
  ipva: 'IPVA',
  licensing: 'Licenciamento',
  mandatory_insurance: 'Seguro obrigatório',
  cng_csv: 'Inspeção GNV (Inmetro)',
  fine: 'Multa de trânsito',
  other: 'Outro imposto',
};

export const TAX_STATUS_LABELS: Record<TaxStatus, string> = {
  pending: 'Pendente',
  paid: 'Pago',
};

export const REMINDER_TRIGGER_LABELS: Record<ReminderTriggerType, string> = {
  odometer: 'Por odômetro (km)',
  date: 'Por data',
  both: 'Por km ou data',
};

export function getAllowedEnergyTypes(vehicle: Vehicle): EnergyType[] {
  if (vehicle.propulsion === 'electric') return ['electric'];
  if (vehicle.propulsion === 'cng') return ['cng', 'gasoline', 'ethanol'];
  if (vehicle.defaultFuel === 'diesel') return ['diesel'];
  if (vehicle.defaultFuel === 'ethanol') return ['ethanol', 'gasoline'];
  if (vehicle.defaultFuel === 'gasoline') return ['gasoline', 'ethanol'];
  return ['gasoline', 'ethanol', 'diesel'];
}

export function getUnitForEnergy(energyType: EnergyType): EnergyUnit {
  if (energyType === 'electric') return 'kWh';
  if (energyType === 'cng') return 'm3';
  return 'L';
}

export interface ReminderPreset {
  title: string;
  category: MaintenanceCategory;
  intervalKm: number;
  intervalMonths: number;
  triggerType: ReminderTriggerType;
}

export function getReminderPresets(type: VehicleType, propulsion: PropulsionType): ReminderPreset[] {
  if (type === 'car' && propulsion === 'electric') {
    return [
      { title: 'Rodízio e calibragem de pneus', category: 'tires', intervalKm: 10000, intervalMonths: 12, triggerType: 'both' },
      { title: 'Troca do filtro de cabine', category: 'filters', intervalKm: 20000, intervalMonths: 12, triggerType: 'both' },
      { title: 'Inspeção de freios e fluido', category: 'brakes', intervalKm: 30000, intervalMonths: 24, triggerType: 'both' },
      { title: 'Revisão do sistema de arrefecimento da bateria', category: 'ev_service', intervalKm: 40000, intervalMonths: 24, triggerType: 'both' },
    ];
  }
  if (type === 'car' && propulsion === 'cng') {
    return [
      { title: 'Inspeção anual GNV / CSV (Inmetro)', category: 'cng_inspection', intervalKm: 0, intervalMonths: 12, triggerType: 'date' },
      { title: 'Troca de óleo e filtro', category: 'oil', intervalKm: 10000, intervalMonths: 12, triggerType: 'both' },
      { title: 'Verificação de velas e cabos GNV', category: 'belt', intervalKm: 20000, intervalMonths: 18, triggerType: 'both' },
      { title: 'Alinhamento e balanceamento', category: 'tires', intervalKm: 10000, intervalMonths: 6, triggerType: 'both' },
    ];
  }
  if (type === 'motorcycle' && propulsion === 'electric') {
    return [
      { title: 'Revisão de pastilhas e freios', category: 'brakes', intervalKm: 6000, intervalMonths: 12, triggerType: 'both' },
      { title: 'Inspeção de pneus', category: 'tires', intervalKm: 8000, intervalMonths: 12, triggerType: 'both' },
      { title: 'Checagem da bateria e conectores', category: 'battery', intervalKm: 10000, intervalMonths: 12, triggerType: 'both' },
    ];
  }
  if (type === 'motorcycle') {
    return [
      { title: 'Troca de óleo do motor', category: 'oil', intervalKm: 3000, intervalMonths: 6, triggerType: 'both' },
      { title: 'Lubrificação / troca kit relação', category: 'chain', intervalKm: 1000, intervalMonths: 2, triggerType: 'odometer' },
      { title: 'Revisão de pastilhas de freio', category: 'brakes', intervalKm: 10000, intervalMonths: 12, triggerType: 'both' },
      { title: 'Troca de filtro de ar e vela', category: 'filters', intervalKm: 12000, intervalMonths: 12, triggerType: 'both' },
    ];
  }
  return [
    { title: 'Troca de óleo e filtro', category: 'oil', intervalKm: 10000, intervalMonths: 12, triggerType: 'both' },
    { title: 'Alinhamento e balanceamento', category: 'tires', intervalKm: 10000, intervalMonths: 6, triggerType: 'both' },
    { title: 'Revisão de freios', category: 'brakes', intervalKm: 20000, intervalMonths: 12, triggerType: 'both' },
    { title: 'Troca da correia dentada', category: 'belt', intervalKm: 50000, intervalMonths: 48, triggerType: 'both' },
  ];
}

// Validation limits synchronized verbatim with firebase-blueprint.json
export const FIELD_LIMITS = {
  vehicleName: 80,
  brand: 60,
  model: 80,
  plate: 12,
  color: 40,
  vehicleNotes: 500,
  station: 100,
  expenseTitle: 100,
  maintenanceTitle: 120,
  workshop: 100,
  maintenanceNotes: 600,
  taxTitle: 120,
  installment: 30,
  reminderTitle: 120,
  notes: 400,
  photoData: 180000,
  maintenanceOptionKey: 50,
  maintenanceOptionLabel: 60,
} as const;
