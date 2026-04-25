'use client'

import Image from 'next/image'
import { Plus } from 'lucide-react'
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
  const cartItems = useCartStore((s) => s.items)
  const effectivePrice = discountedPrice ?? promoPrice ?? null
  // Se produto tem opções required com priceDelta, preço vem das opções
  const requiredOptions = item.options?.filter((o) => o.required) ?? []
  const priceFromOptions = requiredOptions.length > 0 && requiredOptions.every((o) => o.items.some((i) => i.priceDelta > 0))
  const minOptionPrice = priceFromOptions
    ? requiredOptions.reduce((sum, o) => sum + Math.min(...o.items.map((i) => i.priceDelta)), 0)
    : null
  const displayPrice = priceFromOptions ? (minOptionPrice ?? item.price) : (effectivePrice ?? item.price)
  const originalPrice = !priceFromOptions && effectivePrice != null ? item.price : null
  const qtyInCart = cartItems.filter((i) => i.menuItem.id === item.id).reduce((s, i) => s + i.quantity, 0)

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.985 }}
      className="flex gap-3 bg-white rounded-2xl p-3.5 border border-gray-100 cursor-pointer active:border-brand-200 transition-all duration-150"
      onClick={() => onSelect(item)}
    >
      {/* Text content */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
        <div>
          <div className="flex items-start gap-2">
            <h3 className="font-semibold text-gray-900 text-sm leading-snug flex-1">{item.name}</h3>
            {promoBadge && (
              <span className="flex-shrink-0 text-[10px] font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full mt-0.5">
                {promoBadge}
              </span>
            )}
          </div>
          {item.description && (
            <p className="text-gray-400 text-xs mt-1 line-clamp-2 leading-relaxed">{item.description}</p>
          )}
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-baseline gap-1.5">
              {priceFromOptions && <span className="text-xs text-gray-400 font-normal">a partir de</span>}
              <span className="font-bold text-gray-900">{formatCurrency(displayPrice)}</span>
              {originalPrice != null && (
                <span className="text-xs text-gray-400 line-through">{formatCurrency(originalPrice)}</span>
              )}
            </div>
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation()
              const hasRequired = item.options?.some((o) => o.required)
              if (hasRequired) {
                onSelect(item)
              } else {
                addItem(item, '', effectivePrice ?? undefined)
              }
            }}
            className="relative w-11 h-11 rounded-xl bg-brand-500 text-white flex items-center justify-center hover:bg-brand-600 active:scale-90 transition-all shadow-sm"
          >
            <Plus size={17} strokeWidth={2.5} />
            {qtyInCart > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-gray-900 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                {qtyInCart}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Image */}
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
    </motion.div>
  )
}
