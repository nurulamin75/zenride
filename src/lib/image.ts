import { t } from './i18n'

/**
 * Turn a picked photo into a small JPEG data URL for the vehicle cover.
 * ~1200px wide at q0.72 keeps most photos around 100–200 KB, so they travel
 * fine inside the IndexedDB record and the Google Drive backup.
 */
export async function compressCover(file: File, maxW = 1200, quality = 0.72): Promise<string> {
  return (await scaled(file, maxW)).toDataURL('image/jpeg', quality)
}

/** A receipt or pump photo: readable, yet small enough (~60 KB) to keep many inside the backup. */
export async function compressReceipt(file: File, maxSide = 1000, quality = 0.6): Promise<string> {
  return (await scaled(file, maxSide, true)).toDataURL('image/jpeg', quality)
}

/** A photo of a paper document: large enough to read the small print, small enough for a quick upload. */
export async function compressDocumentPhoto(file: File, maxSide = 2200, quality = 0.85): Promise<Blob> {
  const canvas = await scaled(file, maxSide, true)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('Could not process the photo.')))), 'image/jpeg', quality),
  )
}

async function scaled(file: File, max: number, longestSide = false) {
  if (!file.type.startsWith('image/')) throw new Error(t('Choose an image file.'))
  const bmp = await loadBitmap(file)
  const scale = Math.min(1, max / (longestSide ? Math.max(bmp.width, bmp.height) : bmp.width))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('Could not process the photo.'))
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  if ('close' in bmp) (bmp as ImageBitmap).close()
  return canvas
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  // createImageBitmap respects EXIF orientation in modern browsers.
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* fall through (e.g. HEIC on some browsers) */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error(t("That photo format isn't supported. Try a JPEG or PNG."))
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
