'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Utensils } from 'lucide-react'
import { apiClient } from '@/lib/apiClient'
import { useCustomerAuth } from '@/store/customerAuth'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

export default function ClientLoginPage() {
  const router = useRouter()
  const { login } = useCustomerAuth()
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' })

  function setField(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const endpoint = tab === 'login' ? '/customer/login' : '/customer/register'
      const payload = tab === 'login'
        ? { email: form.email, password: form.password }
        : { name: form.name, email: form.email, password: form.password, phone: form.phone || undefined }

      const { data } = await apiClient.post(endpoint, payload)
      login(data.token, data.customer)
      router.push('/client/dashboard')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao autenticar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 bg-brand-500 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
            <Utensils size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-extrabold text-gray-900">Eat In</h1>
          <p className="text-gray-500 text-sm mt-1">Descubra restaurantes perto de você</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          {/* Tab switcher */}
          <div className="flex gap-1 bg-gray-100 p-1 rounded-xl mb-6">
            {(['login', 'register'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  'flex-1 py-2 rounded-lg text-sm font-semibold transition-all',
                  tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                )}
              >
                {t === 'login' ? 'Entrar' : 'Cadastrar'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            {tab === 'register' && (
              <input
                required
                placeholder="Seu nome"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                className={inputCls}
              />
            )}
            <input
              required
              type="email"
              placeholder="E-mail"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              className={inputCls}
            />
            <input
              required
              type="password"
              placeholder="Senha"
              value={form.password}
              onChange={(e) => setField('password', e.target.value)}
              className={inputCls}
            />
            {tab === 'register' && (
              <input
                placeholder="Telefone (opcional)"
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                className={inputCls}
              />
            )}
            <Button type="submit" className="w-full mt-2" disabled={loading}>
              {loading ? 'Aguarde...' : tab === 'login' ? 'Entrar' : 'Criar conta'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}

const inputCls = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500'
