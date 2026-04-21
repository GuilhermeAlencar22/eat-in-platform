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
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-start px-4 pt-[max(3rem,env(safe-area-inset-top))] pb-8 overflow-y-auto">
      <div className="w-full max-w-sm mb-2">
        <a href="/" className="inline-flex items-center gap-1 text-sm text-gray-400 hover:text-gray-700 transition-colors">
          ← Voltar
        </a>
      </div>

      <div className="w-full max-w-sm">
        <div className="w-full max-w-sm">
          {/* Logo + título */}
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-brand-500 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-brand-200">
              <Utensils size={28} className="text-white" />
            </div>
            <h1 className="text-2xl font-extrabold text-gray-900">Eat In</h1>
            <p className="text-gray-500 text-sm mt-1 text-center">
              {tab === 'login' ? 'Bem-vindo de volta! 👋' : 'Crie sua conta e comece a pedir'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            {/* Tab switcher */}
            <div className="flex gap-1 bg-gray-100 p-1 rounded-xl mb-6">
              {(['login', 'register'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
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
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Nome</label>
                  <input
                    required
                    placeholder="Seu nome completo"
                    value={form.name}
                    onChange={(e) => setField('name', e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">E-mail</label>
                <input
                  required
                  type="email"
                  placeholder="voce@email.com"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Senha</label>
                <input
                  required
                  type="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setField('password', e.target.value)}
                  className={inputCls}
                />
              </div>
              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Telefone <span className="text-gray-400 normal-case font-normal">(opcional)</span></label>
                  <input
                    placeholder="(11) 99999-9999"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}
              <Button type="submit" className="w-full mt-3 !py-3 !text-sm !font-semibold" disabled={loading}>
                {loading ? 'Aguarde...' : tab === 'login' ? 'Entrar na conta' : 'Criar minha conta'}
              </Button>
            </form>
          </div>

          <p className="text-center text-xs text-gray-400 mt-5">
            É um restaurante?{' '}
            <a href="/restaurant/login" className="text-brand-500 font-semibold hover:underline">
              Acesse aqui
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}

const inputCls = 'w-full border border-gray-200 rounded-xl px-3 py-3 text-base text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500'
