export type VehicleType = 'motorcycle' | 'scooter' | 'car'

/** What goes in the tank. CNG is bought by the cubic metre, everything else by volume. */
export type FuelType = 'petrol' | 'octane' | 'diesel' | 'cng' | 'lpg'

export interface Vehicle {
  id: string
  name: string
  type: VehicleType
  make?: string
  model?: string
  year?: number
  plate?: string
  /** Tank (or CNG cylinder) size, in the main fuel's unit. */
  tankCapacity?: number
  /** Main fuel. Missing on vehicles added before fuel types existed: treated as petrol. */
  fuelType?: FuelType
  /** Second fuel of a dual-fuel vehicle, such as a CNG-converted car that also takes petrol. */
  fuelType2?: FuelType
  startOdometer: number
  /** Engine oil change interval, in the user's distance unit. */
  oilIntervalDistance: number
  /** Engine oil change interval in months. 0 = ignore time. */
  oilIntervalMonths: number
  createdAt: number
  updatedAt?: number
}

export interface FuelLog {
  id: string
  vehicleId: string
  date: string // yyyy-mm-dd
  odometer: number
  volume: number
  pricePerUnit: number
  total: number
  /** Missing = the vehicle's main fuel (logs from before fuel types existed). */
  fuelType?: FuelType
  /** Tank filled to the brim. Mileage is computed between two full fills. */
  full: boolean
  station?: string
  note?: string
  /** Receipt or pump photo as a compressed JPEG data URL. */
  photo?: string
  createdAt: number
  /** Last edit time; the newer copy wins when two devices' data are merged. */
  updatedAt?: number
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
  photo?: string
  createdAt: number
  updatedAt?: number
}

export type ExpenseKind = 'parking' | 'toll' | 'wash' | 'fine' | 'accessory' | 'insurance' | 'tax' | 'other'

export interface ExpenseLog {
  id: string
  vehicleId: string
  date: string
  kind: ExpenseKind
  title?: string
  amount: number
  odometer?: number
  note?: string
  photo?: string
  createdAt: number
  updatedAt?: number
}

export type TripPurpose = 'work' | 'personal'

export interface Trip {
  id: string
  vehicleId: string
  date: string
  startOdometer: number
  endOdometer: number
  purpose: TripPurpose
  note?: string
  /**
   * Path recorded by GPS: an encoded polyline of (lat, lng, seconds since
   * startedAt) triples — Google's polyline algorithm with a third dimension.
   * See src/lib/geo.ts and ios-native/ZenRide/Model/Route.swift.
   */
  route?: string
  /** Recording start and end, ms since epoch. */
  startedAt?: number
  endedAt?: number
  /** Seconds spent moving (stops and pauses left out). */
  movingTime?: number
  /** Distance measured by GPS, in metres. */
  gpsDistance?: number
  /** Top speed, metres per second. */
  maxSpeed?: number
  createdAt: number
  updatedAt?: number
}

export type DocKind = 'licence' | 'registration' | 'insurance' | 'tax_token' | 'fitness' | 'other'

/** A paper the rider keeps on file. An attached file lives in Google Drive; only its details are stored here. */
export interface RideDocument {
  id: string
  kind: DocKind
  /** Empty for personal papers such as a driving licence. */
  vehicleId?: string
  title?: string
  number?: string
  expiresOn?: string // yyyy-mm-dd
  driveFileId?: string
  mimeType?: string
  createdAt: number
  updatedAt?: number
}

export type DistanceUnit = 'km' | 'mi'
export type VolumeUnit = 'L' | 'gal'
export type Theme = 'system' | 'light' | 'dark'
export type Language = 'en' | 'bn'
/** What the home card leads with. */
export type HomeFocus = 'odometer' | 'mileage' | 'month' | 'oil'
/** Which of the home card designs is on screen. */
export type HomeStyle = 'plate' | 'lilac' | 'sky' | 'rose' | 'sun' | 'arc' | 'poster' | 'overview' | 'rows' | 'ink'

export interface Settings {
  currency: string
  distanceUnit: DistanceUnit
  volumeUnit: VolumeUnit
  theme: Theme
  language: Language
  activeVehicleId?: string
  autoBackup: boolean
  notifications: boolean
  /** What the home card leads with. */
  homeFocus: HomeFocus
  /** Which home card design is on screen. */
  homeStyle: HomeStyle
}

export interface AppData {
  schema: 1
  vehicles: Vehicle[]
  fuel: FuelLog[]
  services: ServiceLog[]
  expenses: ExpenseLog[]
  trips: Trip[]
  docs: RideDocument[]
  /** Deleted record ID → deletion time, so a merge doesn't bring deleted entries back. */
  deleted: Record<string, number>
  settings: Settings
  updatedAt: number
}
