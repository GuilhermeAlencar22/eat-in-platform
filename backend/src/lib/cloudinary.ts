import { v2 as cloudinary } from 'cloudinary'
import { env, isCloudinaryConfigured } from '../config/env'

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  })
}

export { cloudinary, isCloudinaryConfigured }

export function extractPublicId(url: string): string | null {
  try {
    const match = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-z]+$/)
    return match ? match[1] : null
  } catch {
    return null
  }
}

export async function deleteFromCloudinary(url: string): Promise<void> {
  if (!isCloudinaryConfigured) return
  const publicId = extractPublicId(url)
  if (!publicId) return
  try {
    await cloudinary.uploader.destroy(publicId)
  } catch (err) {
    console.error('[Cloudinary] Failed to delete asset:', publicId, err)
  }
}
