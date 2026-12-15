import {
  IconAdjustmentsHorizontal,
  IconAlertTriangle,
  IconPaperclip,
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
  IconExternalLink,
  IconFileCertificate,
  IconFileText,
  IconFiles,
  IconFilesFilled,
  IconGasStation,
  IconId,
  IconLicense,
  IconShieldCheck,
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
  IconPhoto,
  IconInfoCircle,
  IconListDetails,
  IconLogout,
  IconMail,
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
  IconBell,
  IconChartLine,
  IconFlag,
  IconHelmet,
  IconLanguage,
  IconParking,
  IconReceipt,
  IconRoute,
  IconShare,
  IconTable,
  IconTrendingDown,
  IconBucketDroplet,
  IconMap2,
  IconCurrentLocation,
  IconPlayerPlayFilled,
  IconPlayerPauseFilled,
  IconPlayerStopFilled,
  IconStopwatch,
  IconBrandSpeedtest,
  type Icon as TablerIcon,
} from '@tabler/icons-react'
import type { DocKind, ExpenseKind, ServiceKind, VehicleType } from '../types'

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
  mail: IconMail,
  world: IconWorld,
  shield: IconShieldLock,
  alert: IconAlertTriangle,
  clip: IconPaperclip,
  homeFilled: IconHomeFilled,
  listFilled: IconListDetailsFilled,
  pie: IconChartPie,
  pieFilled: IconChartPieFilled,
  settingsFilled: IconSettingsFilled,
  camera: IconCamera,
  photo: IconPhoto,
  photoPlus: IconPhotoPlus,
  docs: IconFiles,
  docsFilled: IconFilesFilled,
  doc: IconFileText,
  idCard: IconId,
  license: IconLicense,
  certificate: IconFileCertificate,
  shieldCheck: IconShieldCheck,
  external: IconExternalLink,
  bell: IconBell,
  chartLine: IconChartLine,
  flag: IconFlag,
  helmet: IconHelmet,
  language: IconLanguage,
  parking: IconParking,
  receipt: IconReceipt,
  route: IconRoute,
  share: IconShare,
  table: IconTable,
  trendDown: IconTrendingDown,
  tune: IconAdjustmentsHorizontal,
  wash: IconBucketDroplet,
  map: IconMap2,
  gps: IconCurrentLocation,
  play: IconPlayerPlayFilled,
  pause: IconPlayerPauseFilled,
  stop: IconPlayerStopFilled,
  stopwatch: IconStopwatch,
  speed: IconBrandSpeedtest,
} satisfies Record<string, TablerIcon>

export type IconName = keyof typeof icons

const DOC_ICONS: Record<DocKind, IconName> = {
  licence: 'idCard',
  registration: 'license',
  insurance: 'shieldCheck',
  tax_token: 'tag',
  fitness: 'certificate',
  other: 'doc',
}

export const docIcon = (k: DocKind) => DOC_ICONS[k]

const EXPENSE_ICONS: Record<ExpenseKind, IconName> = {
  parking: 'parking',
  toll: 'route',
  wash: 'wash',
  fine: 'alert',
  accessory: 'helmet',
  insurance: 'shieldCheck',
  tax: 'certificate',
  other: 'receipt',
}

export const expenseIcon = (k: ExpenseKind) => EXPENSE_ICONS[k]

/** Decorative by default (hidden from screen readers); pass `label` when the icon is the only content. */
export function Icon({ name, size = 22, stroke = 1.75, label }: { name: IconName; size?: number; stroke?: number; label?: string }) {
  const C = icons[name]
  return <C size={size} stroke={stroke} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} focusable={false} />
}

export const vehicleIcon = (t: VehicleType): IconName => (t === 'car' ? 'car' : t === 'scooter' ? 'scooter' : 'bike')

export const serviceIcon = (k: ServiceKind): IconName => (k === 'engine_oil' || k === 'coolant' ? 'drop' : 'wrench')

/** Brand mark (public/mark.svg). Decorative: the app name is always next to it or in the page. */
export function Mark({ size = 44 }: { size?: number }) {
  return <img className="brand-mark" src="/mark.svg" width={size} height={size} alt="" aria-hidden="true" />
}

/** "ZENRIDE" wordmark (public/logo.svg), swapped for a light-text version in dark mode. */
export function Logo({ height = 22 }: { height?: number }) {
  const width = Math.round((height * 133) / 22)
  return (
    <span className="brand-logo" role="img" aria-label="ZenRide">
      <img className="logo-on-light" src="/logo.svg" width={width} height={height} alt="" />
      <img className="logo-on-dark" src="/logo-dark.svg" width={width} height={height} alt="" />
    </span>
  )
}
