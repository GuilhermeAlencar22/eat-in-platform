'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, X } from 'lucide-react'
import { api } from '@/lib/api'
import { useCustomerAuth } from '@/store/customerAuth'
import { Button } from '../ui/Button'
import toast from 'react-hot-toast'

interface ReviewModalProps {
  open: boolean
  orderId: string
  onClose: (rating?: number) => void
}

export function ReviewModal({ open, orderId, onClose }: ReviewModalProps) {
  const [rating, setRating] = useState(0)
  const [hovered, setHovered] = useState(0)
  const [comment, setComment] = useState('')
  const [loading, setLoading] = useState(false)
  const { token } = useCustomerAuth()

  async function handleSubmit() {
    if (rating === 0) { toast.error('Selecione uma nota'); return }
    setLoading(true)
    try {
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`

      await api.post('/reviews', {
        orderId,
        rating,
        comment: comment.trim() || undefined,
      }, { headers })

      toast.success('Avaliação enviada!')
      onClose(rating)
    } catch (err: any) {
      const msg = err?.response?.data?.error ?? 'Erro ao enviar avaliação'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const LABELS = ['', 'Ruim', 'Regular', 'Bom', 'Ótimo', 'Excelente']

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => onClose()}
          />
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 z-10"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">Como foi sua experiência?</h2>
              <button onClick={() => onClose()} className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
                <X size={15} />
              </button>
            </div>

            {/* Stars */}
            <div className="flex items-center justify-center gap-2 mb-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onMouseEnter={() => setHovered(star)}
                  onMouseLeave={() => setHovered(0)}
                  onClick={() => setRating(star)}
                  className="transition-transform active:scale-90"
                >
                  <Star
                    size={40}
                    className={`transition-colors ${
                      star <= (hovered || rating)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-gray-200'
                    }`}
                  />
                </button>
              ))}
            </div>

            <p className="text-center text-sm font-semibold text-gray-500 mb-5 h-5">
              {LABELS[hovered || rating]}
            </p>

            {/* Optional comment */}
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Comentário opcional..."
              maxLength={500}
              rows={3}
              className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-400 resize-none mb-4 transition-all"
            />

            <Button onClick={handleSubmit} loading={loading} className="w-full" size="lg">
              Enviar avaliação
            </Button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
