import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MenuItem, CartItem, SelectedOption } from '@eatin/shared'

interface CartStore {
  restaurantId: string | null
  tableId: string | null
  sessionCode: string | null
  customerName: string
  items: CartItem[]
  setContext: (restaurantId: string, tableId: string) => void
  setSessionCode: (code: string) => void
  clearSession: () => void
  setCustomerName: (name: string) => void
  addItem: (menuItem: MenuItem, notes?: string, effectivePrice?: number, selectedOptions?: SelectedOption[]) => void
  removeItem: (menuItemId: string, notes?: string, selectedOptions?: SelectedOption[]) => void
  updateQuantity: (menuItemId: string, quantity: number, notes?: string, selectedOptions?: SelectedOption[]) => void
  clearCart: () => void
  total: () => number
  itemCount: () => number
}

function optionsKey(options?: SelectedOption[]): string {
  if (!options || options.length === 0) return ''
  return options.map((o) => `${o.optionId}:${o.itemId}`).sort().join('|')
}

function isSameCartItem(a: CartItem, b: { menuItemId: string; notes: string; selectedOptions?: SelectedOption[] }): boolean {
  return (
    a.menuItem.id === b.menuItemId &&
    (a.notes ?? '') === (b.notes ?? '') &&
    optionsKey(a.selectedOptions) === optionsKey(b.selectedOptions)
  )
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      restaurantId: null,
      tableId: null,
      sessionCode: null,
      customerName: '',
      items: [],

      setContext: (restaurantId, tableId) => set({ restaurantId, tableId }),
      setSessionCode: (code) => set({ sessionCode: code }),
      clearSession: () => set({ sessionCode: null }),
      setCustomerName: (name) => set({ customerName: name }),

      addItem: (menuItem, notes = '', effectivePrice, selectedOptions) => {
        const items = get().items
        const existing = items.find((i) => isSameCartItem(i, { menuItemId: menuItem.id, notes, selectedOptions }))

        if (existing) {
          set({
            items: items.map((i) =>
              isSameCartItem(i, { menuItemId: menuItem.id, notes, selectedOptions })
                ? { ...i, quantity: i.quantity + 1, effectivePrice: effectivePrice ?? i.effectivePrice }
                : i
            ),
          })
        } else {
          set({ items: [...items, { menuItem, quantity: 1, notes, effectivePrice, selectedOptions }] })
        }
      },

      removeItem: (menuItemId, notes, selectedOptions) => {
        set({
          items: get().items.filter(
            (i) => !isSameCartItem(i, { menuItemId, notes: notes ?? '', selectedOptions })
          ),
        })
      },

      updateQuantity: (menuItemId, quantity, notes, selectedOptions) => {
        if (quantity <= 0) {
          set({
            items: get().items.filter(
              (i) => !isSameCartItem(i, { menuItemId, notes: notes ?? '', selectedOptions })
            ),
          })
        } else {
          set({
            items: get().items.map((i) =>
              isSameCartItem(i, { menuItemId, notes: notes ?? '', selectedOptions })
                ? { ...i, quantity }
                : i
            ),
          })
        }
      },

      clearCart: () => set({ items: [], sessionCode: null }),

      total: () =>
        get().items.reduce((sum, item) => {
          const base = item.effectivePrice ?? item.menuItem.price
          const delta = (item.selectedOptions ?? []).reduce((s, o) => s + o.priceDelta, 0)
          return sum + (base + delta) * item.quantity
        }, 0),

      itemCount: () => get().items.reduce((sum, item) => sum + item.quantity, 0),
    }),
    {
      name: 'eatin-cart',
      partialize: (state) => ({
        items: state.items,
        restaurantId: state.restaurantId,
        tableId: state.tableId,
        sessionCode: state.sessionCode,
        customerName: state.customerName,
      }),
    }
  )
)
