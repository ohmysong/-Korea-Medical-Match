import { useState } from 'react'
import { errorMessage } from '@/components/omni/ui'

/** 버튼 하나의 처리 중 표시와 오류 문구. 실패해도 최신 상태를 다시 읽는다 */
export function useAction(onChanged: () => void) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  async function run(key: string, fn: () => Promise<unknown>): Promise<boolean> {
    setBusy(key)
    setErr('')
    try {
      await fn()
      return true
    } catch (e) {
      setErr(errorMessage(e, '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
      return false
    } finally {
      setBusy('')
      onChanged()
    }
  }
  return { busy, err, run }
}
