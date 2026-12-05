import { useEffect, useState } from 'react'

/** Current time in ms, updated every `intervalMs`, for statuses that change when a deadline passes (expiry). */
export function useNow(intervalMs = 10_000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}
