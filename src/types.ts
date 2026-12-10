export type VehicleType = 'motorcycle' | 'scooter' | 'car'

export interface Vehicle {
  id: string
  name: string
  type: VehicleType
  make?: string
  model?: string
  year?: number
  plate?: string
  tankCapacity?: number
  startOdometer: number
  /** Engine oil change interval, in the user's distance unit. */
  oilIntervalDistance: number
  /** Engine oil change interval in months. 0 = ignore time. */
  oilIntervalMonths: number
  /** Cover photo as a compressed JPEG data URL (kept small so it fits in backups). */
  cover?: string
  createdAt: number
}

export interface FuelLog {
  id: string
  vehicleId: string
  date: string // yyyy-mm-dd
  odometer: number
  volume: number
  pricePerUnit: number
  total: number
  /** Tank filled to the brim. Mileage is computed between two full fills. */
  full: boolean
  station?: string
  note?: string
  createdAt: number
}

export type ServiceKind =
  | 'engine_oil'
  | 'oil_filter'
  | 'air_filter'
  | 'chain'
  | 'brakes'
  | 'tyres'
  | 'battery'
  | 'spark_plug'
  | 'coolant'
  | 'general'
  | 'repair'
  | 'other'

export interface ServiceLog {
  id: string
  vehicleId: string
  date: string
  odometer: number
  kind: ServiceKind
  title?: string
  cost: number
  nextDueDistance?: number // absolute odometer reading
  nextDueDate?: string
  note?: string
  createdAt: number
}

export type DistanceUnit = 'km' | 'mi'
export type VolumeUnit = 'L' | 'gal'
export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  currency: string
  distanceUnit: DistanceUnit
  volumeUnit: VolumeUnit
  theme: Theme
  activeVehicleId?: string
  autoBackup: boolean
}

export interface AppData {
  schema: 1
  vehicles: Vehicle[]
  fuel: FuelLog[]
  services: ServiceLog[]
  settings: Settings
  updatedAt: number
}
