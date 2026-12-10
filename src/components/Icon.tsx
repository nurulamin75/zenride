import type { ServiceKind, VehicleType } from '../types'

const paths = {
  home: 'M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 18l-6-6 6-6',
  chevDown: 'M6 9l6 6 6-6',
  chevRight: 'M9 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3.5 2.5V17a1.5 1.5 0 0 0 3 0V8l-3-3',
  wrench:
    'M14.7 6.3a4 4 0 0 0-5.4 5l-6 6a1.4 1.4 0 0 0 2 2l6-6a4 4 0 0 0 5-5.4l-2.5 2.5-2.1-.5-.5-2.1z',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z',
  cloud: 'M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 8a4.5 4.5 0 0 1-.5 10z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  edit: 'M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4',
  gauge: 'M4.5 17a8.5 8.5 0 1 1 15 0 M12 13l4-5',
  car: 'M5 16h14M5 16v2.5M19 16v2.5M4 16v-4l2-5h12l2 5v4M4 12h16M7.5 14h.01M16.5 14h.01',
  bike: 'M5.5 17.5a3 3 0 1 0 0-.01zM18.5 17.5a3 3 0 1 0 0-.01zM5.5 17.5 9 10h5l4.5 7.5M14 10l-1.5-3H10M9 10l3.5 7.5',
  scooter:
    'M6 17.5a2.5 2.5 0 1 0 0-.01zM18 17.5a2.5 2.5 0 1 0 0-.01zM8.5 17.5h7M15.5 17.5 13 7h3M8.5 17.5c0-3 1.5-5 4.5-5.5',
  filter: 'M4 5h16l-6 7.5V19l-4 1.5v-8z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  calendar: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 3.5v4M16 3.5v4',
  pin: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  note: 'M6 4h9l4 4v12H6zM14 4v5h5M9 13h7M9 17h5',
  hash: 'M5 9h15M4 15h15M10 4 8 20M16 4l-2 16',
  tag: 'M3.5 12.5 11 5h8.5v8.5L12 21zM15.5 9.5h.01',
  menu: 'M6 10h12M6 14h12',
  palette: 'M12 21a9 9 0 1 1 9-9c0 2.5-2 3.5-4 3.5h-1.5a1.5 1.5 0 0 0-1 2.6c.6.6.3 2.9-2.5 2.9zM7.5 11h.01M10 7h.01M14.5 7h.01',
  ruler: 'M3 16.5 16.5 3l4.5 4.5L7.5 21zM7 12.5l2 2M10 9.5l2 2M13 6.5l2 2',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  odo: 'M3.5 16a8.5 8.5 0 1 1 17 0M12 16l3.5-5M7 16h.01M17 16h.01',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 22, stroke = 1.6 }: { name: IconName; size?: number; stroke?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export const vehicleIcon = (t: VehicleType): IconName => (t === 'car' ? 'car' : t === 'scooter' ? 'scooter' : 'bike')

export const serviceIcon = (k: ServiceKind): IconName =>
  k === 'engine_oil' || k === 'coolant' ? 'drop' : 'wrench'

/** The app mark: an odometer arc with a needle. */
export function Mark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="24" fill="var(--solid)" />
      <path d="M13.5 30.5a11 11 0 1 1 21 0" fill="none" stroke="var(--on-solid)" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 27 30.5 19.5" stroke="#E8521B" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="27" r="2.4" fill="var(--on-solid)" />
    </svg>
  )
}
