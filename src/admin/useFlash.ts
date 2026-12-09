import { useEffect, useState } from 'react'

/** A short-lived confirmation message after a server-confirmed save. */
export function useFlash(): [string | null, (message: string | null) => void] {
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), 8000)
    return () => window.clearTimeout(timer)
  }, [message])
  return [message, setMessage]
}
