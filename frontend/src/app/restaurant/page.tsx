'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/auth'
import { PageLoader } from '@/components/ui/Spinner'

export default function RestaurantIndexPage() {
  const { isAuthenticated, user } = useAuthStore()
  const router = useRouter()

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace('/restaurant/login')
    } else if (user?.role === 'KITCHEN') {
      router.replace('/restaurant/cozinha')
    } else {
      router.replace('/restaurant/dashboard')
    }
  }, [isAuthenticated, router, user?.role])

  return <PageLoader />
}
