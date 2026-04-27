'use client'

import { useState, useEffect } from 'react'
import { X, Plus, Minus, ShoppingBag, ChevronRight, Trash2, User, LogOut, Truck, Utensils, MapPin } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useCartStore } from '@/store/cart'
import { useCustomerAuth } from '@/store/customerAuth'
import { formatCurrency } from '@/lib/utils'
import { Button } from '../ui/Button'
import { CustomerAuthModal } from './CustomerAuthModal'
import { api } from '@/lib/api'
import { getOrCreateGuestId } from '@/lib/guestId'
import toast from 'react-hot-toast'
import { useRouter } from 'next/navigation'

interface CartDrawerProps {
  open: boolean
  onClose: () => void
  restaurantSlug: string
  cashbackEnabled?: boolean
  cashbackRate?: number
}

interface DeliveryAddress {
  street: string
  number: string
  complement: string
  zipCode: string
  reference: string
}

export function CartDrawer({ open, onClose, restaurantSlug, cashbackEnabled = false, cashbackRate = 0.02 }: CartDrawerProps) {
  const { items, updateQuantity, removeItem, clearCart, total, restaurantId, tableId, sessionCode, clearSession, customerName, setCustomerName } =
    useCartStore()
  const { customer, token: customerToken, isAuthenticated, logout, updateAddress } = useCustomerAuth()
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState(customerName)
  const [authOpen, setAuthOpen] = useState(false)
  const [address, setAddress] = useState<DeliveryAddress>({
    street: customer?.deliveryStreet ?? '',
    number: customer?.deliveryNumber ?? '',
    complement: customer?.deliveryComplement ?? '',
    zipCode: customer?.deliveryZipCode ?? '',
    reference: customer?.deliveryReference ?? '',
  })
  const router = useRouter()

  const isDelivery = !tableId && !!restaurantId
  const isClientFlow = restaurantSlug && typeof window !== 'undefined' && window.location.pathname.startsWith('/client')

  useEffect(() => {
    if (customer && isDelivery) {
      setAddress({
        street: customer.deliveryStreet ?? '',
        number: customer.deliveryNumber ?? '',
        complement: customer.deliveryComplement ?? '',
        zipCode: customer.deliveryZipCode ?? '',
        reference: customer.deliveryReference ?? '',
      })
    }
  }, [customer?.id, isDelivery])
  const subtotal = total()
  const baseTotal = items.reduce((sum, i) => sum + i.menuItem.price * i.quantity, 0)
  const promoSavings = parseFloat((baseTotal - subtotal).toFixed(2))

  function setAddr(field: keyof DeliveryAddress, value: string) {
    setAddress((prev) => ({ ...prev, [field]: value }))
  }

  const addressValid = !isDelivery || (address.street.trim() && address.number.trim() && address.zipCode.trim())

  async function handlePlaceOrder() {
    if (!restaurantId) { toast.error('Restaurante não identificado'); return }
    if (items.length === 0) { toast.error('Carrinho vazio'); return }
    if (isDelivery && !addressValid) { toast.error('Preencha o endereço de entrega'); return }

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
        sessionCode: tableId ? (sessionCode || undefined) : undefined,
        customerName: isAuthenticated() ? undefined : (name || undefined),
        // guestId: stable UUID for guest table orders — used to group and pay per person
        guestId: (tableId && !isAuthenticated()) ? getOrCreateGuestId(tableId) : undefined,
        ...(isDelivery ? {
          deliveryAddress: {
            street: address.street.trim(),
            number: address.number.trim(),
            complement: address.complement.trim() || undefined,
            zipCode: address.zipCode.trim(),
            reference: address.reference.trim() || undefined,
          },
        } : {}),
        items: items.map((item) => ({
          menuItemId: item.menuItem.id,
          quantity: item.quantity,
          notes: item.notes || undefined,
          selectedOptions: item.selectedOptions?.map((o) => ({ optionId: o.optionId, itemId: o.itemId })) ?? [],
        })),
      }, { headers })

      if (!order?.id) { toast.error('Erro ao criar pedido, tente novamente'); return }

      if (tableId) {
        localStorage.setItem(`eatin:active-order:${tableId}`, order.id)
      }

      if (isClientFlow && restaurantSlug) {
        localStorage.setItem(`eatin:active-delivery:${restaurantSlug}`, order.id)
      }

      if (isDelivery && isAuthenticated() && customerToken) {
        api.patch('/customer/address', {
          deliveryStreet: address.street.trim(),
          deliveryNumber: address.number.trim(),
          deliveryZipCode: address.zipCode.trim(),
          deliveryComplement: address.complement.trim() || null,
          deliveryReference: address.reference.trim() || null,
        }, { headers: { Authorization: `Bearer ${customerToken}` } })
          .then(({ data }) => updateAddress(data))
          .catch(() => {})
      }

      clearCart()
      onClose()
      toast.success('Pedido enviado para a cozinha!')
      if (isClientFlow) {
        router.push(`/client/restaurant/${restaurantSlug}/pedido/${order.id}`)
      } else {
        router.push(`/menu/${restaurantSlug}/pedido/${order.id}`)
      }
    } catch (err: any) {
      const status = err?.response?.status
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Erro ao fazer pedido'
      if (status === 403 && tableId) {
        clearSession()
        toast.error('Código da mesa expirado. Escaneie o QR Code novamente.')
        onClose()
        router.push(`/menu/${restaurantSlug}/mesa/${tableId}`)
        return
      }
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
                          <p className="text-sm font-semibold text-brand-800 truncate">{customer!.name}</p>
                        </div>
                        <button
                          onClick={() => logout()}
                          className="p-1.5 rounded-lg hover:bg-brand-100 transition-colors flex-shrink-0 ml-2"
                        >
                          <LogOut size={14} className="text-brand-400" />
                        </button>
                      </div>
                    ) : (
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <label className="block text-sm font-semibold text-gray-700 mb-2">Seu nome (opcional)</label>
                        <input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Para identificar seu pedido"
                          className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 transition-all"
                        />
                      </div>
                    )}

                    {/* Delivery address form */}
                    {isDelivery && (
                      <div className="bg-blue-50 rounded-2xl p-4 border border-blue-100 space-y-2.5">
                        <div className="flex items-center gap-2 mb-1">
                          <MapPin size={15} className="text-blue-500" />
                          <span className="text-sm font-bold text-blue-800">Endereço de entrega</span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            value={address.street}
                            onChange={(e) => setAddr('street', e.target.value)}
                            placeholder="Rua / Av. *"
                            className="flex-1 bg-white border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                          />
                          <input
                            value={address.number}
                            onChange={(e) => setAddr('number', e.target.value)}
                            placeholder="Nº *"
                            className="w-20 bg-white border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                          />
                        </div>
                        <input
                          value={address.complement}
                          onChange={(e) => setAddr('complement', e.target.value)}
                          placeholder="Complemento (apto, bloco…)"
                          className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                        />
                        <input
                          value={address.zipCode}
                          onChange={(e) => setAddr('zipCode', e.target.value)}
                          placeholder="CEP *"
                          className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                        />
                        <input
                          value={address.reference}
                          onChange={(e) => setAddr('reference', e.target.value)}
                          placeholder="Ponto de referência"
                          className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                        />
                      </div>
                    )}

                    {/* Items */}
                    <div className="space-y-3">
                      {items.map((item, index) => (
                        <div key={`${item.menuItem.id}-${index}`} className="flex gap-3 py-1">
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-gray-900 text-sm leading-snug">{item.menuItem.name}</p>
                            {item.selectedOptions && item.selectedOptions.length > 0 && (
                              <p className="text-xs text-brand-600 mt-0.5 line-clamp-2">
                                {item.selectedOptions.map((o) => o.itemName).join(', ')}
                              </p>
                            )}
                            {item.notes && <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{item.notes}</p>}
                            <p className="text-brand-500 font-bold text-sm mt-1">
                              {formatCurrency(
                                ((item.effectivePrice ?? item.menuItem.price) +
                                  (item.selectedOptions ?? []).reduce((s, o) => s + o.priceDelta, 0)) *
                                  item.quantity
                              )}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
                              <button
                                onClick={() => updateQuantity(item.menuItem.id, item.quantity - 1, item.notes, item.selectedOptions)}
                                className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm active:scale-90 transition-transform"
                              >
                                {item.quantity === 1 ? <Trash2 size={13} className="text-red-400" /> : <Minus size={13} />}
                              </button>
                              <span className="w-6 text-center text-sm font-bold">{item.quantity}</span>
                              <button
                                onClick={() => updateQuantity(item.menuItem.id, item.quantity + 1, item.notes, item.selectedOptions)}
                                className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm active:scale-90 transition-transform"
                              >
                                <Plus size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-gray-100 space-y-3 flex-shrink-0">
                    {promoSavings > 0 && (
                      <>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-500">Subtotal</span>
                          <span className="text-gray-500">{formatCurrency(baseTotal)}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-emerald-600 font-medium">Promoção aplicada</span>
                          <span className="text-emerald-600 font-medium">-{formatCurrency(promoSavings)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 text-sm">Total</span>
                      <span className="font-bold text-xl text-gray-900">{formatCurrency(subtotal)}</span>
                    </div>
                    {cashbackEnabled && (
                      <p className="text-center text-xs text-gray-400">
                        Você ganha{' '}
                        <span className="text-brand-500 font-semibold">{formatCurrency(subtotal * cashbackRate)}</span>{' '}
                        de cashback após o pagamento
                      </p>
                    )}
                    <Button onClick={handlePlaceOrder} loading={loading} disabled={isDelivery && !addressValid} className="w-full" size="lg">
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

      <CustomerAuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  )
}
