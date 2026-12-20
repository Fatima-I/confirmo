export const RASTER_IMAGE_TYPES: ReadonlySet<string> = new Set([
  'image/avif',
  'image/bmp',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
])

export type ImageError = 'not_image' | 'too_large' | 'failed'

export class ImagePrepareError extends Error {
  readonly code: ImageError

  constructor(code: ImageError) {
    super(code)
    this.name = 'ImagePrepareError'
    this.code = code
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new ImagePrepareError('failed'))
    image.src = src
  })
}

/**
 * Shrinks a shop logo to at most `maxSide` pixels on its longest side and returns a PNG or JPEG
 * data URL no longer than `maxLength` characters. PNG keeps transparency; JPEG is tried at
 * falling quality (on a paper background) when PNG is too big.
 */
export async function prepareLogo(file: File, maxSide = 256, maxLength = 100_000): Promise<string> {
  if (!RASTER_IMAGE_TYPES.has(file.type)) throw new ImagePrepareError('not_image')
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await loadImage(objectUrl)
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight, 1))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new ImagePrepareError('failed')

    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const png = canvas.toDataURL('image/png')
    if (png.startsWith('data:image/png') && png.length <= maxLength) return png

    context.fillStyle = '#F4EDDC'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.9, 0.8, 0.7, 0.55, 0.4]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality)
      if (jpeg.startsWith('data:image/jpeg') && jpeg.length <= maxLength) return jpeg
    }
    throw new ImagePrepareError('too_large')
  } catch (error) {
    throw error instanceof ImagePrepareError ? error : new ImagePrepareError('failed')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
