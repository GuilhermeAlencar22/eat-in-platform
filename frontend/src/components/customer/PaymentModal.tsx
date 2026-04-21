'use client'

import { useState } from 'react'
import { X, CreditCard, Smartphone, Banknote, Users, Percent, Coins } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import type { Order, PaymentMethod } from '@eatin/shared'
import { formatCurrency } from '@/lib/utils'
import { Button } from '../ui/Button'
import { api } from '@/lib/api'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'

interface PaymentModalProps {
  order: Order
  open: boolean
  onClose: () => void
  onSuccess: (result: { cashbackEarned: number; cashbackUsed: number }) => void
  cashbackBalance?: number
  cashbackEnabled?: boolean
  cashbackRate?: number
}

const PAYMENT_METHODS = [
  { id: 'PIX', label: 'Pix', icon: Smartphone, color: 'text-emerald-600 bg-emerald-50' },
  { id: 'CREDIT_CARD', label: 'Cartão de crédito', icon: CreditCard, color: 'text-blue-600 bg-blue-50' },
  { id: 'DEBIT_CARD', label: 'Cartão de débito', icon: CreditCard, color: 'text-purple-600 bg-purple-50' },
  { id: 'CASH', label: 'Dinheiro', icon: Banknote, color: 'text-gray-600 bg-gray-100' },
] as const

const TIP_OPTIONS = [
  { label: 'Sem gorjeta', value: 0 },
  { label: '5%', value: 5 },
  { label: '10%', value: 10 },
  { label: '15%', value: 15 },
  { label: 'Outro', value: -1 },
]

