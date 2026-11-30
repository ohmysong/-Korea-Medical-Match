// 지정 의뢰·공고 지원·예약 확정 규칙 — 「OMNI 매칭 연락처·취소환불 개발요청서」(2026-11-30) §1.
// 가격 협의 기능 없음: 지정 의뢰 = 통역사 등록 요금, 공고 지원 = 통역사 제출 금액(1회).
// 자리 확정의 원자성(동시 확정 방지)은 서버가 공고 행 잠금 아래에서 decideConfirmation 을 호출해 보장한다.
// 백엔드 src/omni/shared 로 복사된다.
import type { Budget } from './types'

function percentOf(amount: number, pct: number) {
  return Math.floor((amount * pct + 50) / 100)
}

/** pricing.ts quote() 와 같은 총 결제예정액(통역료 + 수수료 30% + 수수료 부가세 10%) */
export function totalChargeKrw(workKrw: number): number {
  const fee = percentOf(workKrw, 30)
  return workKrw + fee + percentOf(fee, 10)
}

// ───────────── 예산 비교 (같은 기준끼리) ─────────────

/** 예산이 'WORK'(수수료 제외 통역료)인지 'TOTAL'(수수료·부가세 포함)인지에 맞춰 견적을 같은 기준으로 바꿔 비교 */
export function withinBudget(budget: Budget | null, workKrw: number): boolean {
  if (!budget) return true
  const comparable = budget.kind === 'TOTAL' ? totalChargeKrw(workKrw) : workKrw
  return comparable <= budget.capKrw
}

// ───────────── 후보 목록 (추천 + 지원자 합치기) ─────────────

export interface RecommendedCandidate {
  interpreterId: string
  rank: number
  /** 등록 요금 기준 약정 통역료. 단가 확인 필요 시 null */
  registeredWorkKrw: number | null
  /** 공고 관련 실제 프로필 근거 — 최대 3개 표시 */
  evidence: string[]
}

export interface Application {
  interpreterId: string
  /** 희망 통역료(1회 제시, 수정·재입찰 없음) */
  proposedWorkKrw: number
  submittedAt: string
}

export type CandidatePath = 'RECOMMENDED' | 'APPLIED' | 'BOTH'

export interface CandidateRow {
  interpreterId: string
  path: CandidatePath
  rank: number | null
  applied: boolean
  /** 적용 견적: 지원했으면 제출 금액, 아니면 등록 요금 */
  appliedQuoteSource: 'APPLICATION' | 'REGISTERED' | null
  workKrw: number | null
  /** 목록 우선 표시 금액: 수수료·부가세 포함 총 결제예정액 */
  totalChargeKrw: number | null
  evidence: string[]
}

export type CandidateSort = 'RECOMMENDED' | 'TOTAL_ASC'

/** 동일 통역사가 두 경로에 모두 있으면 한 행으로. 추천 순위와 무관하게 의뢰사가 고른다 */
export function mergeCandidates(
  recommended: RecommendedCandidate[],
  applications: Application[],
  sort: CandidateSort = 'RECOMMENDED',
): CandidateRow[] {
  const rows = new Map<string, CandidateRow>()
  for (const r of recommended) {
    rows.set(r.interpreterId, {
      interpreterId: r.interpreterId, path: 'RECOMMENDED', rank: r.rank, applied: false,
      appliedQuoteSource: r.registeredWorkKrw === null ? null : 'REGISTERED',
      workKrw: r.registeredWorkKrw,
      totalChargeKrw: r.registeredWorkKrw === null ? null : totalChargeKrw(r.registeredWorkKrw),
      evidence: r.evidence.slice(0, 3),
    })
  }
  for (const a of applications) {
    const prev = rows.get(a.interpreterId)
    rows.set(a.interpreterId, {
      interpreterId: a.interpreterId,
      path: prev ? 'BOTH' : 'APPLIED',
      rank: prev?.rank ?? null,
      applied: true,
      appliedQuoteSource: 'APPLICATION',
      workKrw: a.proposedWorkKrw,
      totalChargeKrw: totalChargeKrw(a.proposedWorkKrw),
      evidence: prev?.evidence ?? [],
    })
  }
  const list = [...rows.values()]
  const byRank = (a: CandidateRow, b: CandidateRow) => (a.rank ?? Infinity) - (b.rank ?? Infinity)
  if (sort === 'TOTAL_ASC') {
    return list.sort((a, b) => (a.totalChargeKrw ?? Infinity) - (b.totalChargeKrw ?? Infinity) || byRank(a, b))
  }
  return list.sort(byRank)
}

