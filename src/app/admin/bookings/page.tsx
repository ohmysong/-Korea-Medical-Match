'use client'

// 운영자 — 예약·현장 운영 (명세 §9.3): 확인이 필요한 예약, 현장 기록 정정·출근 판정, 이의 처리, 취소·환불, 후기 숨김
import { useState } from 'react'
import useSWR from 'swr'
import * as omniApi from '@/lib/api/omni'
import type { AdminCancellation, Booking } from '@/lib/api/omni'
import { stepLabel } from '@/components/omni/booking/FieldworkPanel'
import { useAction } from '@/components/omni/booking/useAction'
import { Badge, Empty, Field, Notice, Page, PageHeader, Spinner, btnPrimary, btnSecondary, errorMessage, inputCls, selectCls } from '@/components/omni/ui'
import {
  BOOKING_STATE_LABELS, CAUSE_LABELS, EXTENSION_STATE_LABELS, ISSUE_LABELS, REFUND_STATE_LABELS, VERDICT_LABELS, formatInZone, formatWorkDate,
} from '@/lib/omni/booking-labels'
import { bookingAlerts } from '@/lib/omni/booking-alerts'
import type { CancelCause } from '@/lib/omni/cancellation'
import type { AttendanceVerdict, FieldKind } from '@/lib/omni/fieldwork'
import { formatKrw } from '@/lib/omni/labels'
import { splitZoned, zonedIso } from '@/lib/omni/time'
import { sessionTimeZone, workDate } from '@/lib/omni/zoned-date'
import { useNow } from '@/lib/use-now'

const CORRECTABLE = ['RECONFIRMED', 'DEPARTED', 'ARRIVED', 'STARTED', 'FINISHED'] as const
const VERDICTS = Object.keys(VERDICT_LABELS) as AttendanceVerdict[]

function Correction({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const [sessionId, setSessionId] = useState(booking.sessions[0].id)
  const session = booking.sessions.find((s) => s.id === sessionId) ?? booking.sessions[0]
  const tz = sessionTimeZone(session)
  const initial = splitZoned(session.startsAt, tz)
  const [kind, setKind] = useState<(typeof CORRECTABLE)[number] | 'VERDICT'>('ARRIVED')
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [verdict, setVerdict] = useState<AttendanceVerdict>('LATE')
  const [note, setNote] = useState('')
  const { busy, err, run } = useAction(onChanged)
  return (
    <div className="space-y-2 rounded-md bg-canvas p-3">
      <p className="text-[13px] font-semibold text-ink">기록 정정·출근 판정</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <select
          aria-label="근무일"
          className={selectCls}
          value={sessionId}
          onChange={(e) => {
            const next = booking.sessions.find((s) => s.id === e.target.value)
            setSessionId(e.target.value)
            if (next) setDate(workDate(next))
          }}
        >
          {booking.sessions.map((s) => <option key={s.id} value={s.id}>{formatWorkDate(workDate(s))}</option>)}
        </select>
        <select aria-label="정정할 기록" className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          {CORRECTABLE.map((k) => <option key={k} value={k}>{stepLabel(k, session)} 시각</option>)}
          <option value="VERDICT">출근 판정</option>
        </select>
        {kind === 'VERDICT' ? (
          <select aria-label="판정" className={selectCls} value={verdict} onChange={(e) => setVerdict(e.target.value as AttendanceVerdict)}>
            {VERDICTS.map((v) => <option key={v} value={v}>{VERDICT_LABELS[v]}</option>)}
          </select>
        ) : (
          <>
            <input aria-label="날짜" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            <input aria-label="시각" type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} />
          </>
        )}
      </div>
      <input aria-label="사유" className={inputCls} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="확인한 내용과 사유 (필수)" />
      {err && <Notice tone="danger">{err}</Notice>}
      <button
        type="button"
        className={btnPrimary}
        disabled={!!busy || !note.trim() || (kind !== 'VERDICT' && (!date || !time))}
        onClick={async () => {
          const input = kind === 'VERDICT' ? { verdict } : { occurredAt: zonedIso(date, time, tz) }
          if (await run('fix', () => omniApi.adminRecordField(booking.id, { sessionId, kind, note: note.trim(), ...input }))) setNote('')
        }}
      >
        {busy && <Spinner />}기록 남기기
      </button>
      <p className="text-[12px] text-subtle">원래 기록은 지워지지 않고 위 이력에 함께 남습니다. 판정은 추천 점수에 반영됩니다.</p>
    </div>
  )
}

