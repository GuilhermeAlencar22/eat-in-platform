'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Utensils } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import toast from 'react-hot-toast'

function slugify(str: string) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40)
}

export default function RegisterPage() {
  const [form, setForm] = useState({
    restaurantName: '',
    slug: '',
    ownerName: '',
    email: '',
    password: '',
  })
  const [slugEdited, setSlugEdited] = useState(false)
  const [loading, setLoading] = useState(false)
  const login = useAuthStore((s) => s.login)
  const router = useRouter()

  function set(field: string, value: string) {
    setForm((prev) => {
      const next = { ...prev, [field]: value }
      if (field === 'restaurantName' && !slugEdited) {
        next.slug = slugify(value)
      }
      return next
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const { data } = await api.post('/auth/register', form)
      login(data.token, data.staff)
      toast.success('Restaurante criado!')
      router.push('/restaurant/dashboard')
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao cadastrar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md mb-2">
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-gray-400 hover:text-gray-700 transition-colors">
          ← Voltar
        </Link>
      </div>
      <Link href="/" className="flex flex-col items-center mb-8 group">
        <div className="w-14 h-14 bg-gray-900 rounded-2xl flex items-center justify-center mb-4 shadow-lg group-hover:bg-gray-800 transition-colors">
          <Utensils size={24} className="text-white" />
        </div>
        <h1 className="text-2xl font-extrabold text-gray-900">Eat In</h1>
        <p className="text-gray-500 text-sm mt-1">Cadastre seu restaurante e comece agora</p>
      </Link>

      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field
              label="Nome do restaurante"
              value={form.restaurantName}
              onChange={(v) => set('restaurantName', v)}
              placeholder="Ex: Cantina do João"
              required
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                URL do cardápio
              </label>
              <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-gray-900 focus-within:border-transparent transition-all">
                <span className="px-3 py-2.5 bg-gray-50 text-gray-400 text-sm border-r border-gray-200 select-none whitespace-nowrap">
                  eatin.app/menu/
                </span>
                <input
                  value={form.slug}
                  onChange={(e) => {
                    setSlugEdited(true)
                    set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                  }}
                  placeholder="meu-restaurante"
                  required
                  className="flex-1 px-3 py-2.5 text-sm focus:outline-none bg-white min-w-0"
                />
              </div>
            </div>

            <div className="border-t border-gray-100 pt-4 space-y-4">
              <Field
                label="Seu nome"
                value={form.ownerName}
                onChange={(v) => set('ownerName', v)}
                placeholder="Nome do proprietário"
                required
              />
              <Field
                label="E-mail"
                type="email"
                value={form.email}
                onChange={(v) => set('email', v)}
                placeholder="voce@email.com"
                required
              />
              <Field
                label="Senha"
                type="password"
                value={form.password}
                onChange={(v) => set('password', v)}
                placeholder="Mínimo 6 caracteres"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gray-900 hover:bg-gray-800 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50"
            >
              {loading ? 'Criando...' : 'Criar restaurante'}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-gray-400 mt-5">
          Já tem conta?{' '}
          <Link href="/restaurant/login" className="text-gray-900 font-semibold hover:underline">
            Entrar
          </Link>
        </p>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  required,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  required?: boolean
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all"
      />
    </div>
  )
}