// ───────────── 지원 ─────────────

export type PostingState = 'DRAFT' | 'OPEN' | 'CLOSED' | 'WITHDRAWN'

export interface Posting {
  id: string
  state: PostingState
  headcount: number
  /** 확정된 통역사 id */
  confirmedInterpreterIds: string[]
  budget: Budget | null
}

/** 공고 지원 검증 — 1회만, 열린 공고에만. 예산 범위 밖이면 지원 불가(같은 기준 비교) */
export function canApply(posting: Posting, existing: Application[], interpreterId: string, proposedWorkKrw: number):
  { ok: true } | { ok: false; reason: 'NOT_OPEN' | 'ALREADY_APPLIED' | 'OVER_BUDGET' | 'INVALID_AMOUNT' } {
  if (posting.state !== 'OPEN') return { ok: false, reason: 'NOT_OPEN' }
  if (!Number.isSafeInteger(proposedWorkKrw) || proposedWorkKrw <= 0) return { ok: false, reason: 'INVALID_AMOUNT' }
  if (existing.some((a) => a.interpreterId === interpreterId)) return { ok: false, reason: 'ALREADY_APPLIED' }
  if (!withinBudget(posting.budget, proposedWorkKrw)) return { ok: false, reason: 'OVER_BUDGET' }
  return { ok: true }
}

// ───────────── 예약 확정 ─────────────

/** 양측이 동의한 조건 — 이 값이 같아야 확정된다. 범위가 바뀌면 새 조건에 양측이 다시 동의 */
export interface Terms {
  sessionIds: string[]
  scope: string
  workKrw: number
}

export function termsKey(t: Terms): string {
  return JSON.stringify([[...t.sessionIds].sort(), t.scope.trim(), t.workKrw])
}

export interface ConfirmationAttempt {
  interpreterId: string
  path: 'DIRECT' | 'APPLICATION'
  clientTerms: Terms
  interpreterTerms: Terms
  payment: 'APPROVED' | 'FAILED' | 'PENDING'
}

export type ConfirmationDecision =
  | { action: 'CONFIRM'; postingState: PostingState; remainingSeats: number }
  | { action: 'REJECT'; reason: 'TERMS_MISMATCH' | 'PAYMENT_NOT_APPROVED' | 'NO_SEATS' | 'ALREADY_CONFIRMED' | 'POSTING_CLOSED' }

/**
 * 공고(또는 지정 의뢰용 비공개 자리) 행 잠금 아래에서 호출.
 * 결제 승인 + 동일 조건 동의일 때만 자리를 확정하고, 확정 인원이 차면 마감한다.
 * 결제 실패·대기면 자리를 줄이지 않는다. 지정 의뢰와 지원이 동시에 와도 잔여석이 0이면 뒤엣것은 거절.
 */
export function decideConfirmation(posting: Posting, attempt: ConfirmationAttempt): ConfirmationDecision {
  if (posting.state === 'WITHDRAWN') return { action: 'REJECT', reason: 'POSTING_CLOSED' }
  if (posting.confirmedInterpreterIds.includes(attempt.interpreterId)) return { action: 'REJECT', reason: 'ALREADY_CONFIRMED' }
  const remaining = posting.headcount - posting.confirmedInterpreterIds.length
  if (remaining <= 0) return { action: 'REJECT', reason: 'NO_SEATS' }
  if (termsKey(attempt.clientTerms) !== termsKey(attempt.interpreterTerms)) return { action: 'REJECT', reason: 'TERMS_MISMATCH' }
  if (attempt.payment !== 'APPROVED') return { action: 'REJECT', reason: 'PAYMENT_NOT_APPROVED' }
  const left = remaining - 1
  // 지정 의뢰 전용 자리(DRAFT, 공고 미게시)는 공고 목록에 노출되지 않으므로 상태를 OPEN 으로 바꾸지 않는다
  const postingState: PostingState = left === 0 ? 'CLOSED' : posting.state
  return { action: 'CONFIRM', postingState, remainingSeats: left }
}

/** 공고 목록 노출 여부 — 지정 의뢰만 보낸 의뢰(DRAFT)는 노출하지 않는다 */
export function isListed(posting: Posting): boolean {
  return posting.state === 'OPEN'
}
