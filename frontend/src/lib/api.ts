import axios from 'axios'

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

/** Resolve uma URL de imagem — Cloudinary (https://...) passa direto; caminhos relativos ganham o prefixo da API. */
export function imgUrl(src?: string | null): string | null {
  if (!src) return null
  return src.startsWith('http') ? src : `${API_URL}${src}`
}

export const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    // Only inject staff token if no Authorization header was explicitly set
    if (!config.headers.Authorization) {
      const token = localStorage.getItem('eatin:token')
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    }
  }
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      const pathname = window.location.pathname
      if (pathname.startsWith('/restaurant') && pathname !== '/restaurant/login') {
        localStorage.removeItem('eatin:token')
        window.location.href = '/restaurant/login'
      }
    }
    return Promise.reject(err)
  }
)
