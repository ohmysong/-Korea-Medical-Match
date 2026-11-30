// 시간대별 '근무일' 계산 — 취소율 경계와 연락처 공개 시각이 같은 규칙을 쓰도록 한곳에 둔다.
// 「OMNI 매칭 연락처·취소환불 개발요청서」(2026-11-30) §2 시간 경계: 국내는 한국 시간, 해외는 행사 현지 시간.
// 백엔드 src/omni/shared 로 복사되므로 런타임 import 없이 자족적으로 유지한다.
import type { Session } from './types'

export const KST = 'Asia/Seoul'
const DAY_MS = 86400000

/** 국내(KR) 세션은 한국 시간, 해외 세션은 세션에 저장된 현지 시간대 */
export function sessionTimeZone(session: Pick<Session, 'timezone' | 'place'>): string {
  if ((session.place?.country ?? 'KR').toUpperCase() === 'KR') return KST
  return session.timezone || KST
}

/** 순간(ISO 또는 Date) → 해당 시간대의 'YYYY-MM-DD' */
export function localDate(at: string | Date, timeZone: string): string {
  const d = typeof at === 'string' ? new Date(at) : at
  if (Number.isNaN(d.getTime())) throw new RangeError('invalid instant')
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

function dayNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) throw new RangeError('YYYY-MM-DD required: ' + date)
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS
}

/** later - earlier (일). 같은 날이면 0 */
export function daysBetween(earlier: string, later: string): number {
  return dayNumber(later) - dayNumber(earlier)
}

export function addDays(date: string, days: number): string {
  return new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10)
}

function offsetMinutes(timeZone: string, at: Date): number {
  const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(part)
  if (!m) return 0
  const v = Number(m[2]) * 60 + Number(m[3] ?? '0')
  return m[1] === '-' ? -v : v
}

/** 시간대 기준 그 날짜의 00:00 을 UTC ISO 로 (DST 전환일도 2회 보정) */
export function startOfLocalDay(date: string, timeZone: string): string {
  const naive = dayNumber(date) * DAY_MS
  let utc = naive - offsetMinutes(timeZone, new Date(naive)) * 60000
  utc = naive - offsetMinutes(timeZone, new Date(utc)) * 60000
  return new Date(utc).toISOString()
}

/** 세션 → 근무일(해당 시간대 기준 시작 날짜) */
export function workDate(session: Pick<Session, 'startsAt' | 'timezone' | 'place'>): string {
  return localDate(session.startsAt, sessionTimeZone(session))
}
