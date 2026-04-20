'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Utensils } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import toast from 'react-hot-toast'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const login = useAuthStore((s) => s.login)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const { data } = await api.post('/auth/login', { email, password })
      login(data.token, data.staff)
      if (data.staff.role === 'KITCHEN') {
        router.push('/restaurant/cozinha')
      } else {
        router.push('/restaurant/dashboard')
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Credenciais inválidas')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm mb-2">
        <a href="/" className="inline-flex items-center gap-1 text-sm text-gray-400 hover:text-gray-700 transition-colors">
          ← Voltar
        </a>
      </div>

      <div className="w-full max-w-sm">
        <div className="w-full max-w-sm">
          {/* Logo + título */}
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-gray-900 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
              <Utensils size={28} className="text-white" />
            </div>
            <h1 className="text-2xl font-extrabold text-gray-900">Eat In</h1>
            <p className="text-gray-500 text-sm mt-1 text-center">Gerencie seu restaurante com facilidade</p>
          </div>

          {/* Benefícios rápidos */}
          <div className="flex justify-center gap-4 mb-6">
            {['Pedidos ao vivo', 'Pagamento integrado', 'Dashboard'].map((b) => (
              <span key={b} className="text-xs text-gray-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-gray-400 inline-block" />
                {b}
              </span>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="text-sm font-semibold text-gray-900 mb-4">Acesso ao painel</h2>
            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@restaurante.com"
                  required
                  autoFocus
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Senha</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className={inputCls}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gray-900 hover:bg-gray-800 text-white font-semibold py-3 rounded-xl text-sm transition-colors disabled:opacity-50 mt-2"
              >
                {loading ? 'Entrando...' : 'Acessar painel'}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-gray-400 mt-5">
            Não tem conta?{' '}
            <Link href="/restaurant/cadastro" className="text-gray-900 font-semibold hover:underline">
              Cadastrar restaurante — grátis
            </Link>
          </p>
          <p className="text-center text-xs text-gray-400 mt-2">
            É cliente?{' '}
            <Link href="/client/login" className="text-gray-500 font-medium hover:text-gray-700">
              Acesse aqui
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

const inputCls = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all'
