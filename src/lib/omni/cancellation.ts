// 확정 예약 취소·환불 계산 — 「OMNI 매칭 연락처·취소환불 개발요청서」(2026-11-30) §3, §4.
// 견적 미리보기(취소 버튼)와 실제 환불 계산이 반드시 이 함수 하나를 쓴다.
// 백엔드 src/omni/shared 로 복사된다. 금액은 원 단위 정수, 반올림은 pricing.ts 와 같은 1원 미만 반올림.
import type { Session } from './types'
import { daysBetween, localDate, sessionTimeZone, workDate } from './zoned-date'

// ───────────── 정책(설정값) ─────────────

export interface CancellationTier {
  /** 근무일 기준 며칠 전부터(포함) 이 요율을 쓰는지. 큰 값부터 검사 */
  minDaysBefore: number
  ratePct: number
}

export interface CancellationPolicy {
  version: string
  /** minDaysBefore 내림차순. 0일(당일) 구간을 반드시 포함 */
  tiers: CancellationTier[]
  noShowRatePct: number
  /** 옴니가 유지하는 매칭 수수료 = 보상금 × retainedFeePct% */
  retainedFeePct: number
  /** 유지 수수료에 부가세 10%를 붙이는지 — 출시 전 확정 사항(요청서 §4 끝) */
  vatOnRetainedFee: boolean
}

/** 사용자 제시안 — 개발·검수 기준 (요청서 §3 "요율 적용 상태") */
export const POLICY_USER_PROPOSAL: CancellationPolicy = {
  version: 'OMNI-CXL-2026-11-A',
  tiers: [
    { minDaysBefore: 8, ratePct: 0 },
    { minDaysBefore: 4, ratePct: 30 },
    { minDaysBefore: 2, ratePct: 30 },
    { minDaysBefore: 1, ratePct: 50 },
    { minDaysBefore: 0, ratePct: 100 },
  ],
  noShowRatePct: 100,
  retainedFeePct: 30,
  vatOnRetainedFee: true,
}

/** 완화안 — 4~7일 전 20%. 채택 여부는 운영 결정 */
export const POLICY_RELAXED: CancellationPolicy = {
  ...POLICY_USER_PROPOSAL,
  version: 'OMNI-CXL-2026-11-B',
  tiers: POLICY_USER_PROPOSAL.tiers.map((t) => (t.minDaysBefore === 4 ? { ...t, ratePct: 20 } : t)),
}

export const CANCELLATION_POLICIES: Record<string, CancellationPolicy> = {
  [POLICY_USER_PROPOSAL.version]: POLICY_USER_PROPOSAL,
  [POLICY_RELAXED.version]: POLICY_RELAXED,
}

/** 신규 결제에 적용할 정책. 결제 시점에 이 version 을 예약에 저장하고, 취소 시 저장된 version 으로 계산한다 */
export const ACTIVE_CANCELLATION_POLICY_VERSION = POLICY_USER_PROPOSAL.version

export function policyByVersion(version: string): CancellationPolicy {
  const p = CANCELLATION_POLICIES[version]
  if (!p) throw new Error('UNKNOWN_CANCELLATION_POLICY: ' + version)
  return p
}

// ───────────── 산식 ─────────────

function int(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(field + ': non-negative safe integer required')
  }
  return value
}

/** amount × pct% , 1원 미만 반올림 (pricing.ts quote 와 같은 단수 처리) */
export function percentOf(amount: number, pct: number): number {
  return Math.floor((amount * pct + 50) / 100)
}

/** pricing.ts quote() 와 같은 산식 — 런타임 import 없이 쓰기 위해 옮겨 둔다 (테스트가 일치를 검증) */
function chargeOf(workKrw: number) {
  const fee = percentOf(workKrw, 30)
  const vat = percentOf(fee, 10)
  return { workKrw, feeKrw: fee, vatKrw: vat, chargeKrw: workKrw + fee + vat }
}

export function rateForDaysBefore(policy: CancellationPolicy, daysBefore: number): number {
  if (daysBefore < 0) throw new RangeError('work day already passed')
  for (const t of policy.tiers) if (daysBefore >= t.minDaysBefore) return t.ratePct
  throw new Error('policy has no tier for ' + daysBefore)
}

// ───────────── 입력 ─────────────

