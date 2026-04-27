'use client'

import { useState, useEffect, useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Settings, Download, X, Wifi, WifiOff, Minus, Plus, Copy, Check, ExternalLink, Receipt, Loader2, CheckCircle2, ArrowRightLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { RestaurantLayout } from '@/components/restaurant/RestaurantLayout'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils'
import toast from 'react-hot-toast'

const FRONTEND_URL = process.env.NEXT_PUBLIC_FRONTEND_URL

interface Table {
  id: string
  number: number
  label: string | null
  capacity: number
  isActive: boolean
  tableStatus: string
  sessionCode: string | null
  orders: { id: string; status: string; paymentStatus: string; total: number; billRequested: boolean }[]
}

interface BillItem { menuItemId: string; name: string; quantity: number; unitPrice: number; total: number }
interface CustomerBillGroup {
  customerId: string | null; guestId: string | null; customerName: string
  items: BillItem[]; subtotal: number
}
interface TableBill {
  tableId: string; tableNumber: number; tableLabel: string | null; tableStatus: string
  items: BillItem[]; subtotal: number; customerGroups: CustomerBillGroup[]
  deliveredOrders: { id: string }[]; inProgressOrders: { id: string; status: string; number: number }[]
}

export default function MesasPage() {
  const [tables, setTables] = useState<Table[]>([])
  const [loading, setLoading] = useState(true)
  const [configOpen, setConfigOpen] = useState(false)
  const [targetCount, setTargetCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [qrTable, setQrTable] = useState<Table | null>(null)
  const [copied, setCopied] = useState(false)
  const [billTable, setBillTable] = useState<Table | null>(null)
  const [bill, setBill] = useState<TableBill | null>(null)
  const [billLoading, setBillLoading] = useState(false)
  const [closingBill, setClosingBill] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [billClosed, setBillClosed] = useState<false | 'success' | 'already_paid'>(false)
  const [transferSource, setTransferSource] = useState<Table | null>(null)
  const [transferTargetId, setTransferTargetId] = useState('')
  const [transferring, setTransferring] = useState(false)
  const qrRef = useRef<HTMLDivElement>(null)
  const { user } = useAuthStore()

  async function openBill(table: Table) {
    setBillTable(table)
    setBill(null)
    setBillLoading(true)
    setConfirmClose(false)
    setBillClosed(false as false)
    try {
      const { data } = await api.get(`/tables/${table.id}/bill`)
      setBill(data)
    } catch (err: any) {
      if (err?.response?.status !== 404) toast.error('Erro ao carregar conta')
      setBill(null)
    } finally {
      setBillLoading(false)
    }
  }

  async function resetSession(table: Table) {
    try {
      const { data } = await api.post(`/tables/${table.id}/reset-session`)
      setTables((prev) => prev.map((t) =>
        t.id === table.id ? { ...t, sessionCode: data.sessionCode, tableStatus: 'OCCUPIED' } : t
      ))
    } catch {
      toast.error('Erro ao gerar token')
    }
  }

  async function closeBill() {
    if (!billTable || !bill) return
    setClosingBill(true)
    setConfirmClose(false)
    try {
      await api.post(`/tables/${billTable.id}/close-bill`, {})
      setBillClosed('success')
      loadTables()
    } catch (err: any) {
      const msg = err?.response?.data?.error ?? 'Erro ao fechar conta'
      if (err?.response?.status === 400 && msg.includes('Nenhum pedido')) {
        setBillClosed('already_paid')
        loadTables()
      } else {
        toast.error(msg)
      }
    } finally {
      setClosingBill(false)
    }
  }

  async function transferTable() {
    if (!transferSource || !transferTargetId) return
    setTransferring(true)
    try {
      await api.post(`/tables/${transferSource.id}/transfer`, { targetTableId: transferTargetId })
      toast.success('Mesa transferida com sucesso!')
      setTransferSource(null)
      setTransferTargetId('')
      loadTables()
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Erro ao transferir mesa')
    } finally {
      setTransferring(false)
    }
  }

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

  function tableUrl(table: Table) {
    return `${FRONTEND_URL}/menu/${user?.restaurant.slug}/mesa/${table.id}`
  }

  function copyLink(table: Table) {
    navigator.clipboard.writeText(tableUrl(table))
    setCopied(true)
    toast.success('Link copiado!')
    setTimeout(() => setCopied(false), 2000)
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
  const busyCount = activeTables.filter((t) => t.tableStatus !== 'FREE').length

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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeTables.map((table) => {
                const busy = table.tableStatus !== 'FREE'
                const url = tableUrl(table)
                return (
                  <div
                    key={table.id}
                    className={cn(
                      'bg-white rounded-2xl border-2 p-4 flex flex-col gap-3',
                      busy ? 'border-amber-200' : 'border-gray-100'
                    )}
                  >
                    {/* Table info */}
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        'w-12 h-12 rounded-xl flex items-center justify-center text-lg font-extrabold flex-shrink-0',
                        busy ? 'bg-amber-400 text-white' : 'bg-gray-100 text-gray-700'
                      )}>
                        {table.number}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-gray-900 text-sm truncate">
                          {table.label ?? `Mesa ${table.number}`}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {busy
                            ? <Wifi size={11} className="text-amber-500" />
                            : <WifiOff size={11} className="text-gray-300" />
                          }
                          <span className={cn('text-xs font-medium', busy ? 'text-amber-600' : 'text-gray-400')}>
                            {busy ? 'Ocupada' : 'Livre'}
                          </span>
                          <span className="text-gray-200 text-xs">·</span>
                          <span className="text-xs text-gray-400">{table.capacity} lugares</span>
                        </div>
                      </div>
                    </div>

                    {/* Link */}
                    <div className="bg-gray-50 rounded-xl px-3 py-2 flex items-center gap-2">
                      <span className="text-xs text-gray-500 truncate flex-1 font-mono">
                        /menu/{user?.restaurant.slug}/mesa/{table.id.slice(0, 8)}...
                      </span>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 text-gray-400 hover:text-gray-700 transition-colors flex-shrink-0"
                        title="Abrir link"
                      >
                        <ExternalLink size={13} />
                      </a>
                    </div>

                    {/* Actions — mesa ocupada */}
                    {busy && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => openBill(table)}
                          className="flex-1 flex items-center justify-center gap-1.5 bg-amber-500 text-white py-2 rounded-xl text-xs font-semibold hover:bg-amber-600 transition-colors"
                        >
                          <Receipt size={12} />
                          Ver conta
                        </button>
                        <button
                          onClick={() => { setTransferSource(table); setTransferTargetId('') }}
                          className="flex-1 flex items-center justify-center gap-1.5 border border-amber-300 text-amber-700 py-2 rounded-xl text-xs font-semibold hover:bg-amber-50 transition-colors"
                        >
                          <ArrowRightLeft size={12} />
                          Transferir
                        </button>
                      </div>
                    )}

                    {/* Token — ocupada: exibe código; livre: exibe botão "Gerar Token" */}
                    {busy ? (
                      table.sessionCode && (
                        <div className="flex items-center justify-between bg-brand-50 border border-brand-100 rounded-xl px-3 py-2.5">
                          <div>
                            <p className="text-[10px] text-brand-500 font-semibold uppercase tracking-wide leading-none mb-1">Token da mesa</p>
                            <p className="text-2xl font-extrabold text-brand-700 tracking-[0.2em] leading-none">{table.sessionCode}</p>
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="flex gap-2">
                        <button
                          onClick={() => openBill(table)}
                          className="flex-1 flex items-center justify-center gap-1.5 bg-gray-100 text-gray-600 py-2 rounded-xl text-xs font-semibold hover:bg-gray-200 transition-colors"
                        >
                          <Receipt size={12} />
                          Ver conta
                        </button>
                        <button
                          onClick={() => resetSession(table)}
                          className="flex-1 flex items-center justify-center gap-1.5 border border-brand-200 text-brand-600 py-2 rounded-xl text-xs font-semibold hover:bg-brand-50 transition-colors"
                        >
                          Gerar Token
                        </button>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        onClick={() => copyLink(table)}
                        className="flex-1 flex items-center justify-center gap-1.5 border border-gray-200 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                      >
                        {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                        Copiar link
                      </button>
                      <button
                        onClick={() => setQrTable(table)}
                        className="flex-1 flex items-center justify-center gap-1.5 bg-gray-900 text-white py-2 rounded-xl text-xs font-semibold hover:bg-gray-800 transition-colors"
                      >
                        <Download size={12} />
                        QR Code
                      </button>
                    </div>
                  </div>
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
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-bold text-gray-900">{qrTable.label ?? `Mesa ${qrTable.number}`}</h2>
                <p className="text-xs text-gray-400 mt-0.5">{qrTable.capacity} lugares</p>
              </div>
              <button onClick={() => setQrTable(null)} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>

            {/* QR Code */}
            <div ref={qrRef} className="flex justify-center mb-4">
              <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                <QRCodeSVG
                  value={tableUrl(qrTable)}
                  size={200}
                  level="M"
                  includeMargin={false}
                />
              </div>
            </div>

            {/* Link completo */}
            <div className="bg-gray-50 rounded-xl px-3 py-2.5 mb-4">
              <p className="text-[10px] text-gray-400 font-medium mb-1 uppercase tracking-wide">Link da mesa</p>
              <p className="text-xs text-gray-700 font-mono break-all leading-relaxed">
                {tableUrl(qrTable)}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => copyLink(qrTable)}
                className="flex-1 flex items-center justify-center gap-1.5 border border-gray-200 py-2.5 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
              >
                {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                Copiar
              </button>
              <button
                onClick={() => downloadQR(qrTable)}
                className="flex-1 flex items-center justify-center gap-1.5 bg-gray-900 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
              >
                <Download size={14} />
                Baixar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer modal */}
      {transferSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setTransferSource(null)}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-bold text-gray-900">Transferir mesa</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  De: {transferSource.label ?? `Mesa ${transferSource.number}`}
                </p>
              </div>
              <button onClick={() => setTransferSource(null)} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>

            <p className="text-sm text-gray-600 mb-3">Selecione a mesa de destino (apenas mesas livres):</p>

            <div className="space-y-2 max-h-56 overflow-y-auto mb-5">
              {activeTables
                .filter((t) => t.tableStatus === 'FREE' && t.id !== transferSource.id)
                .map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTransferTargetId(t.id)}
                    className={cn(
                      'w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-all',
                      transferTargetId === t.id
                        ? 'border-gray-900 bg-gray-50'
                        : 'border-gray-100 hover:border-gray-300'
                    )}
                  >
                    <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center font-extrabold text-gray-700 text-sm flex-shrink-0">
                      {t.number}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{t.label ?? `Mesa ${t.number}`}</p>
                      <p className="text-xs text-gray-400">{t.capacity} lugares · Livre</p>
                    </div>
                  </button>
                ))
              }
              {activeTables.filter((t) => t.tableStatus === 'FREE' && t.id !== transferSource.id).length === 0 && (
                <p className="text-center text-sm text-gray-400 py-6">Nenhuma mesa livre disponível.</p>
              )}
            </div>

            <div className="flex gap-2">
              <button onClick={() => setTransferSource(null)} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button
                onClick={transferTable}
                disabled={!transferTargetId || transferring}
                className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
              >
                {transferring ? <Loader2 size={14} className="animate-spin" /> : <ArrowRightLeft size={14} />}
                {transferring ? 'Transferindo...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bill modal */}
      {billTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setBillTable(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div
            className="relative bg-white rounded-2xl shadow-xl w-full max-w-md flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-gray-100 flex-shrink-0">
              <div>
                <h2 className="font-bold text-gray-900">
                  {billTable.label ?? `Mesa ${billTable.number}`}
                </h2>
                {bill && !billClosed ? (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {bill.items.length > 0
                      ? `${bill.customerGroups?.length > 1 ? `${bill.customerGroups.length} clientes · ` : ''}${formatCurrency(bill.subtotal)}`
                      : 'Resumo da mesa'
                    }
                  </p>
                ) : (
                  <p className="text-xs text-gray-400 mt-0.5">Resumo da mesa</p>
                )}
              </div>
              <button onClick={() => { setBillTable(null); setConfirmClose(false) }} className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-50">
                <X size={16} />
              </button>
            </div>

            {/* Closed state */}
            {billClosed ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
                <div className={cn(
                  'w-14 h-14 rounded-2xl flex items-center justify-center',
                  billClosed === 'success' ? 'bg-emerald-100' : 'bg-amber-100',
                )}>
                  <CheckCircle2 size={28} className={billClosed === 'success' ? 'text-emerald-600' : 'text-amber-600'} />
                </div>
                <div>
                  <p className="font-bold text-gray-900">
                    {billClosed === 'success' ? 'Conta encerrada com sucesso' : 'Conta já estava encerrada'}
                  </p>
                  <p className="text-sm text-gray-400 mt-1">
                    {billClosed === 'success' ? 'Mesa liberada.' : 'Todos os pedidos já foram pagos.'}
                  </p>
                </div>
                <button
                  onClick={() => { setBillTable(null); setBillClosed(false as false) }}
                  className="mt-2 px-6 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
                >
                  Fechar
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {billLoading ? (
                    <div className="flex items-center justify-center py-10">
                      <Loader2 size={22} className="animate-spin text-gray-400" />
                    </div>
                  ) : !bill ? (
                    <div className="text-center py-10 text-sm text-gray-400">Nenhum pedido encontrado para esta mesa.</div>
                  ) : (
                    <>
                      {/* In-progress orders warning */}
                      {bill.inProgressOrders.length > 0 && (
                        <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 text-sm text-amber-800">
                          {bill.inProgressOrders.length} pedido{bill.inProgressOrders.length > 1 ? 's' : ''} ainda em andamento — não incluído na conta.
                        </div>
                      )}

                      {bill.items.length === 0 ? (
                        <div className="text-center py-6 text-sm text-gray-400">Nenhum item entregue ainda</div>
                      ) : (bill.customerGroups ?? []).length > 1 ? (
                        // Multiple customers — grouped view
                        <div className="space-y-3">
                          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Pedidos por cliente</p>
                          {bill.customerGroups.filter((g) => g.items.length > 0).map((group) => (
                            <div key={group.customerId ?? group.guestId ?? group.customerName} className="bg-gray-50 rounded-xl overflow-hidden">
                              <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between">
                                <span className="text-sm font-semibold text-gray-700">{group.customerName}</span>
                                <span className="text-sm font-bold text-gray-900">{formatCurrency(group.subtotal)}</span>
                              </div>
                              <div className="px-4 py-3 space-y-1.5">
                                {group.items.map((item) => (
                                  <div key={`${item.menuItemId}-${item.unitPrice}`} className="flex items-center justify-between text-sm">
                                    <span className="text-gray-600"><span className="font-medium">{item.quantity}x</span> {item.name}</span>
                                    <span className="text-gray-700">{formatCurrency(item.total)}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        // Single customer or ungrouped
                        <div className="bg-gray-50 rounded-xl overflow-hidden">
                          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
                            <Receipt size={13} className="text-gray-500" />
                            <span className="text-sm font-semibold text-gray-700">Itens entregues</span>
                          </div>
                          <div className="px-4 py-3 space-y-2">
                            {bill.items.map((item) => (
                              <div key={`${item.menuItemId}-${item.unitPrice}`} className="flex items-center justify-between text-sm">
                                <span className="text-gray-700">
                                  <span className="font-semibold">{item.quantity}x</span> {item.name}
                                </span>
                                <span className="font-semibold text-gray-800">{formatCurrency(item.total)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {bill && bill.items.length > 0 && (
                  <div className="p-5 border-t border-gray-100 space-y-3 flex-shrink-0">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 text-sm">Total</span>
                      <span className="font-extrabold text-xl text-gray-900">{formatCurrency(bill.subtotal)}</span>
                    </div>

                    {confirmClose ? (
                      // Confirmation step
                      <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                        <div>
                          <p className="text-sm font-bold text-gray-900">Confirmar fechamento da conta?</p>
                          <p className="text-xs text-gray-500 mt-0.5">Essa ação irá encerrar a mesa.</p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setConfirmClose(false)}
                            className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={closeBill}
                            disabled={closingBill}
                            className="flex-1 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:bg-gray-800 disabled:opacity-60 transition-all"
                          >
                            {closingBill
                              ? <Loader2 size={14} className="animate-spin" />
                              : <CheckCircle2 size={14} />
                            }
                            {closingBill ? 'Processando...' : 'Confirmar'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmClose(true)}
                        className="w-full bg-gray-900 text-white rounded-xl py-3 font-bold text-sm flex items-center justify-center gap-2 hover:bg-gray-800 transition-all"
                      >
                        <CheckCircle2 size={16} />
                        Marcar como pago
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </RestaurantLayout>
  )
}
