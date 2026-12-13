// Minimal Google Drive v3 client over fetch. No SDK needed.
import { markConsentNeeded } from './google-auth'
import { t } from './i18n'

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
export const FOLDER_NAME = 'ZenRide'
export const FILE_NAME = 'zenride-backup.json'
export const DOCS_FOLDER_NAME = 'Documents'

export class DriveAuthError extends Error {}
export class DriveNotFoundError extends Error {}

async function call(token: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) } })
  if (r.status === 401 || r.status === 403) {
    const body = await r.text().catch(() => '')
    if (/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i.test(body)) {
      throw new Error(t('Google Drive API is turned off for this app. Enable it in Google Cloud Console.'))
    }
    if (/insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(body)) {
      markConsentNeeded()
      throw new DriveAuthError(t("Drive access wasn't allowed. Tap Connect again and tick the Google Drive box on Google's screen."))
    }
    throw new DriveAuthError(t('Google session expired. Sign in again.'))
  }
  if (r.status === 404) throw new DriveNotFoundError(t('That file is no longer in your Google Drive.'))
  if (!r.ok) throw new Error(t('Drive error {n}', { n: r.status }))
  return r
}

async function findOne(token: string, q: string) {
  const r = await call(token, `${API}/files?${new URLSearchParams({ q, fields: 'files(id,name,modifiedTime,size)', spaces: 'drive', pageSize: '1' })}`)
  const j = (await r.json()) as { files: { id: string; name: string; modifiedTime: string; size?: string }[] }
  return j.files[0] ?? null
}

async function ensureFolder(token: string, name: string, parent?: string) {
  const existing = await findOne(
    token,
    `name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parent ? ` and '${parent}' in parents` : ''}`,
  )
  if (existing) return existing.id
  const r = await call(token, `${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? { parents: [parent] } : {}) }),
  })
  return ((await r.json()) as { id: string }).id
}

async function createFile(token: string, meta: { name: string; parents: string[] }, content: Blob | string, type: string) {
  const boundary = 'zenride' + Math.random().toString(36).slice(2)
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ ...meta, mimeType: type })}`,
    `\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n`,
    content,
    `\r\n--${boundary}--`,
  ])
  const r = await call(token, `${UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
  return (await r.json()) as RemoteInfo
}

export interface RemoteInfo {
  id: string
  modifiedTime: string
}

export async function findBackup(token: string): Promise<RemoteInfo | null> {
  const f = await findOne(token, `name='${FILE_NAME}' and trashed=false`)
  return f ? { id: f.id, modifiedTime: f.modifiedTime } : null
}

export async function upload(token: string, json: string, knownId?: string): Promise<RemoteInfo> {
  let id = knownId
  if (!id) id = (await findBackup(token))?.id
  if (id) {
    try {
      const r = await call(token, `${UPLOAD}/files/${id}?uploadType=media&fields=id,modifiedTime`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: json,
      })
      return (await r.json()) as RemoteInfo
    } catch (e) {
      if (e instanceof DriveAuthError) throw e
      // File was probably deleted by the user. Fall through and create a fresh one.
    }
  }
  const folder = await ensureFolder(token, FOLDER_NAME)
  return createFile(token, { name: FILE_NAME, parents: [folder] }, json, 'application/json')
}

export async function download(token: string, id: string): Promise<unknown> {
  const r = await call(token, `${API}/files/${id}?alt=media`)
  return r.json()
}

/** Saves a document into ZenRide/Documents and returns its Drive file ID. */
export async function uploadDocument(token: string, file: Blob, name: string) {
  const root = await ensureFolder(token, FOLDER_NAME)
  const folder = await ensureFolder(token, DOCS_FOLDER_NAME, root)
  return (await createFile(token, { name, parents: [folder] }, file, file.type)).id
}

export async function downloadBlob(token: string, id: string) {
  const r = await call(token, `${API}/files/${id}?alt=media`)
  return r.blob()
}

export async function trashFile(token: string, id: string) {
  try {
    await call(token, `${API}/files/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    })
  } catch (e) {
    if (!(e instanceof DriveNotFoundError)) throw e
  }
}
