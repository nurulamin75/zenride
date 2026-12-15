import { useEffect, useRef, useState } from 'react'
import { Icon, docIcon } from '../components/Icon'
import { FormFooter, RowField, RowSelect, TopBar, confirm, toast } from '../components/ui'
import { TabHeader, useActiveVehicle } from '../components/VehiclePicker'
import { useSync, withDrive } from '../lib/backup'
import { downloadBlob, trashFile, uploadDocument } from '../lib/drive'
import { DOC_KINDS, daysBetween, docLabel, fmtDate, relDays, today, translated } from '../lib/format'
import { t } from '../lib/i18n'
import { compressDocumentPhoto } from '../lib/image'
import { back, go, query } from '../lib/router'
import { deleteDoc, saveDoc, uid, useStore } from '../lib/store'
import type { DocKind, RideDocument, Vehicle } from '../types'
import { Missing } from './FuelForm'

const PDF = 'application/pdf'
// Drive's single-request upload tops out at 5 MB; photos are compressed well below that.
const MAX_PDF_BYTES = 5 * 1024 * 1024
const SOON_DAYS = 30

export function expiry(doc: RideDocument) {
  if (!doc.expiresOn) return null
  const days = daysBetween(today(), doc.expiresOn)
  if (days < 0) return { text: t('Expired'), due: true }
  if (days <= SOON_DAYS) return { text: t('Expires {when}', { when: relDays(days) }), due: true }
  return { text: t('Till {d}', { d: fmtDate(doc.expiresOn, true) }), due: false }
}

export function DocRow({ doc, vehicles }: { doc: RideDocument; vehicles: Vehicle[] }) {
  const exp = expiry(doc)
  const vehicle = vehicles.find((v) => v.id === doc.vehicleId)
  return (
    <button className="choice doc-row" onClick={() => go(`/document/${doc.id}`)}>
      <span className="rf-icon">
        <Icon name={docIcon(doc.kind)} size={22} />
      </span>
      <span className="grow">
        <div className="t">{doc.title || docLabel(doc.kind)}</div>
        <div className="s">
          {[doc.title && docLabel(doc.kind), vehicle?.name, doc.number, exp && !exp.due && exp.text].filter(Boolean).join(' · ')}
        </div>
      </span>
      {exp?.due && <span className="tag due">{exp.text}</span>}
      <Icon name="chevRight" size={18} />
    </button>
  )
}

const DOC_TONE: Record<DocKind, string> = {
  licence: 'lilac',
  registration: 'sky',
  insurance: 'rose',
  tax_token: 'sun',
  fitness: 'sky',
  other: 'plain',
}

/** Files tab: one pastel card per document, like a card in a wallet. */
function DocCard({ doc, vehicles }: { doc: RideDocument; vehicles: Vehicle[] }) {
  const exp = expiry(doc)
  const vehicle = vehicles.find((v) => v.id === doc.vehicleId)
  const days = doc.expiresOn ? daysBetween(today(), doc.expiresOn) : null
  const state = days == null ? 'none' : days < 0 ? 'expired' : exp?.due ? 'soon' : 'ok'
  const status =
    state === 'none'
      ? t('No expiry date')
      : state === 'expired'
        ? t('Expired {when}', { when: relDays(days!) })
        : state === 'soon'
          ? (exp?.text ?? '')
          : t('Valid till {d}', { d: fmtDate(doc.expiresOn!, true) })
  return (
    <button className={`doc-card ${DOC_TONE[doc.kind] ?? 'plain'}`} onClick={() => go(`/document/${doc.id}`)}>
      <span className="doc-card-top">
        <span className="bubble" aria-hidden="true">
          <Icon name={docIcon(doc.kind)} size={22} />
        </span>
        <span className="doc-card-name">
          <span className="t">{doc.title || docLabel(doc.kind)}</span>
          <span className="s">{[doc.title && docLabel(doc.kind), vehicle?.name ?? t('Personal')].filter(Boolean).join(' · ')}</span>
        </span>
        <Icon name="chevRight" size={18} />
      </span>
      {doc.number && <span className="doc-card-number">{doc.number}</span>}
      <span className="doc-card-foot">
        <span className={`doc-status ${state}`}>
          <Icon name={state === 'ok' ? 'check' : state === 'none' ? 'calendar' : 'alert'} size={15} stroke={2.2} />
          {status}
        </span>
        {doc.driveFileId && (
          <span className="doc-attach">
            <Icon name="clip" size={15} />
            {doc.mimeType === PDF ? 'PDF' : t('Photo')}
          </span>
        )}
      </span>
    </button>
  )
}

