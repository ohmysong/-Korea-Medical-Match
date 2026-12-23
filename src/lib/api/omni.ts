// OMNI 지정 의뢰·공고·예약·채팅·연락처·취소 API (백엔드 src/omni-bookings, 2026-11-30)
// 금액·요율 계산은 서버가 shared 정책 모듈로 하고, 화면은 결과를 표시만 한다.
import { apiFetch } from './client'
import type { CancellationResult, CancelCause, RefundState } from '@/lib/omni/cancellation'
import type { CandidatePath, CandidateSort } from '@/lib/omni/booking'
import type { Budget, RequestInput, Session } from '@/lib/omni/types'
import type { Quote } from '@/lib/omni/pricing'
import type { AttendanceVerdict, CompletionBlock, ExtensionState, FieldKind, FieldStatus } from '@/lib/omni/fieldwork'

export interface Terms {
  sessionIds: string[]
  scope: string
  workKrw: number
}

export type OfferSource = 'ADMIN' | 'DIRECT' | 'APPLICATION' | 'BOTH'

export interface CandidateOffer {
  id: string
  status: string
  source: OfferSource
  terms: Terms | null
  pendingTerms: Terms | null
  expiresAt: string | null
}

export interface CandidateRow {
  interpreterId: string
  path: CandidatePath
  rank: number | null
  applied: boolean
  appliedQuoteSource: 'APPLICATION' | 'REGISTERED' | null
  workKrw: number | null
  totalChargeKrw: number | null
  evidence: string[]
  displayName: string
  introduction: string
  quote: Quote | null
  withinBudget: boolean | null
  offer: CandidateOffer | null
  booking: { id: string; state: BookingState } | null
  reviews: { count: number; average: number; recent: { average: number; comment: string | null; createdAt: string }[] } | null
}

export interface CandidatesResponse {
  request: {
    id: string
    postingState: 'OPEN' | 'CLOSED' | 'WITHDRAWN' | null
    postedAt: string | null
    headcount: number
    confirmedCount: number
    budget: Budget | null
  }
  rows: CandidateRow[]
}

export type BookingState = 'PENDING_PAYMENT' | 'PAYMENT_FAILED' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED'

export interface ContactShare {
  id: string
  requesterId: string
  ownerId: string
  purpose: 'FLIGHT' | 'LODGING' | 'VISA' | 'OTHER'
  reason: string
  recipientName: string
  requestedAt: string
  consentedAt: string | null
  declinedAt: string | null
  mine: boolean
  awaitingMyConsent: boolean
}

export interface CancellationRecord {
  id: string
  cause: CancelCause
  cancelDates: string[]
  receivedAt: string
  refundKrw: number
  refundState: RefundState
  result: CancellationResult
}

export interface FieldDay {
  sessionId: string
  status: FieldStatus
  /** 통역사 본인·운영자에게만 온다. 의뢰사는 항상 null */
  verdict: AttendanceVerdict | null
  /** 운영자에게만 온다 */
  log: {
    id: string
    kind: FieldKind | 'VERDICT'
    occurredAt: string
    recordedAt: string
    recordedRole: string
    verdict: AttendanceVerdict | null
    note: string | null
  }[]
}

export interface Extension {
  id: string
  sessionId: string
  state: ExtensionState
  minutes: number
  originalEndsAt: string
  newEndsAt: string
  workKrw: number
  chargeKrw: number
  basis: 'OVERTIME_RATE' | 'PRO_RATA'
  reason: string | null
  requestedRole: 'client' | 'interpreter'
  requestedAt: string
  paidAt: string | null
  mine: boolean
}

export type IssueKind = 'TIME' | 'COST' | 'QUALITY' | 'ABSENCE' | 'OTHER'

export interface BookingIssue {
  id: string
  kind: IssueKind
  body: string
  state: 'OPEN' | 'RESOLVED' | 'WITHDRAWN'
  raisedRole: 'client' | 'interpreter'
  resolution: string | null
  createdAt: string
  resolvedAt: string | null
  mine: boolean
}

export interface BookingReview {
  id: string
  accuracy: number | null
  domain: number
  communication: number
  comment: string | null
  createdAt: string
  hidden: boolean
}

