'use client'

import Image from 'next/image'
import { Plus, Clock } from 'lucide-react'
import { motion } from 'framer-motion'
import type { MenuItem } from '@eatin/shared'
import { formatCurrency } from '@/lib/utils'
import { useCartStore } from '@/store/cart'

interface MenuItemCardProps {
  item: MenuItem
  onSelect: (item: MenuItem) => void
  discountedPrice?: number | null
  promoPrice?: number | null
  promoBadge?: string | null
}

export function MenuItemCard({ item, onSelect, discountedPrice, promoPrice, promoBadge }: MenuItemCardProps) {
  const addItem = useCartStore((s) => s.addItem)
  const effectivePrice = discountedPrice ?? promoPrice ?? null
  const displayPrice = effectivePrice ?? item.price
  const originalPrice = effectivePrice != null ? item.price : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      className="flex gap-3 bg-white rounded-2xl p-3 shadow-sm border border-gray-100 cursor-pointer hover:border-brand-200 hover:shadow-md transition-all duration-200"
      onClick={() => onSelect(item)}
    >
      {item.image && (
        <div className="relative w-24 h-24 flex-shrink-0 rounded-xl overflow-hidden bg-gray-100">
          <Image
            src={item.image}
            alt={item.name}
            fill
            className="object-cover"
            sizes="96px"
          />
        </div>
      )}

      <div className="flex-1 min-w-0 py-0.5">
        <h3 className="font-semibold text-gray-900 text-sm leading-tight line-clamp-2">{item.name}</h3>

        {item.description && (
          <p className="text-gray-500 text-xs mt-1 line-clamp-2 leading-relaxed">{item.description}</p>
        )}

        <div className="flex items-center gap-2 mt-2 flex-wrap">
          {item.tags.map((tag) => (
            <span key={tag} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
              {tag}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between mt-2.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-900 text-base">{formatCurrency(displayPrice)}</span>
              {originalPrice != null && (
                <span className="text-xs text-gray-400 line-through">{formatCurrency(originalPrice)}</span>
              )}
              {promoBadge && (
                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full">{promoBadge}</span>
              )}
            </div>
            {item.preparationTime && (
              <span className="flex items-center gap-1 text-xs text-gray-400 mt-0.5">
                <Clock size={10} />
                {item.preparationTime} min
              </span>
            )}
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation()
              addItem(item, '', effectivePrice ?? undefined)
            }}
            className="w-8 h-8 rounded-xl bg-brand-500 text-white flex items-center justify-center hover:bg-brand-600 active:scale-90 transition-all shadow-sm"
          >
            <Plus size={16} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </motion.div>
  )
}
