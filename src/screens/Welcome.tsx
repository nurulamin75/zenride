import { Icon, Logo } from '../components/Icon'
import { googleConfigured } from '../lib/backup'
import { go } from '../lib/router'
import { useRestore } from './Settings'
import { t } from '../lib/i18n'

export function Welcome() {
  const { fromDrive, fromFile, fileInput } = useRestore()
  return (
    <div className="welcome">
      {fileInput}
      <div style={{ marginTop: 28 }}>
        <Logo height={30} />
      </div>
      <h1 className="headline">
        {t('Every')} <b>{t('litre')}</b>,<br />
        {t('every')} <b>{t('kilometre')}</b>.
      </h1>
      <p className="lede">{t('A quiet logbook for your bike, scooter or car.')}</p>

      <div className="welcome-cards" role="list">
        <div className="pcard lilac" role="listitem">
          <span className="bubble" aria-hidden="true">
            <Icon name="drop" size={20} />
          </span>
          {t('Real mileage, even from partial fills')}
        </div>
        <div className="pcard sky" role="listitem">
          <span className="bubble" aria-hidden="true">
            <Icon name="wrench" size={20} />
          </span>
          {t('Oil reminders by km or date')}
        </div>
        <div className="pcard rose" role="listitem">
          <span className="bubble" aria-hidden="true">
            <Icon name="cloud" size={20} />
          </span>
          {t('Backed up to your own Drive')}
        </div>
      </div>

      <div className="welcome-actions">
        <button className="btn btn-primary btn-block" onClick={() => go('/vehicle/first')}>
          {t('Add your first vehicle')}
        </button>
        {googleConfigured() && (
          <button className="btn btn-secondary btn-block" onClick={fromDrive}>
            {t('Restore from Google Drive')}
          </button>
        )}
        <button className="btn btn-ghost btn-block" onClick={fromFile}>
          {t('Import a backup file')}
        </button>
      </div>
    </div>
  )
}
