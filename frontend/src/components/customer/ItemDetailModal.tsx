'use client'

import { useState } from 'react'
import Image from 'next/image'
import { X, Plus, Minus, Clock } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import type { MenuItem, ProductOption, SelectedOption } from '@eatin/shared'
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
  const [selections, setSelections] = useState<Record<string, string[]>>({})
  const addItem = useCartStore((s) => s.addItem)

  if (!itemProp) return null

  const item = 'item' in itemProp ? itemProp.item : itemProp
  const effectivePrice = 'item' in itemProp ? itemProp.effectivePrice : undefined
  const options = item.options ?? []

  function toggleSelection(optionId: string, itemId: string) {
    setSelections((prev) => ({ ...prev, [optionId]: [itemId] }))
  }

  function isSelected(optionId: string, itemId: string) {
    return (selections[optionId] ?? []).includes(itemId)
  }

  function validateAndBuildSelectedOptions(): SelectedOption[] | null {
    for (const option of options) {
      const chosen = selections[option.id] ?? []
      if (option.required && chosen.length === 0) {
        toast.error(`Escolha uma opção para "${option.name}"`)
        return null
      }
    }
    const result: SelectedOption[] = []
    for (const option of options) {
      for (const itemId of selections[option.id] ?? []) {
        const optItem = option.items.find((i) => i.id === itemId)!
        result.push({
          optionId: option.id,
          itemId,
          optionName: option.name,
          itemName: optItem.name,
          priceDelta: optItem.priceDelta,
        })
      }
    }
    return result
  }

  const pendingRequired = options.filter((o) => o.required && !selections[o.id]?.length)

  // Se todas as opções definem preço (todos os items têm priceDelta > 0 e base = 0),
  // o preço final é só a soma dos deltas (sem somar base).
  // Detecta isso: produto tem required options e price base é 0 ou todas as opções têm priceDelta != 0.
  const allRequiredHavePrice = options
    .filter((o) => o.required)
    .every((o) => o.items.every((oi) => oi.priceDelta !== 0))
  const baseIsZero = item.price === 0
  const priceFromOptionsOnly = baseIsZero || allRequiredHavePrice

  const optionsDelta = options.reduce((sum, option) => {
    for (const itemId of selections[option.id] ?? []) {
      const optItem = option.items.find((i) => i.id === itemId)
      if (optItem) sum += optItem.priceDelta
    }
    return sum
  }, 0)

  // Base a usar no cálculo
  const basePrice = priceFromOptionsOnly ? 0 : (effectivePrice ?? item.price)
  const unitPrice = basePrice + optionsDelta

  // Preço mínimo para exibir antes de escolher (só opções obrigatórias)
  const minRequiredPrice = options
    .filter((o) => o.required)
    .reduce((sum, o) => {
      const min = o.items.reduce((m, oi) => Math.min(m, oi.priceDelta), Infinity)
      return sum + (isFinite(min) ? min : 0)
    }, 0)

  function handleAdd() {
    const selectedOptions = validateAndBuildSelectedOptions()
    if (selectedOptions === null) return
    // Passa basePrice=0 quando o preço vem das opções, para o carrinho calcular só o delta
    const priceForCart = priceFromOptionsOnly ? 0 : (effectivePrice ?? undefined)
    for (let i = 0; i < quantity; i++) {
      addItem(item!, notes, priceForCart, selectedOptions)
    }
    toast.success(`${item!.name} adicionado ao carrinho`)
    onClose()
    setQuantity(1)
    setNotes('')
    setSelections({})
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
                {pendingRequired.length > 0 && priceFromOptionsOnly ? (
                  <span className="text-base font-semibold text-gray-400">
                    A partir de {formatCurrency(minRequiredPrice)}
                  </span>
                ) : (
                  <span className="text-xl font-bold text-brand-500">
                    {formatCurrency(unitPrice)}
                  </span>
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

            {/* Options */}
            {options.map((option) => (
              <div key={option.id} className="mt-5">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-bold text-gray-800">{option.name}</span>
                  {option.required ? (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      pendingRequired.some((p) => p.id === option.id)
                        ? 'bg-red-100 text-red-600'
                        : 'bg-emerald-100 text-emerald-600'
                    }`}>
                      {pendingRequired.some((p) => p.id === option.id) ? 'Obrigatório' : 'Escolhido ✓'}
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold bg-gray-100 text-gray-400 px-2 py-0.5 rounded-full">
                      Opcional
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {option.items.map((optItem) => {
                    const selected = isSelected(option.id, optItem.id)
                    return (
                      <button
                        key={optItem.id}
                        type="button"
                        onClick={() => toggleSelection(option.id, optItem.id)}
                        className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 transition-all text-left ${
                          selected
                            ? 'border-brand-500 bg-brand-50'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                              selected ? 'border-brand-500' : 'border-gray-300'
                            }`}
                          >
                            {selected && <div className="w-2.5 h-2.5 rounded-full bg-brand-500" />}
                          </div>
                          <span className={`text-sm font-medium ${selected ? 'text-brand-800' : 'text-gray-700'}`}>
                            {optItem.name}
                          </span>
                        </div>
                        {optItem.priceDelta !== 0 && (
                          <span className="text-sm font-semibold flex-shrink-0 text-gray-700">
                            {priceFromOptionsOnly
                              ? formatCurrency(optItem.priceDelta)
                              : `${optItem.priceDelta > 0 ? '+' : ''}${formatCurrency(optItem.priceDelta)}`}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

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

            <Button onClick={handleAdd} disabled={pendingRequired.length > 0} className="flex-1" size="lg">
              {pendingRequired.length > 0
                ? `Escolha ${pendingRequired.map((p) => p.name).join(', ')}`
                : `Adicionar • ${formatCurrency(unitPrice * quantity)}`}
            </Button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
