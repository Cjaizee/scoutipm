import sharp from 'sharp'
import { AppError } from '../middleware/errorHandler.js'

export async function validatePhoto(file) {
  try {
    const image = sharp(file.buffer, { limitInputPixels: 25000000, failOn: 'warning' })
    const { format, pages } = await image.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format) || file.mimetype !== `image/${format}` || pages > 1) {
      throw new Error('Invalid photo format')
    }
    await image.stats()
  } catch {
    throw new AppError(422, 'VALIDATION_ERROR', 'Use a valid, non-animated JPG, PNG or WebP photo up to 25 megapixels.')
  }
}