export interface Booking {
  id: string
  requestId: string
  offerId: string
  state: BookingState
  terms: Terms
  sessions: Session[]
  workBySession: Record<string, number>
  quote: Quote
  chargeKrw: number
  cancellationPolicyVersion: string
  cancelledDates: string[]
  remainingDates: string[]
  timeZone: string | null
  paidAt: string | null
  confirmedAt: string | null
  cancelledAt: string | null
  interpreterName: string
  clientName: string | null
  myRole: 'client' | 'interpreter' | 'admin'
  contact: { visible: boolean; reason: 'SCHEDULED' | 'EARLY_SHARE' | 'NOT_YET' | 'NOT_CONFIRMED' | 'CANCELLED'; revealAt: string | null } | null
  contactShares: ContactShare[]
  cancellations: CancellationRecord[]
  canRequestEarlyShare: boolean
  field: FieldDay[]
  extensions: Extension[]
  issues: BookingIssue[]
  completion: { block: CompletionBlock | null; autoAt: string | null; completedAt: string | null; completedBy: 'CLIENT' | 'AUTO' | 'ADMIN' | null }
  review: BookingReview | null
  reviewNeedsAccuracy: boolean
}

export interface Posting {
  requestId: string
  postedAt: string | null
  request: RequestInput
  headcount: number
  remainingSeats: number
  budget: Budget | null
  registeredWorkKrw: number | null
  applied: boolean
  myOffer: { id: string; status: string; source: OfferSource; proposedWorkKrw: number | null } | null
}

export interface ChatMessage {
  id: string
  offerId: string
  senderId: string
  senderRole: 'client' | 'interpreter' | 'admin'
  body: string
  createdAt: string
  mine: boolean
}

const json = (body: unknown) => ({ body: JSON.stringify(body) })

// ── 의뢰사
export const getCandidates = (requestId: string, sort: CandidateSort = 'RECOMMENDED') =>
  apiFetch<CandidatesResponse>(`/omni/requests/${encodeURIComponent(requestId)}/candidates?sort=${sort}`)
export const sendDirectRequest = (requestId: string, interpreterId: string) =>
  apiFetch(`/omni/requests/${encodeURIComponent(requestId)}/direct-requests`, { method: 'POST', ...json({ interpreterId }) })
export const withdrawOffer = (requestId: string, offerId: string) =>
  apiFetch(`/omni/requests/${encodeURIComponent(requestId)}/offers/${offerId}/withdraw`, { method: 'POST' })
export const publishPosting = (requestId: string) =>
  apiFetch(`/omni/requests/${encodeURIComponent(requestId)}/posting`, { method: 'POST' })
export const closePosting = (requestId: string) =>
  apiFetch(`/omni/requests/${encodeURIComponent(requestId)}/posting`, { method: 'DELETE' })
export const createBooking = (requestId: string, offerId: string) =>
  apiFetch<Booking>(`/omni/requests/${encodeURIComponent(requestId)}/bookings`, { method: 'POST', ...json({ offerId }) })
export const payBooking = (bookingId: string, paymentKey?: string) =>
  apiFetch<Booking>(`/omni/bookings/${bookingId}/payment`, { method: 'POST', ...json({ paymentKey }) })
export const cancellationQuote = (bookingId: string, dates: string[], noShow = false) =>
  apiFetch<CancellationResult>(`/omni/bookings/${bookingId}/cancellation-quote?dates=${dates.join(',')}${noShow ? '&noShow=true' : ''}`)
export const respondTermsChange = (offerId: string, accept: boolean) =>
  apiFetch(`/omni/offers/${offerId}/terms-change/respond`, { method: 'POST', ...json({ accept }) })

// ── 통역사
export const listPostings = () => apiFetch<Posting[]>('/omni/postings')
export const applyToPosting = (requestId: string, proposedWorkKrw: number) =>
  apiFetch(`/omni/postings/${encodeURIComponent(requestId)}/applications`, { method: 'POST', ...json({ proposedWorkKrw }) })
export const proposeTermsChange = (offerId: string, terms: Terms) =>
  apiFetch(`/omni/offers/${offerId}/terms-change`, { method: 'POST', ...json(terms) })

