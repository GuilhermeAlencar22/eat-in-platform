'use client'

import { useState } from 'react'
import { X, Plus, Minus, ShoppingBag, ChevronRight, Trash2 } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useCartStore } from '@/store/cart'
import { formatCurrency } from '@/lib/utils'
import { Button } from '../ui/Button'
import { api } from '@/lib/api'
import toast from 'react-hot-toast'
import { useRouter } from 'next/navigation'

interface CartDrawerProps {
  open: boolean
  onClose: () => void
  restaurantSlug: string
}

export function CartDrawer({ open, onClose, restaurantSlug }: CartDrawerProps) {
  const { items, updateQuantity, removeItem, clearCart, total, restaurantId, tableId, customerName, setCustomerName } =
    useCartStore()
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState(customerName)
  const router = useRouter()

  async function handlePlaceOrder() {
    if (!restaurantId || !tableId) return

    if (items.length === 0) {
      toast.error('Carrinho vazio')
      return
    }

    setLoading(true)
    try {
      setCustomerName(name)

      const { data: order } = await api.post('/orders', {
        tableId,
        restaurantId,
        customerName: name || undefined,
        items: items.map((item) => ({
          menuItemId: item.menuItem.id,
          quantity: item.quantity,
          notes: item.notes || undefined,
        })),
      })

      clearCart()
      onClose()
      toast.success('Pedido enviado para a cozinha!')
      router.push(`/menu/${restaurantSlug}/pedido/${order.id}`)
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao fazer pedido')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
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
            className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden z-10 max-h-[88vh] flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 pb-4 flex-shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingBag size={20} className="text-brand-500" />
                <h2 className="text-lg font-bold text-gray-900">Seu pedido</h2>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            {items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <ShoppingBag size={48} className="text-gray-200 mb-3" />
                <p className="text-gray-500 font-medium">Seu carrinho está vazio</p>
                <p className="text-gray-400 text-sm mt-1">Adicione itens do menu para começar</p>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-5 space-y-3">
                  {/* Customer name */}
                  <div className="bg-gray-50 rounded-2xl p-4">
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Seu nome (opcional)
                    </label>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Para identificar seu pedido"
                      className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 focus:border-transparent transition-all"
                    />
                  </div>

                  {/* Items */}
                  <div className="space-y-3">
                    {items.map((item, index) => (
                      <div key={`${item.menuItem.id}-${index}`} className="flex gap-3 py-1">
                        <div className="flex-1">
                          <p className="font-semibold text-gray-900 text-sm">{item.menuItem.name}</p>
                          {item.notes && (
                            <p className="text-xs text-gray-400 mt-0.5">{item.notes}</p>
                          )}
                          <p className="text-brand-500 font-bold text-sm mt-1">
                            {formatCurrency(item.menuItem.price * item.quantity)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1.5 bg-gray-100 rounded-xl p-0.5">
                            <button
                              onClick={() => updateQuantity(item.menuItem.id, item.quantity - 1)}
                              className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shadow-sm"
                            >
                              {item.quantity === 1 ? <Trash2 size={10} className="text-red-400" /> : <Minus size={10} />}
                            </button>
                            <span className="w-4 text-center text-sm font-bold">{item.quantity}</span>
                            <button
                              onClick={() => updateQuantity(item.menuItem.id, item.quantity + 1)}
                              className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shadow-sm"
                            >
                              <Plus size={10} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer */}
                <div className="p-5 border-t border-gray-100 space-y-3 flex-shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 text-sm">Total</span>
                    <span className="font-bold text-xl text-gray-900">{formatCurrency(total())}</span>
                  </div>

                  <Button
                    onClick={handlePlaceOrder}
                    loading={loading}
                    className="w-full"
                    size="lg"
                  >
                    Confirmar pedido
                    <ChevronRight size={18} />
                  </Button>
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
