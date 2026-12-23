import { useEffect, useState } from 'react'

/** 버튼 노출 판단용 현재 시각. 30초마다 갱신한다 */
export function useNow(intervalMs = 30000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}