// ── 공통
export const listBookings = () => apiFetch<Booking[]>('/omni/bookings')
export const getBooking = (id: string) => apiFetch<Booking>(`/omni/bookings/${id}`)
export const viewContact = (id: string) =>
  apiFetch<{ phone: string | null; firstViewedAt: string | null; reason: string }>(`/omni/bookings/${id}/contact/view`, { method: 'POST' })
export const requestEarlyShare = (id: string, input: { purpose: ContactShare['purpose']; reason: string; recipientName: string }) =>
  apiFetch<ContactShare>(`/omni/bookings/${id}/contact-shares`, { method: 'POST', ...json(input) })
export const respondEarlyShare = (shareId: string, consent: boolean) =>
  apiFetch(`/omni/contact-shares/${shareId}/respond`, { method: 'POST', ...json({ consent }) })
export const listMessages = (offerId: string) =>
  apiFetch<{ contactsOpen: boolean; messages: ChatMessage[] }>(`/omni/offers/${offerId}/messages`)
export const sendMessage = (offerId: string, body: string) =>
  apiFetch<ChatMessage>(`/omni/offers/${offerId}/messages`, { method: 'POST', ...json({ body }) })
export const cancelBooking = (bookingId: string, dates: string[], cause?: CancelCause, note?: string) =>
  apiFetch<{ cancellation: CancellationRecord; booking: Booking; replay: boolean }>(`/omni/bookings/${bookingId}/cancellations`, {
    method: 'POST',
    ...json({ dates, cause, note }),
  })

// ── 현장 진행·연장·완료·평가
const post = <T = Booking>(path: string, body: unknown = {}) => apiFetch<T>(path, { method: 'POST', ...json(body) })

export const recordField = (id: string, input: { sessionId: string; kind: FieldKind; eta?: string; note?: string }) =>
  post(`/omni/bookings/${id}/field-events`, input)
export const quoteExtension = (id: string, sessionId: string, minutes: number) =>
  apiFetch<Pick<Extension, 'minutes' | 'newEndsAt' | 'workKrw' | 'chargeKrw' | 'basis'>>(
    `/omni/bookings/${id}/extension-quote?sessionId=${encodeURIComponent(sessionId)}&minutes=${minutes}`,
  )
export const requestExtension = (id: string, input: { sessionId: string; minutes: number; reason?: string }) =>
  post(`/omni/bookings/${id}/extensions`, input)
export const respondExtension = (extensionId: string, action: 'ACCEPT' | 'DECLINE' | 'WITHDRAW') =>
  post(`/omni/extensions/${extensionId}/respond`, { action })
export const payExtension = (extensionId: string) => post(`/omni/extensions/${extensionId}/payment`)
export const raiseIssue = (id: string, input: { kind: IssueKind; body: string }) => post(`/omni/bookings/${id}/issues`, input)
export const closeIssue = (issueId: string, resolution?: string) => post(`/omni/issues/${issueId}/close`, { resolution })
export const completeBooking = (id: string) => post(`/omni/bookings/${id}/complete`)
export const reviewBooking = (id: string, input: { accuracy: number | null; domain: number; communication: number; comment?: string }) =>
  post(`/omni/bookings/${id}/review`, input)

// ── 운영자
export interface AdminCancellation extends CancellationRecord {
  bookingId: string
  note: string | null
  createdAt: string
}
export const adminRecordField = (
  id: string,
  input: { sessionId: string; kind: FieldKind | 'VERDICT'; occurredAt?: string; verdict?: AttendanceVerdict; note: string },
) => post(`/omni/admin/bookings/${id}/field-events`, input)
export const adminSetReviewHidden = (reviewId: string, hidden: boolean, reason?: string) =>
  post<{ id: string; hidden: boolean }>(`/omni/admin/reviews/${reviewId}/visibility`, { hidden, reason })
export const adminReviewUnits = () => apiFetch<Record<string, number>>('/omni/admin/review-units')
export const adminListCancellations = () => apiFetch<AdminCancellation[]>('/omni/admin/cancellations')
export const adminResolveCancellation = (id: string, action: 'RELEASE' | 'MARK_REFUNDED' | 'MARK_FAILED', cause?: CancelCause) =>
  post<AdminCancellation>(`/omni/admin/cancellations/${id}/resolve`, { action, cause })
