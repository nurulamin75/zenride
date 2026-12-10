/**
 * Turn a picked photo into a small JPEG data URL for the vehicle cover.
 * ~1200px wide at q0.72 keeps most photos around 100–200 KB, so they travel
 * fine inside the IndexedDB record and the Google Drive backup.
 */
export async function compressCover(file: File, maxW = 1200, quality = 0.72): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.')
  const bmp = await loadBitmap(file)
  const scale = Math.min(1, maxW / bmp.width)
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the photo.')
  ctx.drawImage(bmp, 0, 0, w, h)
  if ('close' in bmp) (bmp as ImageBitmap).close()
  return canvas.toDataURL('image/jpeg', quality)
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
    throw new Error("That photo format isn't supported. Try a JPEG or PNG.")
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
