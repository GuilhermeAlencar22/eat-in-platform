function generateId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 21)
}

// Scoped per table so the same guest never leaks identity across different tables/restaurants
export function getOrCreateGuestId(tableId: string): string {
  if (typeof window === 'undefined') return ''
  const key = `eatin:guest-id:${tableId}`
  let id = localStorage.getItem(key)
  if (!id) {
    id = generateId()
    localStorage.setItem(key, id)
  }
  return id
}
