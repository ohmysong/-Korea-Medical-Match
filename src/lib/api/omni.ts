// OMNI 지정 의뢰·공고·예약·채팅·연락처·취소 API (백엔드 src/omni-bookings, 2026-11-30)
// 금액·요율 계산은 서버가 shared 정책 모듈로 하고, 화면은 결과를 표시만 한다.
import { apiFetch } from './client'
import type { CancellationResult, CancelCause, RefundState } from '@/lib/omni/cancellation'
import type { CandidatePath, CandidateSort } from '@/lib/omni/booking'
import type { Budget, RequestInput, Session } from '@/lib/omni/types'
import type { Quote } from '@/lib/omni/pricing'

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
