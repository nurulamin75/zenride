import {
  IconAlertTriangle,
  IconCalendar,
  IconCar,
  IconChartBar,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconCloud,
  IconCloudCheck,
  IconCloudOff,
  IconCloudUpload,
  IconCloudX,
  IconDownload,
  IconDroplet,
  IconFilter,
  IconGasStation,
  IconGauge,
  IconHash,
  IconHome,
  IconHomeFilled,
  IconListDetailsFilled,
  IconChartPie,
  IconChartPieFilled,
  IconSettingsFilled,
  IconCamera,
  IconPhotoPlus,
  IconPhotoX,
  IconPhoto,
  IconInfoCircle,
  IconListDetails,
  IconLogout,
  IconMapPin,
  IconMenu2,
  IconMotorbike,
  IconNotes,
  IconPalette,
  IconPencil,
  IconPlus,
  IconRoad,
  IconRuler2,
  IconScooter,
  IconSettings,
  IconShieldLock,
  IconSun,
  IconTag,
  IconTool,
  IconTrash,
  IconUpload,
  IconWorld,
  IconX,
  type Icon as TablerIcon,
} from '@tabler/icons-react'
import type { ServiceKind, VehicleType } from '../types'

// Every icon in the app comes from Tabler Icons (outline set): https://tabler.io/icons
const icons = {
  home: IconHome,
  list: IconListDetails,
  chart: IconChartBar,
  settings: IconSettings,
  plus: IconPlus,
  back: IconChevronLeft,
  chevDown: IconChevronDown,
  chevRight: IconChevronRight,
  check: IconCheck,
  close: IconX,
  trash: IconTrash,
  fuel: IconGasStation,
  wrench: IconTool,
  drop: IconDroplet,
  cloud: IconCloud,
  cloudCheck: IconCloudCheck,
  cloudUpload: IconCloudUpload,
  cloudOff: IconCloudOff,
  cloudX: IconCloudX,
  download: IconDownload,
  upload: IconUpload,
  edit: IconPencil,
  gauge: IconRoad,
  odo: IconGauge,
  car: IconCar,
  bike: IconMotorbike,
  scooter: IconScooter,
  filter: IconFilter,
  sun: IconSun,
  info: IconInfoCircle,
  calendar: IconCalendar,
  pin: IconMapPin,
  note: IconNotes,
  hash: IconHash,
  tag: IconTag,
  menu: IconMenu2,
  palette: IconPalette,
  ruler: IconRuler2,
  clock: IconClock,
  logout: IconLogout,
  world: IconWorld,
  shield: IconShieldLock,
  alert: IconAlertTriangle,
  homeFilled: IconHomeFilled,
  listFilled: IconListDetailsFilled,
  pie: IconChartPie,
  pieFilled: IconChartPieFilled,
  settingsFilled: IconSettingsFilled,
  camera: IconCamera,
  photo: IconPhoto,
  photoPlus: IconPhotoPlus,
  photoX: IconPhotoX,
} satisfies Record<string, TablerIcon>

export type IconName = keyof typeof icons

/** Decorative by default (hidden from screen readers); pass `label` when the icon is the only content. */
export function Icon({ name, size = 22, stroke = 1.75, label }: { name: IconName; size?: number; stroke?: number; label?: string }) {
  const C = icons[name]
  return <C size={size} stroke={stroke} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} focusable={false} />
}

export const vehicleIcon = (t: VehicleType): IconName => (t === 'car' ? 'car' : t === 'scooter' ? 'scooter' : 'bike')

export const serviceIcon = (k: ServiceKind): IconName => (k === 'engine_oil' || k === 'coolant' ? 'drop' : 'wrench')

/** The app mark: an odometer arc with a needle (brand logo, not an icon). */
export function Mark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="24" fill="var(--solid)" />
      <path d="M13.5 30.5a11 11 0 1 1 21 0" fill="none" stroke="var(--on-solid)" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 27 30.5 19.5" stroke="#E8521B" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="27" r="2.4" fill="var(--on-solid)" />
    </svg>
  )
}
