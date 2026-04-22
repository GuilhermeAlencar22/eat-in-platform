'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Utensils, ChevronRight, Clock, Coins, History, Trophy, Ticket, Star, Users, ArrowRight } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { api, imgUrl } from '@/lib/api'
import { useCartStore } from '@/store/cart'
import { useCustomerAuth } from '@/store/customerAuth'
import { CustomerAuthModal } from '@/components/customer/CustomerAuthModal'
import { PageLoader } from '@/components/ui/Spinner'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils'

interface TablePageProps {
  params: Promise<{ slug: string; tableId: string }>
}

const BENEFITS = [
  { icon: Coins, color: 'text-amber-500 bg-amber-50', label: '2% de cashback', desc: 'Em todo pedido pago' },
  { icon: History, color: 'text-blue-500 bg-blue-50', label: 'Histórico de pedidos', desc: 'Acompanhe seus pedidos' },
  { icon: Trophy, color: 'text-purple-500 bg-purple-50', label: 'Ranking Bronze → Ouro', desc: 'Suba de nível e ganhe mais' },
  { icon: Ticket, color: 'text-emerald-500 bg-emerald-50', label: 'Cupons e promoções', desc: 'Ofertas exclusivas para membros' },
  { icon: Star, color: 'text-rose-500 bg-rose-50', label: 'Acesso a eventos', desc: 'Jantares especiais e lançamentos' },
  { icon: Users, color: 'text-indigo-500 bg-indigo-50', label: 'Dividir a conta', desc: 'Pague separado facilmente' },
]

