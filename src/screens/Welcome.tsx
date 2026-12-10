import { Icon, Logo } from '../components/Icon'
import { googleConfigured } from '../lib/backup'
import { go } from '../lib/router'
import { useRestore } from './Settings'

export function Welcome() {
  const { fromDrive, fromFile, fileInput } = useRestore()
  return (
    <div className="welcome">
      {fileInput}
      <div style={{ marginTop: 28 }}>
        <Logo height={30} />
      </div>
      <h1 className="headline">
        Every <b>litre</b>,<br />
        every <b>kilometre</b>.
      </h1>
      <p className="lede">A quiet logbook for your bike, scooter or car.</p>

      <div className="welcome-cards" role="list">
        <div className="pcard lilac" role="listitem">
          <span className="bubble" aria-hidden="true">
            <Icon name="drop" size={20} />
          </span>
          Real mileage, even from partial fills
        </div>
        <div className="pcard sky" role="listitem">
          <span className="bubble" aria-hidden="true">
            <Icon name="wrench" size={20} />
          </span>
          Oil reminders by km or date
        </div>
        <div className="pcard rose" role="listitem">
          <span className="bubble" aria-hidden="true">
            <Icon name="cloud" size={20} />
          </span>
          Backed up to your own Drive
        </div>
      </div>

      <div className="welcome-actions">
        <button className="btn btn-primary btn-block" onClick={() => go('/vehicle/first')}>
          Add your first vehicle
        </button>
        {googleConfigured() && (
          <button className="btn btn-secondary btn-block" onClick={fromDrive}>
            Restore from Google Drive
          </button>
        )}
        <button className="btn btn-ghost btn-block" onClick={fromFile}>
          Import a backup file
        </button>
      </div>
    </div>
  )
}
