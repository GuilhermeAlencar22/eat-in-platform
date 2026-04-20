import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Customer } from '@eatin/shared'

interface CustomerAuthStore {
  customer: Customer | null
  token: string | null
  isAuthenticated: () => boolean
  login: (token: string, customer: Customer) => void
  logout: () => void
  updateCashback: (cashback: number) => void
  updateAddress: (address: Pick<Customer, 'deliveryStreet' | 'deliveryNumber' | 'deliveryZipCode' | 'deliveryComplement' | 'deliveryReference'>) => void
}

export const useCustomerAuth = create<CustomerAuthStore>()(
  persist(
    (set, get) => ({
      customer: null,
      token: null,

      isAuthenticated: () => !!get().token && !!get().customer,

      login: (token, customer) => {
        localStorage.setItem('eatin:customer-token', token)
        document.cookie = `eatin:customer-token=${token}; path=/; max-age=604800`
        set({ token, customer })
      },

      logout: () => {
        localStorage.removeItem('eatin:customer-token')
        document.cookie = 'eatin:customer-token=; path=/; max-age=0'
        set({ token: null, customer: null })
      },

      updateCashback: (cashback) => {
        const c = get().customer
        if (c) set({ customer: { ...c, cashback } })
      },

      updateAddress: (address) => {
        const c = get().customer
        if (c) set({ customer: { ...c, ...address } })
      },
    }),
    { name: 'eatin-customer' }
  )
)