export function Documents() {
  const docs = useStore((d) => d.docs)
  const vehicles = useStore((d) => d.vehicles)
  const sync = useSync()
  const groups = [
    { key: 'personal', label: t('Personal'), items: docs.filter((x) => !x.vehicleId) },
    ...vehicles.map((v) => ({ key: v.id, label: v.name, items: docs.filter((x) => x.vehicleId === v.id) })),
  ].filter((g) => g.items.length > 0)

  return (
    <div className="screen">
      <TabHeader title={t('Files')} />
      <h1 className="headline">
        <b>{t('Files')}</b>
      </h1>
      {groups.length === 0 ? (
        <div className="empty" style={{ marginTop: 18 }}>
          <div className="empty-title">{t('No documents yet')}</div>
          {t('Add your driving licence, registration, insurance or tax token. ZenRide reminds you before they expire.')}
          <div style={{ marginTop: 16 }}>
            <button className="btn btn-primary" onClick={() => go('/document/new')}>
              {t('Add document')}
            </button>
          </div>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="section" style={{ marginTop: 22 }}>
            <h2 className="group-label">{g.label}</h2>
            <div className="doc-cards">
              {g.items.map((doc) => (
                <DocCard key={doc.id} doc={doc} vehicles={vehicles} />
              ))}
            </div>
          </section>
        ))
      )}
      {!sync.connected && (
        <p className="field-help" style={{ marginTop: 18, textAlign: 'center' }}>
          {t('Connect Google Drive in Settings to attach photos and PDFs.')}
        </p>
      )}
    </div>
  )
}

