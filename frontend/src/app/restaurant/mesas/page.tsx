'use client'

import { useState, useEffect, useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Settings, Download, X, Wifi, WifiOff, Minus, Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

const FRONTEND_URL = process.env.NEXT_PUBLIC_FRONTEND_URL ?? 'http://localhost:3000'

interface Table {
  id: string
  number: number
  label: string | null
  capacity: number
  isActive: boolean
  orders: { id: string; status: string }[]
}

export default function MesasPage() {
  const [tables, setTables] = useState<Table[]>([])
  const [loading, setLoading] = useState(true)
  const [configOpen, setConfigOpen] = useState(false)
  const [targetCount, setTargetCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [qrTable, setQrTable] = useState<Table | null>(null)
  const qrRef = useRef<HTMLDivElement>(null)
  const { user } = useAuthStore()

  async function loadTables() {
    try {
      const { data } = await api.get('/tables')
      setTables(data)
      setTargetCount(data.filter((t: Table) => t.isActive).length)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadTables() }, [])

  async function configureTables() {
    setSaving(true)
    try {
      const { data } = await api.post('/tables/configure', { count: targetCount })
      setTables(data)
      setConfigOpen(false)
      toast.success(`${targetCount} mesas configuradas`)
    } catch {
      toast.error('Erro ao configurar mesas')
    } finally {
      setSaving(false)
    }
  }

  function downloadQR(table: Table) {
    const svg = qrRef.current?.querySelector('svg')
    if (!svg) return

    const svgData = new XMLSerializer().serializeToString(svg)
    const canvas = document.createElement('canvas')
    const size = 400
    canvas.width = size
    canvas.height = size + 60

    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size, size + 60)

    const img = new Image()
    img.onload = () => {
      ctx.drawImage(img, 0, 0, size, size)
      ctx.fillStyle = '#111827'
      ctx.font = 'bold 22px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(table.label ?? `Mesa ${table.number}`, size / 2, size + 38)

      const a = document.createElement('a')
      a.download = `qrcode-mesa-${table.number}.png`
      a.href = canvas.toDataURL('image/png')
      a.click()
    }
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)))
  }

  const activeTables = tables.filter((t) => t.isActive)
  const busyCount = activeTables.filter((t) => (t.orders?.length ?? 0) > 0).length

  return (
    <RestaurantLayout>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 py-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-xl font-bold text-gray-900">Mesas</h1>
              <p className="text-sm text-gray-400 mt-0.5">
                {activeTables.length} mesas · {busyCount} ocupadas · {activeTables.length - busyCount} livres
              </p>
            </div>
            <button
              onClick={() => setConfigOpen(true)}
              className="flex items-center gap-2 border border-gray-200 px-4 py-2 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Settings size={15} />
              Configurar
            </button>
          </div>

          {loading ? (
            <div className="text-center text-gray-400 py-20 text-sm">Carregando...</div>
          ) : activeTables.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-gray-400 text-sm">Nenhuma mesa configurada.</p>
              <button onClick={() => setConfigOpen(true)} className="mt-4 text-gray-900 font-semibold text-sm hover:underline">
                Configurar mesas
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
              {activeTables.map((table) => {
                const busy = (table.orders?.length ?? 0) > 0
                return (
                  <button
                    key={table.id}
                    onClick={() => setQrTable(table)}
                    className={cn(
                      'flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all hover:scale-105 active:scale-100',
                      busy
                        ? 'border-amber-300 bg-amber-50'
                        : 'border-gray-100 bg-white hover:border-gray-200'
                    )}
                  >
                    {/* Circle */}
                    <div className={cn(
                      'w-12 h-12 rounded-full flex items-center justify-center text-lg font-extrabold',
                      busy ? 'bg-amber-400 text-white' : 'bg-gray-100 text-gray-700'
                    )}>
                      {table.number}
                    </div>
                    {/* Status */}
                    <div className="flex items-center gap-1">
                      {busy
                        ? <Wifi size={11} className="text-amber-500" />
                        : <WifiOff size={11} className="text-gray-300" />
                      }
                      <span className={cn(
                        'text-[11px] font-semibold',
                        busy ? 'text-amber-600' : 'text-gray-400'
                      )}>
                        {busy ? 'Ocupada' : 'Livre'}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Configure modal */}
      {configOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setConfigOpen(false)}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-bold text-gray-900">Configurar mesas</h2>
              <button onClick={() => setConfigOpen(false)} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>

            <p className="text-sm text-gray-500 mb-5">
              Define o número total de mesas. Mesas extras serão desativadas (histórico preservado).
            </p>

            <div className="flex items-center justify-center gap-6 mb-6">
              <button
                onClick={() => setTargetCount((c) => Math.max(1, c - 1))}
                className="w-10 h-10 rounded-full border-2 border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <Minus size={18} />
              </button>
              <span className="text-4xl font-extrabold text-gray-900 w-16 text-center tabular-nums">
                {targetCount}
              </span>
              <button
                onClick={() => setTargetCount((c) => Math.min(100, c + 1))}
                className="w-10 h-10 rounded-full border-2 border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <Plus size={18} />
              </button>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setConfigOpen(false)} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button
                onClick={configureTables}
                disabled={saving}
                className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code modal */}
      {qrTable && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setQrTable(null)}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-xs p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-bold text-gray-900">{qrTable.label ?? `Mesa ${qrTable.number}`}</h2>
                <p className="text-xs text-gray-400 mt-0.5">{qrTable.capacity} lugares</p>
              </div>
              <button onClick={() => setQrTable(null)} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>

            {/* QR Code */}
            <div ref={qrRef} className="flex justify-center mb-5">
              <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                <QRCodeSVG
                  value={`${FRONTEND_URL}/menu/${user.restaurant.slug}/mesa/${qrTable.id}`}
                  size={200}
                  level="M"
                  includeMargin={false}
                />
              </div>
            </div>

            <p className="text-center text-xs text-gray-400 mb-5 break-all">
              /menu/{user.restaurant.slug}/mesa/{qrTable.id.slice(0, 8)}...
            </p>

            <button
              onClick={() => downloadQR(qrTable)}
              className="w-full flex items-center justify-center gap-2 bg-gray-900 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
            >
              <Download size={15} />
              Baixar QR Code
            </button>
          </div>
        </div>
      )}
    </RestaurantLayout>
  )
}