export function PaymentModal({ order, open, onClose, onSuccess, cashbackBalance = 0, cashbackEnabled = false, cashbackRate = 0 }: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('PIX')
  const [splitMode, setSplitMode] = useState(false)
  const [splitCount, setSplitCount] = useState(2)
  const [splitNames, setSplitNames] = useState<string[]>(['', ''])
  const [tipPercent, setTipPercent] = useState(0)
  const [customTip, setCustomTip] = useState('')
  const [showCustomTip, setShowCustomTip] = useState(false)
  const [useCashback, setUseCashback] = useState(false)
  const [loading, setLoading] = useState(false)

  const baseTotal = order.total
  const tipAmount = showCustomTip
    ? parseFloat(customTip || '0')
    : parseFloat(((baseTotal * tipPercent) / 100).toFixed(2))
  const totalWithTip = baseTotal + (isNaN(tipAmount) ? 0 : tipAmount)
  const cashbackToUse = (useCashback && cashbackBalance > 0)
    ? Math.min(parseFloat(cashbackBalance.toFixed(2)), parseFloat(totalWithTip.toFixed(2)))
    : 0
  const grandTotal = Math.max(0, parseFloat((totalWithTip - cashbackToUse).toFixed(2)))
  const cashbackWillEarn = (cashbackEnabled && cashbackRate > 0)
    ? parseFloat((grandTotal * cashbackRate).toFixed(2))
    : 0
  const splitAmount = grandTotal / splitCount

  function handleTipSelect(value: number) {
    if (value === -1) {
      setShowCustomTip(true)
      setTipPercent(0)
    } else {
      setShowCustomTip(false)
      setTipPercent(value)
      setCustomTip('')
    }
  }

  function handleSplitCountChange(count: number) {
    setSplitCount(count)
    setSplitNames(Array.from({ length: count }, (_, i) => splitNames[i] || ''))
  }

  async function handlePay() {
    setLoading(true)
    try {
      const resolvedTip = isNaN(tipAmount) ? 0 : tipAmount
      const splits = splitMode
        ? splitNames.map((name, i) => ({
            name: name || `Pessoa ${i + 1}`,
            amount: parseFloat(splitAmount.toFixed(2)),
          }))
        : undefined

      const { data } = await api.post(`/orders/${order.id}/payment`, {
        method,
        splits,
        tip: resolvedTip,
        cashbackToUse,
      })
      toast.success('Pagamento realizado com sucesso!')
      onSuccess({ cashbackEarned: data.cashbackEarned ?? 0, cashbackUsed: data.cashbackUsed ?? 0 })
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro no pagamento')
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
            className="relative w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl z-10 overflow-hidden flex flex-col max-h-[92dvh]"
          >
            <div className="flex items-center justify-between p-5 pb-4 flex-shrink-0">
              <h2 className="text-lg font-bold text-gray-900">Pagamento</h2>
              <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 space-y-5">
              {/* Total */}
              <div className="bg-gradient-to-br from-brand-500 to-brand-600 rounded-2xl p-5 text-white">
                <p className="text-sm opacity-80">Pedido #{order.number}</p>
                <p className="text-4xl font-bold mt-1">{formatCurrency(grandTotal)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-80">
                  {tipAmount > 0 && (
                    <>
                      <span>Consumo: {formatCurrency(baseTotal)}</span>
                      <span>+</span>
                      <span>Gorjeta: {formatCurrency(tipAmount)}</span>
                    </>
                  )}
                  {cashbackToUse > 0 && (
                    <>
                      {tipAmount > 0 && <span>−</span>}
                      <span>Cashback: −{formatCurrency(cashbackToUse)}</span>
                    </>
                  )}
                </div>
                {cashbackWillEarn > 0 && (
                  <p className="mt-2 text-xs opacity-90 font-medium">
                    🎉 Você vai ganhar {formatCurrency(cashbackWillEarn)} de cashback
                  </p>
                )}
              </div>

              {/* Cashback section */}
              {cashbackEnabled && cashbackBalance > 0 && (
                <button
                  type="button"
                  onClick={() => setUseCashback(!useCashback)}
                  className={cn(
                    'w-full flex items-center gap-3 p-4 rounded-2xl border-2 transition-all',
                    useCashback ? 'border-amber-400 bg-amber-50' : 'border-gray-100 bg-gray-50'
                  )}
                >
                  <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', useCashback ? 'bg-amber-100' : 'bg-white')}>
                    <Coins size={18} className={useCashback ? 'text-amber-600' : 'text-gray-500'} />
                  </div>
                  <div className="text-left flex-1">
                    <p className={cn('font-semibold text-sm', useCashback ? 'text-amber-700' : 'text-gray-700')}>
                      Usar cashback disponível
                    </p>
                    <p className="text-xs text-gray-400">
                      Saldo: {formatCurrency(cashbackBalance)}
                      {useCashback && cashbackToUse > 0 && ` → usando ${formatCurrency(cashbackToUse)}`}
                    </p>
                  </div>
                  <div className={cn(
                    'w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0',
                    useCashback ? 'border-amber-400 bg-amber-400' : 'border-gray-300'
                  )}>
                    {useCashback && <div className="w-2 h-2 rounded-full bg-white" />}
                  </div>
                </button>
              )}

              {/* Tip section */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Percent size={15} className="text-amber-500" />
                  <p className="text-sm font-semibold text-gray-700">Gorjeta (opcional)</p>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {TIP_OPTIONS.map((opt) => {
                    const isSelected = opt.value === -1
                      ? showCustomTip
                      : !showCustomTip && tipPercent === opt.value
                    return (
                      <button
                        key={opt.label}
                        onClick={() => handleTipSelect(opt.value)}
                        className={cn(
                          'px-4 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all',
                          isSelected
                            ? 'border-amber-400 bg-amber-50 text-amber-700'
                            : 'border-gray-100 bg-white text-gray-600 hover:border-gray-200'
                        )}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
                {showCustomTip && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="mt-3"
                  >
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-semibold">R$</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={customTip}
                        onChange={(e) => setCustomTip(e.target.value)}
                        placeholder="0,00"
                        className="w-full border-2 border-amber-200 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-amber-400 transition-all"
                      />
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Split option */}
              <button
                onClick={() => setSplitMode(!splitMode)}
                className={cn(
                  'w-full flex items-center gap-3 p-4 rounded-2xl border-2 transition-all',
                  splitMode ? 'border-brand-400 bg-brand-50' : 'border-gray-100 bg-gray-50'
                )}
              >
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', splitMode ? 'bg-brand-100' : 'bg-white')}>
                  <Users size={18} className={splitMode ? 'text-brand-600' : 'text-gray-500'} />
                </div>
                <div className="text-left">
                  <p className={cn('font-semibold text-sm', splitMode ? 'text-brand-700' : 'text-gray-700')}>
                    Dividir conta
                  </p>
                  <p className="text-xs text-gray-400">Divida com amigos facilmente</p>
                </div>
              </button>

              {splitMode && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <p className="text-sm font-semibold text-gray-700">Dividir entre</p>
                    <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1">
                      {[2, 3, 4, 5, 6].map((n) => (
                        <button
                          key={n}
                          onClick={() => handleSplitCountChange(n)}
                          className={cn(
                            'w-8 h-8 rounded-lg text-sm font-semibold transition-all',
                            splitCount === n ? 'bg-brand-500 text-white shadow-sm' : 'text-gray-600'
                          )}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-brand-50 rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-brand-600">{formatCurrency(splitAmount)}</p>
                    <p className="text-xs text-brand-500 mt-0.5">por pessoa (incl. gorjeta)</p>
                  </div>

                  <div className="space-y-2">
                    {splitNames.map((name, i) => (
                      <input
                        key={i}
                        value={name}
                        onChange={(e) => {
                          const names = [...splitNames]
                          names[i] = e.target.value
                          setSplitNames(names)
                        }}
                        placeholder={`Pessoa ${i + 1}`}
                        className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 transition-all"
                      />
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Payment methods */}
              <div>
                <p className="text-sm font-semibold text-gray-700 mb-3">Forma de pagamento</p>
                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_METHODS.map((m) => {
                    const Icon = m.icon
                    const selected = method === m.id
                    return (
                      <button
                        key={m.id}
                        onClick={() => setMethod(m.id as PaymentMethod)}
                        className={cn(
                          'flex items-center gap-2.5 p-3.5 rounded-2xl border-2 transition-all',
                          selected ? 'border-brand-400 bg-brand-50' : 'border-gray-100 bg-white hover:border-gray-200'
                        )}
                      >
                        <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center', selected ? 'bg-brand-100' : m.color)}>
                          <Icon size={16} className={selected ? 'text-brand-600' : ''} />
                        </div>
                        <span className={cn('text-xs font-semibold leading-tight', selected ? 'text-brand-700' : 'text-gray-600')}>
                          {m.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 flex-shrink-0 border-t border-gray-100">
              {(tipAmount > 0 || cashbackToUse > 0) && (
                <div className="space-y-1 mb-3">
                  {tipAmount > 0 && (
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>Subtotal + gorjeta</span>
                      <span className="font-semibold text-gray-700">{formatCurrency(totalWithTip)}</span>
                    </div>
                  )}
                  {cashbackToUse > 0 && (
                    <div className="flex items-center justify-between text-xs text-amber-600">
                      <span>Desconto cashback</span>
                      <span className="font-semibold">−{formatCurrency(cashbackToUse)}</span>
                    </div>
                  )}
                </div>
              )}
              <Button onClick={handlePay} loading={loading} className="w-full" size="lg">
                Pagar {formatCurrency(grandTotal)}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