/** 예약의 근무일 1일분 — 같은 날 세션이 여러 개면 합산해 한 줄로 */
export interface BookedDay {
  /** 근무일 'YYYY-MM-DD' (sessionTimeZone 기준) */
  date: string
  timeZone: string
  /** 그날 약정한 통역료 */
  workKrw: number
  /** 이미 수행 완료(또는 시작)한 날 — 취소 대상이 될 수 없고 수행분으로 정산 */
  performed?: boolean
  sessionIds: string[]
}

/** 세션 + 세션별 약정 통역료 → 근무일 목록 */
export function bookedDays(
  sessions: Pick<Session, 'id' | 'startsAt' | 'timezone' | 'place'>[],
  workBySession: Record<string, number>,
  performedSessionIds: string[] = [],
): BookedDay[] {
  const byDate = new Map<string, BookedDay>()
  for (const s of sessions) {
    const date = workDate(s)
    const day = byDate.get(date) ?? { date, timeZone: sessionTimeZone(s), workKrw: 0, performed: false, sessionIds: [] }
    day.workKrw += int(workBySession[s.id], 'workBySession.' + s.id)
    day.sessionIds.push(s.id)
    if (performedSessionIds.includes(s.id)) day.performed = true
    byDate.set(date, day)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export type CancelCause =
  | 'CLIENT'            // 의뢰사 사정
  | 'CLIENT_NO_SHOW'    // 의뢰사 노쇼 — 100%
  | 'INTERPRETER'       // 통역사 사정 — 대체 미선택 시 전액 환불
  | 'DISPUTED'          // 귀책·수행 여부 다툼 — 정산 보류

/** 경비(식대·교통·항공·숙박) — 통역료 취소율을 적용하지 않고 별도 정산 */
export interface ExpenseSettlement {
  /** 플랫폼이 의뢰사에게서 받은 경비 중 취소 대상 날짜분 */
  collectedKrw: number
  /** 의뢰사가 사전 승인하고 통역사가 대납했으며 증빙상 환불받지 못한 실제 금액 */
  unrecoverableAdvanceKrw: number
}

export interface CancellationInput {
  policy: CancellationPolicy
  days: BookedDay[]
  /** 취소할 근무일들 */
  cancelDates: string[]
  /** 취소 접수 시각 (서버 기록 시각) */
  receivedAt: string
  cause: CancelCause
  expense?: ExpenseSettlement
}

// ───────────── 결과 ─────────────

export interface CancelledDayLine {
  date: string
  timeZone: string
  daysBefore: number
  ratePct: number
  workKrw: number
  /** 통역사 보상금 = 약정 통역료 × 취소율 */
  compensationKrw: number
  /** 옴니 유지 수수료 = 보상금 × 30% */
  retainedFeeKrw: number
  retainedFeeVatKrw: number
}

export interface CancellationResult {
  status: 'OK' | 'HOLD'
  policyVersion: string
  cause: CancelCause
  isFullCancellation: boolean
  lines: CancelledDayLine[]
  /** 최초 결제액(통역료+수수료+부가세, 경비 제외) */
  originalChargeKrw: number
  /** 남는(취소하지 않은·수행한) 근무일의 결제액 */
  remainingChargeKrw: number
  compensationKrw: number
  retainedFeeKrw: number
  retainedFeeVatKrw: number
  /** 의뢰사 최종 부담액(통역료 부분) = 남은 날 결제액 + 보상금 + 유지 수수료 + 부가세 */
  clientBurdenKrw: number
  /** 경비 정산: 환불할 경비, 통역사에게 지급할 대납 실비 */
  expenseRefundKrw: number
  expenseReimburseKrw: number
  /** 의뢰사 환불 예정액 (통역료 부분 + 경비 부분). 카드수수료는 차감하지 않는다 */
  refundKrw: number
  /** 취소된 날의 통역사 지급 대상 보상금(원천세 공제 전) */
  interpreterPayoutKrw: number
  /** 다음 연락처 공개 계산에 쓸 남은 근무일 */
  remainingDates: string[]
}

export function cancellationQuote(input: CancellationInput): CancellationResult {
  const { policy, days, cause } = input
  if (!days.length) throw new Error('NO_BOOKED_DAYS')
  const targets = new Set(input.cancelDates)
  if (!targets.size) throw new Error('NO_CANCEL_DATES')
  for (const d of targets) {
    const day = days.find((x) => x.date === d)
    if (!day) throw new Error('NOT_A_BOOKED_DAY: ' + d)
    if (day.performed) throw new Error('ALREADY_PERFORMED: ' + d)
  }

  const originalWork = days.reduce((sum, d) => sum + int(d.workKrw, 'workKrw'), 0)
  const original = chargeOf(originalWork)
  const remainingDays = days.filter((d) => !targets.has(d.date))
  const remaining = chargeOf(remainingDays.reduce((sum, d) => sum + d.workKrw, 0))

  const lines: CancelledDayLine[] = days.filter((d) => targets.has(d.date)).map((d) => {
    const daysBefore = daysBetween(localDate(input.receivedAt, d.timeZone), d.date)
    if (daysBefore < 0) throw new Error('ALREADY_PERFORMED: ' + d.date)
    // 노쇼는 근무일 당일에만 처리한다 (미래 근무일을 노쇼 100%로 취소하지 못하게)
    if (cause === 'CLIENT_NO_SHOW' && daysBefore > 0) throw new Error('NO_SHOW_ONLY_ON_WORK_DAY: ' + d.date)
    let ratePct: number
    if (cause === 'INTERPRETER') ratePct = 0
    else if (cause === 'CLIENT_NO_SHOW') ratePct = policy.noShowRatePct
    else ratePct = rateForDaysBefore(policy, daysBefore)
    const compensationKrw = percentOf(d.workKrw, ratePct)
    const retainedFeeKrw = percentOf(compensationKrw, policy.retainedFeePct)
    const retainedFeeVatKrw = policy.vatOnRetainedFee ? percentOf(retainedFeeKrw, 10) : 0
    return { date: d.date, timeZone: d.timeZone, daysBefore, ratePct, workKrw: d.workKrw, compensationKrw, retainedFeeKrw, retainedFeeVatKrw }
  })

  const sum = (k: 'compensationKrw' | 'retainedFeeKrw' | 'retainedFeeVatKrw') => lines.reduce((s, l) => s + l[k], 0)
  const compensationKrw = sum('compensationKrw')
  const retainedFeeKrw = sum('retainedFeeKrw')
  const retainedFeeVatKrw = sum('retainedFeeVatKrw')
  const clientBurdenKrw = remaining.chargeKrw + compensationKrw + retainedFeeKrw + retainedFeeVatKrw

  const collected = int(input.expense?.collectedKrw ?? 0, 'expense.collectedKrw')
  const advance = int(input.expense?.unrecoverableAdvanceKrw ?? 0, 'expense.unrecoverableAdvanceKrw')
  if (advance > collected) throw new RangeError('unrecoverableAdvanceKrw exceeds collectedKrw')

  const hold = cause === 'DISPUTED'
  return {
    status: hold ? 'HOLD' : 'OK',
    policyVersion: policy.version,
    cause,
    isFullCancellation: remainingDays.length === 0,
    lines,
    originalChargeKrw: original.chargeKrw,
    remainingChargeKrw: remaining.chargeKrw,
    compensationKrw,
    retainedFeeKrw,
    retainedFeeVatKrw,
    clientBurdenKrw,
    expenseRefundKrw: hold ? 0 : collected - advance,
    expenseReimburseKrw: hold ? 0 : advance,
    refundKrw: hold ? 0 : original.chargeKrw - clientBurdenKrw + collected - advance,
    interpreterPayoutKrw: hold ? 0 : compensationKrw,
    remainingDates: remainingDays.map((d) => d.date),
  }
}

// ───────────── 중복 환불 방지 ─────────────

/** 같은 예약·같은 대상 근무일 취소는 같은 키 → 서버는 이 키에 유니크 제약을 두고 재전송 시 기존 건을 돌려준다 */
export function cancellationKey(bookingId: string, cancelDates: string[]): string {
  return `${bookingId}:${[...new Set(cancelDates)].sort().join(',')}`
}

export type RefundState = 'REQUESTED' | 'REFUND_PENDING' | 'REFUNDED' | 'FAILED' | 'HOLD'

/** PG 응답에 따른 환불 상태 전이. 완료된 건은 다시 바뀌지 않는다 */
export function nextRefundState(current: RefundState, pg: 'SENT' | 'TIMEOUT' | 'SUCCEEDED' | 'FAILED'): RefundState {
  if (current === 'REFUNDED' || current === 'HOLD') return current
  if (pg === 'SUCCEEDED') return 'REFUNDED'
  if (pg === 'FAILED') return current === 'REFUND_PENDING' || current === 'REQUESTED' ? 'FAILED' : current
  // 전송됨·응답 지연은 PG 조회로 확정할 때까지 대기. 재요청하지 않는다
  return 'REFUND_PENDING'
}