export function DocumentForm({ id }: { id?: string }) {
  const data = useStore((d) => d)
  const active = useActiveVehicle()
  const sync = useSync()
  const existing = id ? data.docs.find((x) => x.id === id) : undefined
  const fileRef = useRef<HTMLInputElement>(null)

  const initialKind = (query().get('kind') as DocKind | null) ?? 'licence'
  const [kind, setKind] = useState<DocKind>(existing?.kind ?? initialKind)
  const [vehicleId, setVehicleId] = useState(existing ? (existing.vehicleId ?? '') : initialKind === 'licence' ? '' : (active?.id ?? ''))
  const [title, setTitle] = useState(existing?.title ?? '')
  const [number, setNumber] = useState(existing?.number ?? '')
  const [expiresOn, setExpiresOn] = useState(existing?.expiresOn ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const isPdf = file ? file.type === PDF : existing?.mimeType === PDF
  const existingFileId = existing?.driveFileId
  const existingIsImage = Boolean(existing?.mimeType?.startsWith('image/'))

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  // Without a live session this stays quiet; the "Show" button signs in on tap instead.
  useEffect(() => {
    if (!existingFileId || !existingIsImage) return
    withDrive((tk) => downloadBlob(tk, existingFileId), false)
      .then((b) => b && setPreview((cur) => cur ?? URL.createObjectURL(b)))
      .catch(() => {})
  }, [existingFileId, existingIsImage])

  const loadPreview = async () => {
    if (!existingFileId) return
    try {
      const b = await withDrive((tk) => downloadBlob(tk, existingFileId))
      if (b) setPreview(URL.createObjectURL(b))
    } catch (e) {
      toast((e as Error).message, false)
    }
  }

  const onKind = (k: DocKind) => {
    setKind(k)
    if (!existing) setVehicleId(k === 'licence' ? '' : (active?.id ?? ''))
  }

  const onFile = (f?: File) => {
    if (!f) return
    if (f.type !== PDF && !f.type.startsWith('image/')) return toast(t('Choose a photo or a PDF.'), false)
    if (f.type === PDF && f.size > MAX_PDF_BYTES) return toast(t('That PDF is over 5 MB. Try a photo of the page instead.'), false)
    setFile(f)
    setPreview(f.type === PDF ? undefined : URL.createObjectURL(f))
  }

  const driveName = (ext: string) => {
    const vehicle = data.vehicles.find((v) => v.id === vehicleId)
    return `${[docLabel(kind), title.trim(), vehicle?.name].filter(Boolean).join(' - ')}.${ext}`
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      let upload: { driveFileId: string; mimeType: string } | undefined
      if (file) {
        const blob = file.type === PDF ? file : await compressDocumentPhoto(file)
        const driveFileId = await withDrive((tk) => uploadDocument(tk, blob, driveName(blob.type === PDF ? 'pdf' : 'jpg')))
        if (!driveFileId) return
        upload = { driveFileId, mimeType: blob.type }
        if (existingFileId) await withDrive((tk) => trashFile(tk, existingFileId)).catch(() => {})
      }
      saveDoc({
        id: existing?.id ?? uid(),
        kind,
        vehicleId: vehicleId || undefined,
        title: title.trim() || undefined,
        number: number.trim() || undefined,
        expiresOn: expiresOn || undefined,
        driveFileId: upload?.driveFileId ?? existingFileId,
        mimeType: upload?.mimeType ?? existing?.mimeType,
        createdAt,
      })
      toast(upload ? t('Saved to Google Drive') : existing ? t('Document updated') : t('Document saved'))
      back('/documents')
    } catch (err) {
      toast((err as Error).message, false)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!existing) return
    const ok = await confirm({
      title: t('Delete this document?'),
      text: existingFileId ? t('The file moves to the trash in your Google Drive.') : t('This cannot be undone.'),
      confirm: t('Delete'),
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      if (existingFileId) await withDrive((tk) => trashFile(tk, existingFileId))
      deleteDoc(existing.id)
      toast(t('Document deleted'))
      back('/documents')
    } catch (err) {
      toast((err as Error).message, false)
    } finally {
      setBusy(false)
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? docLabel(existing.kind) : t('New document')} />
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: 18 }}>
        {sync.connected ? (
          <div className={`doc-file${preview ? '' : ' empty'}`}>
            {preview ? (
              <img src={preview} alt={t('{kind} preview', { kind: docLabel(kind) })} />
            ) : (
              <div className="doc-file-glyph" aria-hidden="true">
                <Icon name={isPdf ? 'doc' : docIcon(kind)} size={72} stroke={1.2} />
                {isPdf && <span>{file ? file.name : t('PDF in Google Drive')}</span>}
              </div>
            )}
            <div className="doc-file-actions">
              <button type="button" className="pill-btn" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Icon name="photoPlus" size={20} /> {file || existingFileId ? t('Replace file') : t('Add photo or PDF')}
              </button>
              {existingIsImage && !preview && !file && (
                <button type="button" className="pill-btn" onClick={loadPreview} disabled={busy}>
                  <Icon name="photo" size={20} /> {t('Show')}
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                onFile(f)
              }}
            />
          </div>
        ) : (
          <p className="field-help">{t('Connect Google Drive in Settings to attach a photo or PDF. The expiry reminder works without it.')}</p>
        )}
        {existingFileId && (
          <button
            type="button"
            className="btn btn-secondary btn-block"
            style={{ marginTop: 10 }}
            onClick={() => window.open(`https://drive.google.com/file/d/${existingFileId}/view`, '_blank')}
          >
            <Icon name="external" size={19} /> {t('Open in Google Drive')}
          </button>
        )}

        <div className="form-group-label">{t('Details')}</div>
        <RowSelect icon={docIcon(kind)} label={t('Type')} value={kind} onChange={onKind} options={translated(DOC_KINDS)} />
        <RowSelect
          icon="bike"
          label={t('Belongs to')}
          value={vehicleId}
          onChange={setVehicleId}
          options={[{ value: '', label: t('Me (personal)') }, ...data.vehicles.map((v) => ({ value: v.id, label: v.name }))]}
        />
        <RowField icon="tag" label={t('Title')} hint={t('Optional')} value={title} onChange={setTitle} placeholder={kind === 'other' ? t('Route permit') : ''} />
        <RowField icon="hash" label={t('Number')} hint={t('Optional')} value={number} onChange={setNumber} placeholder="—" />
        <RowField icon="calendar" label={t('Expires on')} hint={t('Optional')} type="date" value={expiresOn} onChange={setExpiresOn} />
        {sync.connected && <p className="field-help">{t('Files are saved in your Google Drive, in ZenRide/Documents. Only ZenRide and you can see them there.')}</p>}

        <FormFooter
          editing={Boolean(existing)}
          onDelete={remove}
          busy={busy}
          saveLabel={busy ? t('Saving…') : file ? t('Save to Drive') : undefined}
        />
      </form>
    </div>
  )
}
