// 예약·연락처·취소 화면 표시 문구
import type { BookingState, ContactShare, IssueKind, OfferSource } from '@/lib/api/omni'
import type { CandidatePath } from './booking'
import type { CancelCause, RefundState } from './cancellation'
import type { AttendanceVerdict, CompletionBlock, ExtensionState, FieldKind } from './fieldwork'

export const BOOKING_STATE_LABELS: Record<BookingState, string> = {
  PENDING_PAYMENT: '결제 대기',
  PAYMENT_FAILED: '결제 실패·무효',
  CONFIRMED: '예약 확정',
  CANCELLED: '취소됨',
  COMPLETED: '수행 완료',
}

export const PATH_LABELS: Record<CandidatePath, string> = {
  RECOMMENDED: '추천',
  APPLIED: '공고 지원',
  BOTH: '추천 · 공고 지원',
}

export const SOURCE_LABELS: Record<OfferSource, string> = {
  ADMIN: '옴니 제안',
  DIRECT: '지정 의뢰',
  APPLICATION: '공고 지원',
  BOTH: '지정 의뢰 · 공고 지원',
}

export const REFUND_STATE_LABELS: Record<RefundState, string> = {
  REQUESTED: '환불 접수',
  REFUND_PENDING: '환불 대기 (PG 확인 중)',
  REFUNDED: '환불 완료',
  FAILED: '환불 실패 — 운영자 확인',
  HOLD: '정산 보류 (귀책 확인 중)',
}

export const CAUSE_LABELS: Record<CancelCause, string> = {
  CLIENT: '의뢰사 취소',
  CLIENT_NO_SHOW: '의뢰사 노쇼',
  INTERPRETER: '통역사 사정',
  DISPUTED: '귀책 확인 중',
}

export const SHARE_PURPOSE_LABELS: Record<ContactShare['purpose'], string> = {
  FLIGHT: '항공권 예약',
  LODGING: '숙박 예약',
  VISA: '비자·초청장',
  OTHER: '기타 출장 준비',
}

export const FIELD_LABELS: Record<FieldKind | 'VERDICT', string> = {
  RECONFIRMED: '일정 확인',
  DEPARTED: '출발',
  LATE: '지각 예상',
  ARRIVED: '도착',
  STARTED: '시작',
  FINISHED: '종료',
  VERDICT: '출근 판정',
}

export const VERDICT_LABELS: Record<AttendanceVerdict, string> = {
  ON_TIME: '정시',
  LATE: '지각',
  NO_SHOW: '노쇼',
  EXCUSED: '참작 (집계 제외)',
}

export const EXTENSION_STATE_LABELS: Record<ExtensionState, string> = {
  REQUESTED: '응답 대기',
  ACCEPTED: '결제 대기',
  PAID: '연장 확정',
  DECLINED: '거절됨',
  WITHDRAWN: '철회됨',
  EXPIRED: '기한 지남',
}

export const ISSUE_LABELS: Record<IssueKind, string> = {
  TIME: '근무 시간',
  COST: '비용',
  QUALITY: '업무 내용',
  ABSENCE: '불참·지각',
  OTHER: '기타',
}

export const COMPLETION_BLOCK_LABELS: Record<CompletionBlock, string> = {
  NOT_CONFIRMED: '',
  WORK_REMAINING: '모든 근무가 끝나면 완료를 확인할 수 있습니다.',
  OPEN_ISSUE: '이의를 처리하는 동안 완료가 보류됩니다.',
  OPEN_EXTENSION: '연장 요청이 정리되면 완료를 확인할 수 있습니다.',
  HOLD: '취소 건의 귀책을 확인하는 동안 완료가 보류됩니다.',
}

/** 'YYYY-MM-DD' → '12월 3일 (수)' */
export function formatWorkDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return date
  return d.toLocaleDateString('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' })
}

/** 공개 시각을 행사 시간대로 표시 */
export function formatInZone(iso: string | null | undefined, timeZone: string | null | undefined): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const tz = timeZone || 'Asia/Seoul'
  return `${d.toLocaleString('ko-KR', { timeZone: tz, month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}${tz === 'Asia/Seoul' ? '' : ` (${tz})`}`
}
