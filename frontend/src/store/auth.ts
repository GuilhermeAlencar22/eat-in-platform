import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface AuthUser {
  id: string
  name: string
  email: string
  role: string
  restaurant: {
    id: string
    name: string
    slug: string
    isOpen: boolean
  }
}

interface AuthStore {
  user: AuthUser | null
  token: string | null
  isAuthenticated: () => boolean
  login: (token: string, user: AuthUser) => void
  logout: () => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,

      isAuthenticated: () => !!get().token && !!get().user,

      login: (token, user) => {
        localStorage.setItem('eatin:token', token)
        set({ token, user })
      },

      logout: () => {
        localStorage.removeItem('eatin:token')
        set({ token: null, user: null })
      },
    }),
    {
      name: 'eatin-auth',
    }
  )
)
