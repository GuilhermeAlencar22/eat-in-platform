import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MenuItem, CartItem } from '@eatin/shared'

interface CartStore {
  restaurantId: string | null
  tableId: string | null
  customerName: string
  items: CartItem[]
  setContext: (restaurantId: string, tableId: string) => void
  setCustomerName: (name: string) => void
  addItem: (menuItem: MenuItem, notes?: string, effectivePrice?: number) => void
  removeItem: (menuItemId: string) => void
  updateQuantity: (menuItemId: string, quantity: number) => void
  clearCart: () => void
  total: () => number
  itemCount: () => number
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      restaurantId: null,
      tableId: null,
      customerName: '',
      items: [],

      setContext: (restaurantId, tableId) => set({ restaurantId, tableId }),
      setCustomerName: (name) => set({ customerName: name }),

      addItem: (menuItem, notes = '', effectivePrice) => {
        const items = get().items
        const existing = items.find((i) => i.menuItem.id === menuItem.id && i.notes === notes)

        if (existing) {
          set({
            items: items.map((i) =>
              i.menuItem.id === menuItem.id && i.notes === notes
                ? { ...i, quantity: i.quantity + 1, effectivePrice: effectivePrice ?? i.effectivePrice }
                : i
            ),
          })
        } else {
          set({ items: [...items, { menuItem, quantity: 1, notes, effectivePrice }] })
        }
      },

      removeItem: (menuItemId) => {
        set({ items: get().items.filter((i) => i.menuItem.id !== menuItemId) })
      },

      updateQuantity: (menuItemId, quantity) => {
        if (quantity <= 0) {
          set({ items: get().items.filter((i) => i.menuItem.id !== menuItemId) })
        } else {
          set({
            items: get().items.map((i) =>
              i.menuItem.id === menuItemId ? { ...i, quantity } : i
            ),
          })
        }
      },

      clearCart: () => set({ items: [] }),

      total: () =>
        get().items.reduce((sum, item) => sum + (item.effectivePrice ?? item.menuItem.price) * item.quantity, 0),

      itemCount: () => get().items.reduce((sum, item) => sum + item.quantity, 0),
    }),
    {
      name: 'eatin-cart',
      partialize: (state) => ({
        items: state.items,
        restaurantId: state.restaurantId,
        tableId: state.tableId,
        customerName: state.customerName,
      }),
    }
  )
)