function CancelForm({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const [dates, setDates] = useState<string[]>([])
  const [cause, setCause] = useState<CancelCause>('INTERPRETER')
  const [note, setNote] = useState('')
  const { busy, err, run } = useAction(onChanged)
  return (
    <div className="space-y-2 rounded-md border border-danger/25 p-3">
      <p className="text-[13px] font-semibold text-ink">운영자 취소·환불</p>
      <div className="flex flex-wrap gap-2">
        {booking.remainingDates.map((d) => (
          <label key={d} className="flex items-center gap-1.5 text-[13px] text-ink-2">
            <input type="checkbox" className="accent-brand" checked={dates.includes(d)} onChange={(e) => setDates(e.target.checked ? [...dates, d] : dates.filter((x) => x !== d))} />
            {formatWorkDate(d)}
          </label>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label="취소 원인" className={selectCls} value={cause} onChange={(e) => setCause(e.target.value as CancelCause)}>
          <option value="INTERPRETER">통역사 사정·노쇼 (전액 환불)</option>
          <option value="CLIENT">의뢰사 취소 (취소율 적용)</option>
          <option value="CLIENT_NO_SHOW">의뢰사 노쇼 (환불 없음)</option>
          <option value="DISPUTED">귀책 확인 중 (환불 보류)</option>
        </select>
        <input aria-label="취소 사유" className={inputCls} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="사유 (필수)" />
      </div>
      {err && <Notice tone="danger">{err}</Notice>}
      <button type="button" className={btnPrimary} disabled={!!busy || !dates.length || !note.trim()} onClick={() => void run('cancel', () => omniApi.cancelBooking(booking.id, [...dates].sort(), cause, note.trim()))}>
        {busy && <Spinner />}선택한 {dates.length}일 취소
      </button>
    </div>
  )
}

function IssueRow({ issue, onChanged }: { issue: Booking['issues'][number]; onChanged: () => void }) {
  const [text, setText] = useState('')
  const { busy, err, run } = useAction(onChanged)
  return (
    <li className="space-y-2 py-2.5 text-[13px]">
      <p className="text-ink">
        <Badge tone={issue.state === 'OPEN' ? 'warning' : 'neutral'}>{issue.state === 'OPEN' ? '처리 필요' : issue.state === 'RESOLVED' ? '처리됨' : '철회됨'}</Badge>{' '}
        {ISSUE_LABELS[issue.kind]} · {issue.raisedRole === 'client' ? '의뢰사' : '통역사'}
      </p>
      <p className="whitespace-pre-wrap break-words text-ink-2">{issue.body}</p>
      {issue.resolution && <p className="text-muted">처리 결과: {issue.resolution}</p>}
      {issue.state === 'OPEN' && (
        <div className="flex gap-2">
          <input aria-label="처리 결과" className={inputCls} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="처리 결과 — 양쪽에 전달됩니다" />
          <button type="button" className={btnPrimary + ' shrink-0'} disabled={!!busy || !text.trim()} onClick={() => void run('close', () => omniApi.closeIssue(issue.id, text.trim()))}>종결</button>
        </div>
      )}
      {err && <Notice tone="danger">{err}</Notice>}
    </li>
  )
}

function ReviewRow({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const [reason, setReason] = useState('')
  const { busy, err, run } = useAction(onChanged)
  const r = booking.review
  if (!r) return null
  return (
    <div className="space-y-2 text-[13px]">
      <p className="text-ink-2">
        평가 {r.accuracy !== null && `정확성 ${r.accuracy} · `}분야 {r.domain} · 소통 {r.communication} {r.hidden && <Badge>숨김</Badge>}
      </p>
      {r.comment && <p className="break-words text-muted">“{r.comment}”</p>}
      <div className="flex gap-2">
        {!r.hidden && <input aria-label="숨기는 사유" className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="숨기는 사유" />}
        <button type="button" className={btnSecondary + ' shrink-0'} disabled={!!busy || (!r.hidden && !reason.trim())} onClick={() => void run('hide', () => omniApi.adminSetReviewHidden(r.id, !r.hidden, reason.trim()))}>
          {r.hidden ? '다시 공개' : '후기 숨기기'}
        </button>
      </div>
      {err && <Notice tone="danger">{err}</Notice>}
    </div>
  )
}

function BookingRow({ booking, now, onChanged }: { booking: Booking; now: number; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const { busy, err, run } = useAction(onChanged)
  const alerts = bookingAlerts(booking, now)
  const log = booking.field.flatMap((d) => d.log.map((e) => ({ ...e, sessionId: d.sessionId }))).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
  const first = booking.sessions[0]
  const live = booking.state === 'CONFIRMED' || booking.state === 'COMPLETED'
  return (
    <article className="rounded-lg border border-line bg-surface">
      <button type="button" aria-expanded={open} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-left hover:bg-wash" onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-ink">{booking.clientName ?? '의뢰사'} → {booking.interpreterName}</span>
          <span className="tabular block text-[12px] text-muted">
            {formatInZone(first.startsAt, sessionTimeZone(first))}{booking.sessions.length > 1 && ` 외 ${booking.sessions.length - 1}회`} · {first.place.city} · {formatKrw(booking.chargeKrw)}
          </span>
        </span>
        <span className="flex flex-wrap gap-1">
          {alerts.map((a) => <Badge key={a} tone="warning">{a}</Badge>)}
          <Badge tone={booking.state === 'CONFIRMED' ? 'success' : 'neutral'}>{BOOKING_STATE_LABELS[booking.state]}</Badge>
        </span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-line px-5 py-4">
          {booking.issues.length > 0 && <ul className="divide-y divide-line">{booking.issues.map((i) => <IssueRow key={i.id} issue={i} onChanged={onChanged} />)}</ul>}
          {booking.extensions.length > 0 && (
            <ul className="space-y-1 text-[13px] text-ink-2">
              {booking.extensions.map((x) => <li key={x.id}>연장 {x.minutes}분 · {formatKrw(x.chargeKrw)} · {EXTENSION_STATE_LABELS[x.state]}</li>)}
            </ul>
          )}
          <div>
            <p className="mb-1 text-[13px] font-semibold text-ink">현장 기록 이력</p>
            {log.length === 0 ? (
              <p className="text-[13px] text-muted">아직 기록이 없습니다.</p>
            ) : (
              <ul className="space-y-1 text-[12px] text-ink-2">
                {log.map((e) => {
                  const s = booking.sessions.find((x) => x.id === e.sessionId) ?? first
                  return (
                    <li key={e.id}>
                      <span className="tabular text-muted">{formatWorkDate(workDate(s))}</span> · {stepLabel(e.kind as FieldKind, s)}{' '}
                      <span className="tabular">{e.verdict ? VERDICT_LABELS[e.verdict] : formatInZone(e.occurredAt, sessionTimeZone(s))}</span>
                      {e.recordedRole === 'admin' && ' · 운영자 정정'}
                      {e.note && <span className="text-muted"> · {e.note}</span>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          {live && <Correction booking={booking} onChanged={onChanged} />}
          <ReviewRow booking={booking} onChanged={onChanged} />
          {booking.state === 'CONFIRMED' && (
            <>
              {!booking.completion.block && (
                <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void run('done', () => omniApi.completeBooking(booking.id))}>{busy && <Spinner />}완료 처리</button>
              )}
              {err && <Notice tone="danger">{err}</Notice>}
              {booking.remainingDates.length > 0 && <CancelForm booking={booking} onChanged={onChanged} />}
            </>
          )}
        </div>
      )}
    </article>
  )
}

function CancellationRow({ c, booking, onChanged }: { c: AdminCancellation; booking?: Booking; onChanged: () => void }) {
  const [cause, setCause] = useState<CancelCause>('CLIENT')
  const { busy, err, run } = useAction(onChanged)
  return (
    <li className="space-y-2 px-5 py-4 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-ink">
          <span className="font-semibold">{booking ? `${booking.clientName ?? '의뢰사'} → ${booking.interpreterName}` : c.bookingId}</span>
          <span className="text-muted"> · {c.cancelDates.map(formatWorkDate).join(', ')} · {CAUSE_LABELS[c.cause]}</span>
        </p>
        <span className="flex items-center gap-2">
          <span className="tabular font-semibold text-ink">환불 {formatKrw(c.refundKrw)}</span>
          <Badge tone={c.refundState === 'REFUNDED' ? 'success' : c.refundState === 'FAILED' ? 'danger' : 'warning'}>{REFUND_STATE_LABELS[c.refundState]}</Badge>
        </span>
      </div>
      {c.note && <p className="text-muted">{c.note}</p>}
      {c.refundState === 'HOLD' && (
        <Field label="귀책 확정" hint="원래 취소를 접수한 시각을 기준으로 환불액을 계산해 바로 환불합니다.">
          <div className="flex gap-2">
            <select className={selectCls} value={cause} onChange={(e) => setCause(e.target.value as CancelCause)}>
              <option value="CLIENT">의뢰사 사정</option>
              <option value="CLIENT_NO_SHOW">의뢰사 노쇼</option>
              <option value="INTERPRETER">통역사 사정·노쇼</option>
            </select>
            <button type="button" className={btnPrimary + ' shrink-0'} disabled={!!busy} onClick={() => void run('release', () => omniApi.adminResolveCancellation(c.id, 'RELEASE', cause))}>확정·환불</button>
          </div>
        </Field>
      )}
      {c.refundState === 'REFUND_PENDING' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted">결제대행사에서 결과를 확인한 뒤 눌러 주세요.</span>
          <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void run('ok', () => omniApi.adminResolveCancellation(c.id, 'MARK_REFUNDED'))}>환불됨</button>
          <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void run('fail', () => omniApi.adminResolveCancellation(c.id, 'MARK_FAILED'))}>환불 실패</button>
        </div>
      )}
      {err && <Notice tone="danger">{err}</Notice>}
    </li>
  )
}

const TABS = { attention: '확인 필요', all: '전체 예약', refunds: '취소·환불' } as const
type Tab = keyof typeof TABS

export default function AdminBookingsPage() {
  const now = useNow()
  const [tab, setTab] = useState<Tab>('attention')
  const bookings = useSWR('admin/omni-bookings', () => omniApi.listBookings(), { refreshInterval: 60000 })
  const cancels = useSWR('admin/omni-cancellations', () => omniApi.adminListCancellations())
  const refresh = () => {
    void bookings.mutate()
    void cancels.mutate()
  }
  const all = bookings.data ?? []
  const attention = all.filter((b) => bookingAlerts(b, now).length > 0)
  const refunds = cancels.data ?? []
  const waiting = refunds.filter((c) => c.refundState !== 'REFUNDED').length
  const counts: Record<Tab, number> = { attention: attention.length, all: all.length, refunds: waiting }
  const rows = tab === 'attention' ? attention : all
  const error = bookings.error ?? cancels.error

  return (
    <Page wide>
      <PageHeader title="예약·현장 운영" desc="지각·미도착·이의처럼 확인이 필요한 예약을 먼저 보여 드립니다." />
      {error && <div className="mb-4"><Notice tone="danger">{errorMessage(error, '예약을 불러오지 못했습니다.')}</Notice></div>}
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} className={tab === t ? btnPrimary : btnSecondary} onClick={() => setTab(t)}>
            {TABS[t]} <span className="tabular">{counts[t]}</span>
          </button>
        ))}
      </div>
      {tab === 'refunds' ? (
        refunds.length === 0 ? (
          <Empty title="취소된 예약이 없습니다" />
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {refunds.map((c) => <CancellationRow key={c.id} c={c} booking={all.find((b) => b.id === c.bookingId)} onChanged={refresh} />)}
          </ul>
        )
      ) : bookings.isLoading ? (
        <p className="text-[14px] text-muted">불러오는 중…</p>
      ) : rows.length === 0 ? (
        <Empty title={tab === 'attention' ? '지금 확인할 예약이 없습니다' : '아직 예약이 없습니다'} />
      ) : (
        <div className="space-y-3">{rows.map((b) => <BookingRow key={b.id} booking={b} now={now} onChanged={refresh} />)}</div>
      )}
    </Page>
  )
}
