'use client'

import { useState } from 'react'
import { X, Plus, Minus, ShoppingBag, ChevronRight, Trash2, User, LogOut, Coins, Truck, Utensils } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useCartStore } from '@/store/cart'
import { useCustomerAuth } from '@/store/customerAuth'
import { formatCurrency } from '@/lib/utils'
import { Button } from '../ui/Button'
import { CustomerAuthModal } from './CustomerAuthModal'
import { api } from '@/lib/api'
import toast from 'react-hot-toast'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

interface CartDrawerProps {
  open: boolean
  onClose: () => void
  restaurantSlug: string
  cashbackEnabled?: boolean
  cashbackRate?: number
}

export function CartDrawer({ open, onClose, restaurantSlug, cashbackEnabled = false, cashbackRate = 0.02 }: CartDrawerProps) {
  const { items, updateQuantity, removeItem, clearCart, total, restaurantId, tableId, customerName, setCustomerName } =
    useCartStore()
  const { customer, token: customerToken, isAuthenticated, logout } = useCustomerAuth()
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState(customerName)
  const [useCashback, setUseCashback] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const router = useRouter()

  const baseTotal = items.reduce((sum, i) => sum + i.menuItem.price * i.quantity, 0)
  const subtotal = total()
  const promoSavings = parseFloat((baseTotal - subtotal).toFixed(2))
  const cashbackAvailable = customer?.cashback ?? 0
  const cashbackDiscount = useCashback ? Math.min(cashbackAvailable, subtotal) : 0
  const orderTotal = Math.max(0, subtotal - cashbackDiscount)

  async function handlePlaceOrder() {
    if (!restaurantId) {
      toast.error('Restaurante não identificado')
      return
    }
    if (items.length === 0) { toast.error('Carrinho vazio'); return }

    // Determine order type
    const orderType = tableId ? 'TABLE' : 'DELIVERY'

    setLoading(true)
    try {
      if (!isAuthenticated()) setCustomerName(name)

      const headers: Record<string, string> = {}
      if (customerToken) headers['Authorization'] = `Bearer ${customerToken}`

      const { data: order } = await api.post('/orders', {
        tableId: tableId || undefined,
        restaurantId,
        orderType,
        customerName: isAuthenticated() ? undefined : (name || undefined),
        useCashback,
        items: items.map((item) => ({
          menuItemId: item.menuItem.id,
          quantity: item.quantity,
          notes: item.notes || undefined,
        })),
      }, { headers })

      if (!order?.id) {
        toast.error('Erro ao criar pedido, tente novamente')
        return
      }

      // Persist active order so the customer can recover after closing the tab
      if (tableId) {
        localStorage.setItem(`eatin:active-order:${tableId}`, order.id)
      }

      clearCart()
      setUseCashback(false)
      onClose()
      if (tableId) {
        toast.success('Pedido enviado para a cozinha! Acompanhe na conta da mesa.')
      } else {
        toast.success('Pedido enviado para a cozinha!')
        router.push(`/menu/${restaurantSlug}/pedido/${order.id}`)
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Erro ao fazer pedido'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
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
              className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl z-10 max-h-[90vh] flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-5 pb-4 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <ShoppingBag size={20} className="text-brand-500" />
                  <h2 className="text-lg font-bold text-gray-900">Seu pedido</h2>
                  {tableId ? (
                    <span className="flex items-center gap-1 bg-brand-50 text-brand-600 text-xs font-semibold px-2 py-0.5 rounded-full">
                      <Utensils size={10} /> Mesa
                    </span>
                  ) : restaurantId ? (
                    <span className="flex items-center gap-1 bg-blue-50 text-blue-600 text-xs font-semibold px-2 py-0.5 rounded-full">
                      <Truck size={10} /> Delivery
                    </span>
                  ) : null}
                </div>
                <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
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
                    {/* Customer section */}
                    {isAuthenticated() ? (
                      <div className="bg-brand-50 rounded-2xl p-4 flex items-center justify-between">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 bg-brand-100 rounded-xl flex items-center justify-center flex-shrink-0">
                            <User size={15} className="text-brand-600" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-brand-800 truncate">{customer!.name}</p>
                            {cashbackEnabled && (
                              <p className="text-xs text-brand-500">
                                Cashback: <span className="font-bold">{formatCurrency(cashbackAvailable)}</span>
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => { logout(); setUseCashback(false) }}
                          className="p-1.5 rounded-lg hover:bg-brand-100 transition-colors flex-shrink-0 ml-2"
                        >
                          <LogOut size={14} className="text-brand-400" />
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="bg-gray-50 rounded-2xl p-4">
                          <label className="block text-sm font-semibold text-gray-700 mb-2">Seu nome (opcional)</label>
                          <input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Para identificar seu pedido"
                            className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 transition-all"
                          />
                        </div>
                        {cashbackEnabled && (
                          <button
                            onClick={() => setAuthOpen(true)}
                            className="w-full flex items-center justify-between bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 text-sm"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Coins size={16} className="text-amber-500 flex-shrink-0" />
                              <span className="font-semibold text-amber-800 truncate">
                                Entre e ganhe {Math.round(cashbackRate * 100)}% de cashback
                              </span>
                            </div>
                            <ChevronRight size={14} className="text-amber-400 flex-shrink-0 ml-2" />
                          </button>
                        )}
                      </div>
                    )}

                    {/* Cashback toggle — only shown when restaurant has cashback enabled */}
                    {cashbackEnabled && isAuthenticated() && cashbackAvailable > 0 && (
                      <button
                        onClick={() => setUseCashback(!useCashback)}
                        className={cn(
                          'w-full flex items-center gap-3 rounded-2xl px-4 py-3 text-sm border-2 transition-all',
                          useCashback ? 'border-brand-400 bg-brand-50' : 'border-gray-100 bg-gray-50'
                        )}
                      >
                        <Coins size={15} className={cn('flex-shrink-0', useCashback ? 'text-brand-500' : 'text-gray-400')} />
                        <span className={cn('font-semibold flex-1 min-w-0 text-left truncate', useCashback ? 'text-brand-700' : 'text-gray-600')}>
                          Usar cashback ({formatCurrency(cashbackAvailable)})
                        </span>
                        <div className={cn(
                          'w-9 h-5 rounded-full transition-colors relative flex-shrink-0',
                          useCashback ? 'bg-brand-500' : 'bg-gray-300'
                        )}>
                          <span className={cn(
                            'absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform',
                            useCashback ? 'translate-x-[18px]' : 'translate-x-0.5'
                          )} />
                        </div>
                      </button>
                    )}

                    {/* Items */}
                    <div className="space-y-3">
                      {items.map((item, index) => (
                        <div key={`${item.menuItem.id}-${index}`} className="flex gap-3 py-1">
                          <div className="flex-1">
                            <p className="font-semibold text-gray-900 text-sm">{item.menuItem.name}</p>
                            {item.notes && <p className="text-xs text-gray-400 mt-0.5">{item.notes}</p>}
                            <p className="text-brand-500 font-bold text-sm mt-1">
                              {formatCurrency((item.effectivePrice ?? item.menuItem.price) * item.quantity)}
                              {item.effectivePrice != null && item.effectivePrice < item.menuItem.price && (
                                <span className="ml-1.5 text-xs text-gray-400 line-through font-normal">
                                  {formatCurrency(item.menuItem.price * item.quantity)}
                                </span>
                              )}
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
                    {(promoSavings > 0 || cashbackDiscount > 0) && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-500">Subtotal</span>
                        <span className="text-gray-500">{formatCurrency(baseTotal)}</span>
                      </div>
                    )}
                    {promoSavings > 0 && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-emerald-600 font-medium">Promoção aplicada</span>
                        <span className="text-emerald-600 font-medium">-{formatCurrency(promoSavings)}</span>
                      </div>
                    )}
                    {cashbackDiscount > 0 && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-brand-600 font-medium">Cashback aplicado</span>
                        <span className="text-brand-600 font-medium">-{formatCurrency(cashbackDiscount)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 text-sm">Total</span>
                      <span className="font-bold text-xl text-gray-900">{formatCurrency(orderTotal)}</span>
                    </div>
                    <Button onClick={handlePlaceOrder} loading={loading} className="w-full" size="lg">
                      Confirmar pedido
                      <ChevronRight size={18} />
                    </Button>
                    {cashbackEnabled && isAuthenticated() && (
                      <p className="text-center text-xs text-gray-400">
                        Você vai ganhar{' '}
                        <span className="text-brand-500 font-semibold">{formatCurrency(orderTotal * cashbackRate)}</span>{' '}
                        de cashback neste pedido
                      </p>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <CustomerAuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  )
}
