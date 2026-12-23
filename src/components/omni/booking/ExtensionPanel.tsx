'use client'

// 연장 (명세 §6): 어느 쪽이든 요청 → 상대방 동의 → 의뢰사 추가 결제 → 확정. 금액은 서버가 계산한다.
import { useState } from 'react'
import useSWR from 'swr'
import * as omniApi from '@/lib/api/omni'
import type { Booking, Extension } from '@/lib/api/omni'
import { Badge, Notice, Spinner, btnPrimary, btnSecondary, errorMessage, inputCls, selectCls } from '@/components/omni/ui'
import { EXTENSION_STATE_LABELS, formatInZone, formatWorkDate } from '@/lib/omni/booking-labels'
import { OPEN_EXTENSION_STATES, canRequestExtension } from '@/lib/omni/fieldwork'
import { formatKrw } from '@/lib/omni/labels'
import type { Session } from '@/lib/omni/types'
import { sessionTimeZone, workDate } from '@/lib/omni/zoned-date'
import { useNow } from '@/lib/use-now'
import { useAction } from './useAction'

const MINUTES = [30, 60, 90, 120, 180, 240]

function ExtensionRow({ booking, ext, onChanged }: { booking: Booking; ext: Extension; onChanged: () => void }) {
  const { busy, err, run } = useAction(onChanged)
  const isClient = booking.myRole === 'client'
  const open = booking.state === 'CONFIRMED' && OPEN_EXTENSION_STATES.includes(ext.state)
  const canPay = open && isClient && (ext.state === 'ACCEPTED' || ext.requestedRole === 'interpreter')
  const canAccept = open && !isClient && !ext.mine && ext.state === 'REQUESTED'
  const session = booking.sessions.find((s) => s.id === ext.sessionId)
  return (
    <li className="py-2.5 text-[13px] first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-ink">
          <span className="font-semibold">{ext.minutes}분 연장</span>
          <span className="text-muted"> · {formatInZone(ext.newEndsAt, session ? sessionTimeZone(session) : null)}까지 · {ext.requestedRole === 'client' ? '의뢰사' : '통역사'} 요청</span>
        </p>
        <span className="flex items-center gap-2">
          <span className="tabular font-semibold text-ink">{formatKrw(isClient ? ext.chargeKrw : ext.workKrw)}</span>
          <Badge tone={ext.state === 'PAID' ? 'success' : open ? 'warning' : 'neutral'}>{EXTENSION_STATE_LABELS[ext.state]}</Badge>
        </span>
      </div>
      {ext.reason && <p className="mt-0.5 text-[12px] text-muted">{ext.reason}</p>}
      {open && booking.myRole !== 'admin' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {canPay && (
            <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => void run('pay', () => omniApi.payExtension(ext.id))}>
              {busy === 'pay' && <Spinner />}{formatKrw(ext.chargeKrw)} 추가 결제
            </button>
          )}
          {canAccept && (
            <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => void run('accept', () => omniApi.respondExtension(ext.id, 'ACCEPT'))}>
              {busy === 'accept' && <Spinner />}연장 수락
            </button>
          )}
          <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void run('close', () => omniApi.respondExtension(ext.id, ext.mine ? 'WITHDRAW' : 'DECLINE'))}>
            {ext.mine ? '요청 철회' : '거절'}
          </button>
          {!canPay && !canAccept && <span className="text-[12px] text-muted">{ext.state === 'ACCEPTED' ? '의뢰사 결제를 기다리고 있습니다.' : '상대방의 응답을 기다리고 있습니다.'}</span>}
        </div>
      )}
      {err && <div className="mt-2"><Notice tone="danger">{err}</Notice></div>}
    </li>
  )
}

function RequestForm({ booking, sessions, onDone, onClose }: { booking: Booking; sessions: Session[]; onDone: () => void; onClose: () => void }) {
  const [sessionId, setSessionId] = useState(sessions[0].id)
  const [minutes, setMinutes] = useState(60)
  const [reason, setReason] = useState('')
  const { busy, err, run } = useAction(onDone)
  const isClient = booking.myRole === 'client'
  const q = useSWR(['omni/ext-quote', booking.id, sessionId, minutes], () => omniApi.quoteExtension(booking.id, sessionId, minutes), {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  })
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {sessions.length > 1 && (
          <select aria-label="연장할 근무일" className={selectCls} value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
            {sessions.map((s) => <option key={s.id} value={s.id}>{formatWorkDate(workDate(s))}</option>)}
          </select>
        )}
        <select aria-label="연장 시간" className={selectCls} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
          {MINUTES.map((m) => <option key={m} value={m}>{m < 60 ? `${m}분` : `${m / 60}시간`}</option>)}
        </select>
        <input aria-label="연장 사유" className={inputCls} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="사유 (선택)" />
      </div>
      {q.error ? (
        <Notice tone="warning">{errorMessage(q.error, '연장 금액을 계산하지 못했습니다.')}</Notice>
      ) : q.data ? (
        <p className="text-[13px] text-ink-2">
          {isClient ? '추가 결제' : '추가 통역료'} <b className="tabular text-ink">{formatKrw(isClient ? q.data.chargeKrw : q.data.workKrw)}</b>
          <span className="text-muted"> · {q.data.basis === 'OVERTIME_RATE' ? '통역사 등록 연장 단가' : '약정 통역료를 시간 비율로 계산'}{isClient && ' · 수수료·부가세 포함'}</span>
        </p>
      ) : (
        <p className="text-[13px] text-muted">계산 중…</p>
      )}
      {err && <Notice tone="danger">{err}</Notice>}
      <div className="flex gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={!!busy || !q.data}
          onClick={async () => {
            if (await run('send', () => omniApi.requestExtension(booking.id, { sessionId, minutes, reason: reason.trim() || undefined }))) onClose()
          }}
        >
          {busy && <Spinner />}연장 요청
        </button>
        <button type="button" className={btnSecondary} onClick={onClose}>닫기</button>
      </div>
    </div>
  )
}

export default function ExtensionPanel({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const now = useNow()
  const [open, setOpen] = useState(false)
  const pending = new Set(booking.extensions.filter((x) => OPEN_EXTENSION_STATES.includes(x.state)).map((x) => x.sessionId))
  const active = new Set(booking.field.map((d) => d.sessionId))
  const sessions = booking.sessions.filter((s) => active.has(s.id) && !pending.has(s.id) && canRequestExtension(s, now))
  const canRequest = booking.state === 'CONFIRMED' && booking.myRole !== 'admin' && sessions.length > 0
  if (!booking.extensions.length && !canRequest) return null
  return (
    <section className="rounded-md border border-line px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-ink">연장</h3>
        {canRequest && !open && <button type="button" className="text-[13px] text-brand hover:underline" onClick={() => setOpen(true)}>연장 요청하기</button>}
      </div>
      {booking.extensions.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {booking.extensions.map((x) => <ExtensionRow key={x.id} booking={booking} ext={x} onChanged={onChanged} />)}
        </ul>
      )}
      {open && canRequest && <div className="mt-3"><RequestForm booking={booking} sessions={sessions} onDone={onChanged} onClose={() => setOpen(false)} /></div>}
    </section>
  )
}
