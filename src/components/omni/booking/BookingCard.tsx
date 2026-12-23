'use client'

// 예약 카드 — 의뢰사·통역사 공용. 결제, 연락처, 채팅, 취소·환불 내역.
import { useState } from 'react'
import Link from 'next/link'
import * as omniApi from '@/lib/api/omni'
import type { Booking } from '@/lib/api/omni'
import { ClientQuote, SellerSettlement } from '@/components/omni/QuoteBreakdown'
import { Badge, Notice, Spinner, btnPrimary, btnSecondary, errorMessage } from '@/components/omni/ui'
import { BOOKING_STATE_LABELS, CAUSE_LABELS, REFUND_STATE_LABELS, formatWorkDate } from '@/lib/omni/booking-labels'
import { formatKrw } from '@/lib/omni/labels'
import { formatSession } from '@/lib/omni/time'
import { workDate } from '@/lib/omni/zoned-date'
import ChatPanel from './ChatPanel'
import ContactPanel from './ContactPanel'
import CancelPanel from './CancelPanel'
import ExtensionPanel from './ExtensionPanel'
import FieldworkPanel from './FieldworkPanel'
import FinishPanel from './FinishPanel'
import MaterialsPanel from './MaterialsPanel'

const TONE = { PENDING_PAYMENT: 'warning', PAYMENT_FAILED: 'neutral', CONFIRMED: 'success', CANCELLED: 'neutral', COMPLETED: 'brand' } as const

export default function BookingCard({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const [cancelOpen, setCancelOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const isClient = booking.myRole === 'client'
  const counterpart = isClient ? booking.interpreterName : booking.clientName ?? '의뢰사'

  async function pay() {
    setBusy(true)
    setErr('')
    try {
      await omniApi.payBooking(booking.id)
      onChanged()
    } catch (e) {
      setErr(errorMessage(e, '결제하지 못했습니다.'))
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[12px] text-subtle">{isClient ? '통역사' : '의뢰사'}</p>
          <p className="text-[16px] font-semibold text-ink">{counterpart}</p>
          <p className="mt-0.5 text-[12px] text-muted">{booking.terms.scope}</p>
        </div>
        <div className="text-right">
          <Badge tone={TONE[booking.state]}>{BOOKING_STATE_LABELS[booking.state]}</Badge>
          <p className="tabular mt-1 text-[15px] font-bold text-ink">{formatKrw(isClient ? booking.chargeKrw : booking.terms.workKrw)}</p>
          <p className="text-[11px] text-subtle">{isClient ? '결제액(수수료·부가세 포함)' : '약정 통역료'}</p>
        </div>
      </div>

      <ul className="mt-3 space-y-0.5 text-[13px]">
        {booking.sessions.map((s) => {
          const cancelled = booking.cancelledDates.includes(workDate(s))
          return (
            <li key={s.id} className={`tabular ${cancelled ? 'text-subtle line-through' : 'text-ink-2'}`}>
              {formatSession(s.startsAt, s.timezone)} ~ {formatSession(s.endsAt, s.timezone).split(' ').slice(-2).join(' ')} · {s.place.city}
              {s.place.country !== 'KR' && ` (${s.timezone})`}
            </li>
          )
        })}
      </ul>

      {booking.state === 'PENDING_PAYMENT' && isClient && (
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
          <div className="rounded-md bg-canvas px-4 py-3"><ClientQuote workKrw={booking.terms.workKrw} /></div>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void pay()}>
            {busy && <Spinner />}카드 결제
          </button>
        </div>
      )}
      {booking.state === 'PENDING_PAYMENT' && !isClient && (
        <p className="mt-3 text-[13px] text-muted">의뢰사 결제가 끝나면 예약이 확정됩니다.</p>
      )}

      {(booking.state === 'CONFIRMED' || booking.state === 'COMPLETED') && (
        <div className="mt-4 space-y-3">
          <FieldworkPanel booking={booking} onChanged={onChanged} />
          <ExtensionPanel booking={booking} onChanged={onChanged} />
          <FinishPanel booking={booking} onChanged={onChanged} />
        </div>
      )}

      {isClient && booking.state === 'CANCELLED' && booking.cancellations.some((c) => c.cause === 'INTERPRETER') && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-line bg-brand-soft px-4 py-3">
          <p className="text-[13px] text-ink-2">통역사 사정으로 취소되었습니다. 같은 의뢰로 다른 통역사를 바로 고를 수 있습니다.</p>
          <Link href={`/client/requests/view?id=${encodeURIComponent(booking.requestId)}`} className={btnPrimary}>대체 통역사 보기</Link>
        </div>
      )}

      {(booking.state === 'CONFIRMED' || booking.state === 'COMPLETED') && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ContactPanel booking={booking} counterpartLabel={counterpart} onChanged={onChanged} />
          {!isClient && (
            <div className="rounded-md bg-canvas px-4 py-3">
              <p className="mb-1 text-[12px] font-semibold text-muted">예상 정산</p>
              <SellerSettlement workKrw={booking.terms.workKrw} />
            </div>
          )}
          {isClient && (
            <div className="rounded-md bg-canvas px-4 py-3">
              <p className="mb-1 text-[12px] font-semibold text-muted">결제 내역</p>
              <ClientQuote workKrw={booking.terms.workKrw} />
            </div>
          )}
        </div>
      )}

      {booking.cancellations.length > 0 && (
        <div className="mt-4 space-y-1 rounded-md border border-line px-3 py-2">
          <p className="text-[12px] font-semibold text-muted">취소·환불 내역</p>
          {booking.cancellations.map((c) => (
            <div key={c.id} className="flex flex-wrap justify-between gap-2 text-[12px] text-ink-2">
              <span>
                {c.cancelDates.map(formatWorkDate).join(', ')} · {CAUSE_LABELS[c.cause]} · {c.result.lines.map((l) => `${l.ratePct}%`).join('/')}
              </span>
              <span className="tabular">
                {isClient ? `환불 ${formatKrw(c.refundKrw)}` : `보상금 ${formatKrw(c.result.interpreterPayoutKrw)}`} · {REFUND_STATE_LABELS[c.refundState]}
              </span>
            </div>
          ))}
        </div>
      )}

      {err && <div className="mt-3"><Notice tone="danger">{err}</Notice></div>}

      <div className="mt-4 flex flex-wrap gap-2">
        {(booking.state === 'CONFIRMED' || booking.state === 'COMPLETED') && (
          <button type="button" className={btnSecondary} onClick={() => setFilesOpen(!filesOpen)}>{filesOpen ? '자료 닫기' : '업무 자료'}</button>
        )}
        <button type="button" className={btnSecondary} onClick={() => setChatOpen(!chatOpen)}>{chatOpen ? '채팅 닫기' : '채팅'}</button>
        {booking.state === 'CONFIRMED' && booking.remainingDates.length > 0 && !cancelOpen && (
          <button type="button" className={btnSecondary} onClick={() => setCancelOpen(true)}>
            {isClient ? '예약 취소' : '사정상 취소'}
          </button>
        )}
      </div>
      {filesOpen && <div className="mt-3"><MaterialsPanel requestId={booking.requestId} /></div>}
      {chatOpen && <div className="mt-3"><ChatPanel offerId={booking.offerId} counterpartLabel={counterpart} /></div>}
      {cancelOpen && (
        <div className="mt-3">
          <CancelPanel
            booking={booking}
            onClose={() => setCancelOpen(false)}
            onDone={() => {
              setCancelOpen(false)
              onChanged()
            }}
          />
        </div>
      )}
    </article>
  )
}
