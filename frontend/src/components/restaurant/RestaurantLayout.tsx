'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { LayoutDashboard, ClipboardList, Utensils, BookOpen, LayoutGrid, LogOut } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/restaurant/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/restaurant/pedidos', icon: ClipboardList, label: 'Pedidos' },
  { href: '/restaurant/cozinha', icon: Utensils, label: 'Cozinha' },
  { href: '/restaurant/cardapio', icon: BookOpen, label: 'Cardápio' },
  { href: '/restaurant/mesas', icon: LayoutGrid, label: 'Mesas' },
]

export function RestaurantLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, logout } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace('/restaurant/login')
    }
  }, [isAuthenticated, router])

  if (!isAuthenticated()) return null

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-14 lg:w-56 flex flex-col bg-white border-r border-gray-100 flex-shrink-0">
        {/* Logo = nome do restaurante */}
        <div className="px-4 py-4 border-b border-gray-100">
          <p className="font-bold text-gray-900 text-sm truncate hidden lg:block leading-tight">
            {user?.restaurant.name ?? 'Eat In'}
          </p>
          <p className="font-bold text-gray-900 text-sm lg:hidden">
            {user?.restaurant.name?.slice(0, 2).toUpperCase() ?? 'EI'}
          </p>
        </div>

        {/* User info */}
        <div className="px-4 py-3 border-b border-gray-100 hidden lg:block">
          <p className="text-xs text-gray-400 truncate">{user?.name}</p>
          <p className="text-xs text-gray-500 mt-0.5 capitalize">{user?.role?.toLowerCase()}</p>
        </div>

        {/* Nav */}
        <nav className="flex-1 p-2 space-y-0.5 pt-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all text-sm',
                  active
                    ? 'bg-gray-900 text-white font-medium'
                    : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                )}
              >
                <Icon size={16} className="flex-shrink-0" />
                <span className="font-medium hidden lg:block">{item.label}</span>
              </Link>
            )
          })}
        </nav>

        {/* Logout */}
        <div className="p-2 border-t border-gray-100">
          <button
            onClick={() => { logout(); router.push('/restaurant/login') }}
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-all w-full text-sm"
          >
            <LogOut size={16} className="flex-shrink-0" />
            <span className="hidden lg:block">Sair</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-hidden flex flex-col">
        {children}
      </main>
    </div>
  )
}