export default function TableLandingPage({ params: paramsPromise }: TablePageProps) {
  const [table, setTable] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login')
  const [showBenefits, setShowBenefits] = useState(false)
  const [slug, setSlug] = useState('')
  const [tableId, setTableId] = useState('')

  const router = useRouter()
  const setContext = useCartStore((s) => s.setContext)
  const { customer, isAuthenticated } = useCustomerAuth()

  useEffect(() => {
    paramsPromise.then(({ slug, tableId }) => {
      setSlug(slug)
      setTableId(tableId)
    })
  }, [paramsPromise])

  useEffect(() => {
    if (!slug || !tableId) return
    api.get(`/menu/${slug}/table/${tableId}`)
      .then(({ data }) => {
        setTable(data)
        setContext(data.restaurant.id, data.id)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [slug, tableId, setContext])

  // After login, proceed directly to menu
  useEffect(() => {
    if (authOpen) return
    if (isAuthenticated() && table) {
      // already authenticated after modal closed — go to menu
    }
  }, [authOpen, isAuthenticated, table])

  function goToMenu() {
    router.push(`/menu/${slug}?table=${tableId}`)
  }

  function openAuth(tab: 'login' | 'register') {
    setAuthTab(tab)
    setAuthOpen(true)
  }

  if (loading) return <PageLoader />

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-6">
        <div className="text-center">
          <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Utensils size={28} className="text-red-400" />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Mesa não encontrada</h2>
          <p className="text-gray-500 mt-2">O QR Code pode estar desatualizado.</p>
        </div>
      </div>
    )
  }


  const loggedIn = isAuthenticated()

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        {/* Restaurant branding */}
        {imgUrl(table.restaurant.logo) && (
          <div className="relative w-20 h-20 mx-auto mb-5 rounded-3xl overflow-hidden border border-gray-100 shadow-lg">
            <Image src={imgUrl(table.restaurant.logo)!} alt={table.restaurant.name} fill className="object-cover" sizes="80px" />
          </div>
        )}

        <div className="text-center mb-6">
          <p className="text-sm text-brand-500 font-semibold mb-1">Bem-vindo a</p>
          <h1 className="text-3xl font-extrabold text-gray-900">{table.restaurant.name}</h1>
          <div className="inline-flex items-center gap-2 bg-white border border-gray-200 rounded-2xl px-5 py-2.5 mt-3 shadow-sm">
            <Utensils size={16} className="text-brand-500" />
            <span className="font-bold text-gray-800">{table.label ?? `Mesa ${table.number}`}</span>
            <span className="text-gray-400 text-sm">· {table.capacity} lugares</span>
          </div>
        </div>

        {/* LOGGED IN: vai direto */}
        {loggedIn ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="bg-brand-50 border border-brand-100 rounded-2xl px-4 py-3 flex items-center gap-3 mb-5">
              <div className="w-9 h-9 bg-brand-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Coins size={16} className="text-brand-600" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold text-brand-800">Olá, {customer!.name}!</p>
                <p className="text-xs text-brand-500">
                  Saldo: <span className="font-semibold">{formatCurrency(customer!.cashback)}</span> de cashback
                </p>
              </div>
            </div>

            <Button className="w-full" size="lg" onClick={goToMenu}>
              Ver cardápio
              <ChevronRight size={18} />
            </Button>
          </motion.div>
        ) : (
          /* NOT LOGGED IN: incentivo de login */
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            {/* Benefits toggle */}
            <div className="bg-white border border-gray-100 rounded-3xl shadow-sm overflow-hidden">
              <button
                onClick={() => setShowBenefits((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-4"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 bg-amber-50 rounded-xl flex items-center justify-center">
                    <Star size={15} className="text-amber-500" />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-gray-900">Faça parte do Eat In</p>
                    <p className="text-xs text-gray-400">Cashback, ranking, cupons e mais</p>
                  </div>
                </div>
                <ArrowRight
                  size={16}
                  className={cn('text-gray-400 transition-transform', showBenefits && 'rotate-90')}
                />
              </button>

              <AnimatePresence>
                {showBenefits && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="px-5 pb-4 grid grid-cols-2 gap-2.5 border-t border-gray-50 pt-4">
                      {BENEFITS.map((b) => (
                        <div key={b.label} className="flex items-start gap-2">
                          <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5', b.color)}>
                            <b.icon size={13} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-gray-800 leading-tight">{b.label}</p>
                            <p className="text-[10px] text-gray-400 leading-tight mt-0.5">{b.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Auth buttons */}
            <div className="flex gap-2">
              <button
                onClick={() => openAuth('login')}
                className="flex-1 py-3 border-2 border-brand-500 text-brand-600 rounded-2xl text-sm font-bold hover:bg-brand-50 transition-colors"
              >
                Entrar
              </button>
              <button
                onClick={() => openAuth('register')}
                className="flex-1 py-3 bg-brand-500 text-white rounded-2xl text-sm font-bold hover:bg-brand-600 transition-colors"
              >
                Criar conta
              </button>
            </div>

            {/* Continue without login */}
            <button
              onClick={goToMenu}
              className="w-full text-center text-sm text-gray-400 hover:text-gray-600 py-2 transition-colors"
            >
              Continuar sem login →
            </button>
          </motion.div>
        )}

        {/* How it works (logged in) */}
        {loggedIn && (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 space-y-4 mt-4">
            {[
              { n: '1', label: 'Escolha seus pratos', desc: 'Navegue pelo menu completo' },
              { n: '2', label: 'Confirme seu pedido', desc: 'Revise e envie para a cozinha' },
              { n: '3', icon: Clock, label: 'Acompanhe em tempo real', desc: 'Veja quando fica pronto' },
            ].map((s) => (
              <div key={s.n ?? s.label} className="flex items-start gap-3">
                <div className="w-8 h-8 bg-brand-50 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5">
                  {s.icon ? <s.icon size={14} className="text-brand-600" /> : <span className="text-brand-600 font-bold text-sm">{s.n}</span>}
                </div>
                <div>
                  <p className="font-semibold text-gray-800 text-sm">{s.label}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <CustomerAuthModal
        open={authOpen}
        initialTab={authTab}
        onClose={() => {
          setAuthOpen(false)
          // If now authenticated after closing, go to menu
          if (isAuthenticated()) goToMenu()
        }}
      />
    </div>
  )
}
