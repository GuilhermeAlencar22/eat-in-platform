import { Router } from 'express'
import multer from 'multer'
import { requireAuth } from '../middleware/auth'
import { cloudinary, isCloudinaryConfigured } from '../lib/cloudinary'

const router = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true)
    else cb(new Error('Apenas imagens são permitidas'))
  },
})

router.post('/', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    if (!isCloudinaryConfigured) {
      return res.status(503).json({ error: 'Cloudinary não configurado — uploads indisponíveis' })
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado' })
    }

    const result = await new Promise<{ secure_url: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'eatin', resource_type: 'image' },
        (error, result) => {
          if (error || !result) return reject(error ?? new Error('Upload falhou'))
          resolve(result)
        },
      )
      stream.end(req.file!.buffer)
    })

    return res.json({ url: result.secure_url })
  } catch (err) {
    next(err)
  }
})

export default router
