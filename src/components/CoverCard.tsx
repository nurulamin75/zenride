import { useRef, useState } from 'react'
import { num } from '../lib/format'
import { haptic } from '../lib/haptics'
import { compressCover } from '../lib/image'
import { saveVehicle } from '../lib/store'
import type { Vehicle } from '../types'
import { Icon, vehicleIcon } from './Icon'
import { Sheet, confirm, toast } from './ui'
import { t } from '../lib/i18n'

/**
 * Rounded cover photo for the active vehicle, with the odometer on a glass plate.
 * Without a photo it shows a pastel card with the vehicle glyph and an "Add cover photo" button.
 */
export function CoverCard({ v, odometer, unit }: { v: Vehicle; odometer: number; unit: string }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState(false)
  const [busy, setBusy] = useState(false)

  const pick = () => {
    setMenu(false)
    fileRef.current?.click()
  }

  const onFile = async (file?: File) => {
    if (!file) return
    setBusy(true)
    try {
      const cover = await compressCover(file)
      saveVehicle({ ...v, cover })
      toast(t('Cover photo updated'))
    } catch (e) {
      toast((e as Error).message, false)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setMenu(false)
    if (await confirm({ title: t('Remove cover photo?'), confirm: t('Remove'), danger: true })) {
      saveVehicle({ ...v, cover: undefined })
      toast(t('Cover photo removed'))
    }
  }

  return (
    <section className={`cover${v.cover ? '' : ' empty'}`} aria-labelledby={`cover-${v.id}`}>
      {v.cover ? (
        <img className="cover-img" src={v.cover} alt={t('Cover photo of {name}', { name: v.name })} />
      ) : (
        <div className="cover-glyph" aria-hidden="true">
          <Icon name={vehicleIcon(v.type)} size={120} stroke={1.1} />
        </div>
      )}

      {v.cover ? (
        <button
          className="circle-btn cover-cam"
          aria-label={t('Change cover photo')}
          aria-haspopup="dialog"
          onClick={() => {
            haptic.tap()
            setMenu(true)
          }}
          disabled={busy}
        >
          <Icon name="camera" size={22} />
        </button>
      ) : (
        <button className="pill-btn cover-cam" onClick={pick} disabled={busy}>
          <Icon name="photoPlus" size={20} /> {busy ? t('Adding…') : t('Add cover photo')}
        </button>
      )}

      <div className="cover-plate">
        <h2 className="k" id={`cover-${v.id}`}>
          {t('Odometer')}
        </h2>
        <div className="v">
          {num(odometer)}
          <small>{unit}</small>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          onFile(f)
        }}
      />

      <Sheet open={menu} onClose={() => setMenu(false)} label={t('Cover photo')}>
        <h2 className="sheet-title">{t('Cover photo')}</h2>
        <div className="sheet-actions">
          <button className="btn btn-primary btn-block" onClick={pick}>
            <Icon name="photo" size={20} /> {t('Choose a new photo')}
          </button>
          <button className="btn btn-secondary btn-block" onClick={remove} style={{ color: 'var(--ios-red)' }}>
            <Icon name="photoX" size={20} /> {t('Remove photo')}
          </button>
          <button className="btn btn-ghost btn-block" onClick={() => setMenu(false)}>
            {t('Cancel')}
          </button>
        </div>
      </Sheet>
    </section>
  )
}
