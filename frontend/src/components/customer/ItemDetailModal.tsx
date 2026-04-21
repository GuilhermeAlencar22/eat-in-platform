'use client'

import { useState } from 'react'
import Image from 'next/image'
import { X, Plus, Minus, Clock } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import type { MenuItem } from '@eatin/shared'
import { formatCurrency } from '@/lib/utils'
import { useCartStore } from '@/store/cart'
import { Button } from '../ui/Button'
import toast from 'react-hot-toast'

interface ItemDetailModalProps {
  item: { item: MenuItem; effectivePrice?: number } | MenuItem | null
  onClose: () => void
}

export function ItemDetailModal({ item: itemProp, onClose }: ItemDetailModalProps) {
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')
  const addItem = useCartStore((s) => s.addItem)

  if (!itemProp) return null

  const item = 'item' in itemProp ? itemProp.item : itemProp
  const effectivePrice = 'item' in itemProp ? itemProp.effectivePrice : undefined

  function handleAdd() {
    for (let i = 0; i < quantity; i++) {
      addItem(item!, notes, effectivePrice)
    }
    toast.success(`${item!.name} adicionado ao carrinho`)
    onClose()
    setQuantity(1)
    setNotes('')
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          onClick={onClose}
        />

        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden z-10 max-h-[90vh] flex flex-col"
        >
          {/* Image */}
          {item.image && (
            <div className="relative h-52 bg-gray-100 flex-shrink-0">
              <Image src={item.image} alt={item.name} fill className="object-cover" sizes="448px" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
            </div>
          )}

          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-md"
          >
            <X size={16} />
          </button>

          <div className="p-5 pb-2 flex-1 overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-xl font-bold text-gray-900 leading-tight">{item.name}</h2>
              <div className="flex flex-col items-end flex-shrink-0">
                <span className="text-xl font-bold text-brand-500">
                  {formatCurrency(effectivePrice ?? item.price)}
                </span>
                {effectivePrice != null && effectivePrice < item.price && (
                  <span className="text-sm text-gray-400 line-through">{formatCurrency(item.price)}</span>
                )}
              </div>
            </div>

            {item.preparationTime && (
              <div className="flex items-center gap-1.5 mt-2 text-sm text-gray-500">
                <Clock size={14} />
                <span>Preparo em ~{item.preparationTime} minutos</span>
              </div>
            )}

            {item.description && (
              <p className="text-gray-600 text-sm mt-3 leading-relaxed">{item.description}</p>
            )}

            {item.tags.length > 0 && (
              <div className="flex gap-2 mt-3 flex-wrap">
                {item.tags.map((tag) => (
                  <span key={tag} className="text-xs bg-brand-50 text-brand-600 px-3 py-1 rounded-full font-medium">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-5">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Observações
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: sem cebola, ponto bem passado..."
                rows={2}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800 placeholder-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400 focus:border-transparent transition-all"
              />
            </div>
          </div>

          <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 border-t border-gray-100 flex items-center gap-3 flex-shrink-0">
            <div className="flex items-center gap-3 bg-gray-100 rounded-xl p-1">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm hover:bg-gray-50 transition-colors"
              >
                <Minus size={14} />
              </button>
              <span className="w-6 text-center font-bold text-gray-900">{quantity}</span>
              <button
                onClick={() => setQuantity((q) => q + 1)}
                className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm hover:bg-gray-50 transition-colors"
              >
                <Plus size={14} />
              </button>
            </div>

            <Button onClick={handleAdd} className="flex-1" size="lg">
              Adicionar • {formatCurrency(item.price * quantity)}
            </Button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
