'use client'

import { useState, useEffect } from 'react'
import { X, User, Mail, Lock, Phone } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '@/lib/api'
import { useCustomerAuth } from '@/store/customerAuth'
import { Button } from '../ui/Button'
import toast from 'react-hot-toast'

interface CustomerAuthModalProps {
  open: boolean
  onClose: () => void
  initialTab?: 'login' | 'register'
}

export function CustomerAuthModal({ open, onClose, initialTab = 'login' }: CustomerAuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab)
  const [loading, setLoading] = useState(false)

  // Sync tab when modal opens with a different initialTab
  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])
  const login = useCustomerAuth((s) => s.login)

  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' })

  function setField(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit() {
    if (!form.email || !form.password) { toast.error('Preencha e-mail e senha'); return }
    if (tab === 'register' && !form.name) { toast.error('Informe seu nome'); return }
    setLoading(true)
    try {
      const endpoint = tab === 'login' ? '/customer/login' : '/customer/register'
      const body = tab === 'login'
        ? { email: form.email, password: form.password }
        : { name: form.name, email: form.email, password: form.password, phone: form.phone || undefined }
      const { data } = await api.post(endpoint, body)
      login(data.token, data.customer)
      toast.success(tab === 'login' ? `Bem-vindo, ${data.customer.name}!` : 'Conta criada com sucesso!')
      onClose()
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao autenticar')
    } finally {
      setLoading(false)
    }
  }

  const inputCls = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 transition-all'

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center">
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
            className="relative w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl z-10 p-5"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">Minha conta</h2>
              <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                <X size={16} />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex bg-gray-100 rounded-xl p-1 mb-5">
              {(['login', 'register'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                    tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                  }`}
                >
                  {t === 'login' ? 'Entrar' : 'Criar conta'}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {tab === 'register' && (
                <div className="relative">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    value={form.name}
                    onChange={(e) => setField('name', e.target.value)}
                    placeholder="Seu nome"
                    className={inputCls + ' pl-9'}
                  />
                </div>
              )}

              <div className="relative">
                <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  placeholder="E-mail"
                  className={inputCls + ' pl-9'}
                />
              </div>

              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setField('password', e.target.value)}
                  placeholder="Senha"
                  className={inputCls + ' pl-9'}
                />
              </div>

              {tab === 'register' && (
                <div className="relative">
                  <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    placeholder="Telefone (opcional)"
                    className={inputCls + ' pl-9'}
                  />
                </div>
              )}
            </div>

            {tab === 'register' && (
              <p className="text-xs text-gray-400 mt-3">
                Ao criar conta, você acumula <span className="font-semibold text-brand-500">2% de cashback</span> em cada pedido.
              </p>
            )}

            <Button onClick={handleSubmit} loading={loading} className="w-full mt-5" size="lg">
              {tab === 'login' ? 'Entrar' : 'Criar conta'}
            </Button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
