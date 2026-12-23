// 운영자가 확인해야 할 예약 상태 (명세 §9.3 운영 콘솔)
import type { Booking } from '@/lib/api/omni'
import { OPEN_EXTENSION_STATES } from './fieldwork'

const HOUR = 3600000

export function bookingAlerts(b: Booking, now: number): string[] {
  const out: string[] = []
  if (b.issues.some((i) => i.state === 'OPEN')) out.push('이의')
  if (b.cancellations.some((c) => c.refundState === 'HOLD')) out.push('귀책 확인')
  if (b.cancellations.some((c) => c.refundState === 'FAILED' || c.refundState === 'REFUND_PENDING')) out.push('환불 확인')
  if (b.state !== 'CONFIRMED') return out
  if (b.extensions.some((x) => OPEN_EXTENSION_STATES.includes(x.state))) out.push('미확정 연장')
  for (const d of b.field) {
    const s = b.sessions.find((x) => x.id === d.sessionId)
    if (!s) continue
    const start = Date.parse(s.startsAt)
    const { reconfirmedAt, arrivedAt, startedAt, finishedAt, late } = d.status
    if (!arrivedAt && !startedAt && now > start) out.push('도착 기록 없음')
    else if (!arrivedAt && late) out.push('지각 예상')
    else if (!arrivedAt && !reconfirmedAt && now > start - 12 * HOUR) out.push('일정 미확인')
    if (arrivedAt && !d.verdict) out.push('출근 판정 필요')
    if (startedAt && !finishedAt && now > Date.parse(s.endsAt) + HOUR) out.push('종료 기록 없음')
  }
  return [...new Set(out)]
}
