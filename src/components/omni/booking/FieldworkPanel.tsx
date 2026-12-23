'use client'

// 근무 당일 진행 (명세 §6): 일정 확인 → 출발 → 도착(접속) → 시작 → 종료. 통역사는 버튼, 의뢰사는 진행 상황을 본다.
import { useState } from 'react'
import * as omniApi from '@/lib/api/omni'
import type { Booking, FieldDay } from '@/lib/api/omni'
import { Badge, Notice, Spinner, btnPrimary, btnSecondary, inputCls, selectCls } from '@/components/omni/ui'
import { FIELD_LABELS, VERDICT_LABELS, formatInZone, formatWorkDate } from '@/lib/omni/booking-labels'
import { canRecord, type FieldKind } from '@/lib/omni/fieldwork'
import type { Session } from '@/lib/omni/types'
import { sessionTimeZone, workDate } from '@/lib/omni/zoned-date'
import { useNow } from '@/lib/use-now'
import { useAction } from './useAction'

const STEPS = ['RECONFIRMED', 'DEPARTED', 'ARRIVED', 'STARTED', 'FINISHED'] as const
const DAY = 86400000

function timeOf(day: FieldDay, kind: (typeof STEPS)[number]) {
  const s = day.status
  return { RECONFIRMED: s.reconfirmedAt, DEPARTED: s.departedAt, ARRIVED: s.arrivedAt, STARTED: s.startedAt, FINISHED: s.finishedAt }[kind]
}

export function stepLabel(kind: FieldKind | 'VERDICT', session: Session) {
  return kind === 'ARRIVED' && session.place.workplace === 'REMOTE' ? '접속' : FIELD_LABELS[kind]
}

function LateForm({ onSend, onClose, busy }: { onSend: (eta: string, note: string) => void; onClose: () => void; busy: boolean }) {
  const [minutes, setMinutes] = useState(20)
  const [note, setNote] = useState('')
  return (
    <div className="mt-3 space-y-2 rounded-md bg-canvas p-3">
      <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
        <select aria-label="도착까지 남은 시간" className={selectCls} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
          {[10, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m}분 뒤 도착</option>)}
        </select>
        <input aria-label="늦는 사유" className={inputCls} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="늦는 사유 (예: 도로 정체)" />
      </div>
      <div className="flex gap-2">
        <button type="button" className={btnPrimary} disabled={busy || !note.trim()} onClick={() => onSend(new Date(Date.now() + minutes * 60000).toISOString(), note.trim())}>
          {busy && <Spinner />}의뢰사에게 알리기
        </button>
        <button type="button" className={btnSecondary} onClick={onClose}>닫기</button>
      </div>
    </div>
  )
}

function DayRow({ booking, session, day, now, onChanged }: { booking: Booking; session: Session; day: FieldDay; now: number; onChanged: () => void }) {
  const [late, setLate] = useState(false)
  const { busy, err, run } = useAction(onChanged)
  const remote = session.place.workplace === 'REMOTE'
  const tz = sessionTimeZone(session)
  const steps = STEPS.filter((k) => !(remote && k === 'DEPARTED'))
  const mine = booking.myRole === 'interpreter' && booking.state === 'CONFIRMED'
  const can = (k: FieldKind) => mine && canRecord(k, session, day.status, now).ok
  // 시작한 뒤의 '일정 확인', 도착할 수 있을 때의 '출발' 처럼 여러 개가 열리면 가장 앞선 단계를 강조한다
  const open = steps.filter((k) => can(k))
  const main = open[open.length - 1]
  const record = (kind: FieldKind, extra = {}) => run(kind, () => omniApi.recordField(booking.id, { sessionId: session.id, kind, ...extra }))

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold text-ink">{formatWorkDate(workDate(session))}</span>
        {day.status.late && !day.status.arrivedAt && <Badge tone="warning">지각 예상 · {formatInZone(day.status.late.eta, tz)}</Badge>}
        {day.verdict && day.verdict !== 'ON_TIME' && <Badge tone={day.verdict === 'EXCUSED' ? 'neutral' : 'warning'}>{VERDICT_LABELS[day.verdict]}</Badge>}
      </div>
      <ol className={`mt-2 grid gap-1 ${remote ? 'grid-cols-4' : 'grid-cols-5'}`}>
        {steps.map((k) => {
          const at = timeOf(day, k)
          return (
            <li key={k} className={`border-t-2 pt-1.5 ${at ? 'border-brand' : 'border-line'}`}>
              <p className={`text-[12px] ${at ? 'font-semibold text-ink' : 'text-subtle'}`}>{stepLabel(k, session)}</p>
              <p className="tabular text-[11px] text-muted">
                {at ? new Date(at).toLocaleTimeString('ko-KR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '-'}
              </p>
            </li>
          )
        })}
      </ol>
      {day.status.late?.reason && !day.status.arrivedAt && <p className="mt-2 text-[12px] text-muted">사유: {day.status.late.reason}</p>}
      {(open.length > 0 || can('LATE')) && !late && (
        <div className="mt-3 flex flex-wrap gap-2">
          {[...open].reverse().map((k) => (
            <button key={k} type="button" className={k === main ? btnPrimary : btnSecondary} disabled={!!busy} onClick={() => void record(k)}>
              {busy === k && <Spinner />}{stepLabel(k, session)}
            </button>
          ))}
          {can('LATE') && <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => setLate(true)}>늦을 것 같아요</button>}
        </div>
      )}
      {late && (
        <LateForm
          busy={busy === 'LATE'}
          onClose={() => setLate(false)}
          onSend={async (eta, note) => {
            if (await record('LATE', { eta, note })) setLate(false)
          }}
        />
      )}
      {err && <div className="mt-2"><Notice tone="danger">{err}</Notice></div>}
    </li>
  )
}

export default function FieldworkPanel({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const now = useNow()
  const days = booking.field
    .map((day) => ({ day, session: booking.sessions.find((s) => s.id === day.sessionId) }))
    .filter((x): x is { day: FieldDay; session: Session } => !!x.session)
  // 먼 일정은 아직 보여 줄 진행 상황이 없다
  const near = days.filter(({ session }) => Date.parse(session.startsAt) - 2 * DAY <= now)
  if (!near.length) return null
  return (
    <section className="rounded-md border border-line px-4 py-3">
      <h3 className="mb-2 text-[13px] font-semibold text-ink">근무 진행</h3>
      <ul className="divide-y divide-line">
        {near.map(({ day, session }) => <DayRow key={day.sessionId} booking={booking} session={session} day={day} now={now} onChanged={onChanged} />)}
      </ul>
      {booking.myRole === 'interpreter' && booking.state === 'CONFIRMED' && (
        <p className="mt-3 text-[12px] text-subtle">누른 시각이 그대로 기록됩니다. 버튼을 놓쳤거나 시각이 다르면 근무 시작 뒤 나타나는 ‘이의 등록’으로 운영자에게 알려 주세요.</p>
      )}
    </section>
  )
}
