'use client'

// 완료 확인·이의·평가 (명세 §6 종료·완료, §7 후기)
import { useState } from 'react'
import * as omniApi from '@/lib/api/omni'
import type { Booking, IssueKind } from '@/lib/api/omni'
import { Badge, Notice, Spinner, btnPrimary, btnSecondary, selectCls, textareaCls } from '@/components/omni/ui'
import { COMPLETION_BLOCK_LABELS, ISSUE_LABELS, formatInZone } from '@/lib/omni/booking-labels'
import { useNow } from '@/lib/use-now'
import { useAction } from './useAction'

function Score({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <legend className="float-left w-28 text-[13px] text-ink-2">{label}</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${label} ${n}점`}
            onClick={() => onChange(n)}
            className={`tabular h-9 w-9 rounded-md border text-[14px] ${value === n ? 'border-brand bg-brand font-semibold text-white' : 'border-line-strong bg-surface text-ink-2 hover:border-ink'}`}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function ReviewForm({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const needs = booking.reviewNeedsAccuracy
  const [accuracy, setAccuracy] = useState(0)
  const [domain, setDomain] = useState(0)
  const [communication, setCommunication] = useState(0)
  const [comment, setComment] = useState('')
  const { busy, err, run } = useAction(onChanged)
  const ready = domain > 0 && communication > 0 && (!needs || accuracy > 0)
  return (
    <div className="space-y-2.5">
      <p className="text-[13px] font-semibold text-ink">{booking.interpreterName} 통역사는 어땠나요?</p>
      {needs && <Score label="통역 정확성" value={accuracy} onChange={setAccuracy} />}
      <Score label="분야 이해도" value={domain} onChange={setDomain} />
      <Score label="커뮤니케이션" value={communication} onChange={setCommunication} />
      <textarea aria-label="후기" rows={2} className={textareaCls} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="후기 (선택) — 회사 이름 없이 다른 의뢰사에게 공개됩니다" />
      {err && <Notice tone="danger">{err}</Notice>}
      <button
        type="button"
        className={btnPrimary}
        disabled={!ready || !!busy}
        onClick={() => void run('review', () => omniApi.reviewBooking(booking.id, { accuracy: needs ? accuracy : null, domain, communication, comment: comment.trim() || undefined }))}
      >
        {busy && <Spinner />}평가 등록
      </button>
      <p className="text-[12px] text-subtle">등록한 평가는 고칠 수 없습니다.</p>
    </div>
  )
}

function IssueForm({ booking, onChanged, onClose }: { booking: Booking; onChanged: () => void; onClose: () => void }) {
  const [kind, setKind] = useState<IssueKind>('TIME')
  const [body, setBody] = useState('')
  const { busy, err, run } = useAction(onChanged)
  return (
    <div className="space-y-2 rounded-md bg-canvas p-3">
      <select aria-label="이의 종류" className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as IssueKind)}>
        {(Object.keys(ISSUE_LABELS) as IssueKind[]).map((k) => <option key={k} value={k}>{ISSUE_LABELS[k]}</option>)}
      </select>
      <textarea aria-label="이의 내용" rows={3} className={textareaCls} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="무엇이 다른지 날짜와 시각을 포함해 적어 주세요. 상대방과 운영자가 함께 봅니다." />
      {err && <Notice tone="danger">{err}</Notice>}
      <div className="flex gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={!body.trim() || !!busy}
          onClick={async () => {
            if (await run('issue', () => omniApi.raiseIssue(booking.id, { kind, body: body.trim() }))) onClose()
          }}
        >
          {busy && <Spinner />}이의 등록
        </button>
        <button type="button" className={btnSecondary} onClick={onClose}>닫기</button>
      </div>
    </div>
  )
}

export default function FinishPanel({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const now = useNow()
  const [form, setForm] = useState(false)
  const { busy, err, run } = useAction(onChanged)
  const { completion, review, issues } = booking
  const isClient = booking.myRole === 'client'
  const begun = booking.sessions.some((s) => Date.parse(s.startsAt) <= now)
  const done = booking.state === 'COMPLETED'
  if (!begun && !issues.length && !done) return null
  return (
    <section className="space-y-3 rounded-md border border-line px-4 py-3">
      <h3 className="text-[13px] font-semibold text-ink">{done ? '완료·평가' : '완료 확인'}</h3>

      {done ? (
        <p className="text-[13px] text-ink-2">
          {formatInZone(completion.completedAt, booking.timeZone)} 완료
          {completion.completedBy === 'AUTO' && ' (24시간 자동완료)'}
          {completion.completedBy === 'ADMIN' && ' (운영자 처리)'}
        </p>
      ) : completion.block ? (
        <p className="text-[13px] text-muted">{COMPLETION_BLOCK_LABELS[completion.block]}</p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink-2">
            {isClient ? '통역이 끝났으면 완료를 확인해 주세요.' : '의뢰사의 완료 확인을 기다리고 있습니다.'}
            {completion.autoAt && <span className="text-muted"> 이의가 없으면 {formatInZone(completion.autoAt, booking.timeZone)}에 자동 완료됩니다.</span>}
          </p>
          {isClient && (
            <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => void run('complete', () => omniApi.completeBooking(booking.id))}>
              {busy === 'complete' && <Spinner />}완료 확인
            </button>
          )}
        </div>
      )}

      {issues.length > 0 && (
        <ul className="divide-y divide-line rounded-md bg-canvas px-3">
          {issues.map((i) => (
            <li key={i.id} className="py-2.5 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={i.state === 'OPEN' ? 'warning' : 'neutral'}>{i.state === 'OPEN' ? '확인 중' : i.state === 'RESOLVED' ? '처리됨' : '철회됨'}</Badge>
                <span className="font-medium text-ink">{ISSUE_LABELS[i.kind]}</span>
                <span className="text-[12px] text-subtle">{i.raisedRole === 'client' ? '의뢰사' : '통역사'} 등록</span>
                {i.mine && i.state === 'OPEN' && (
                  <button type="button" className="ml-auto text-[12px] text-brand hover:underline" disabled={!!busy} onClick={() => void run('withdraw', () => omniApi.closeIssue(i.id))}>철회</button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-ink-2">{i.body}</p>
              {i.resolution && <p className="mt-1 text-muted">처리 결과: {i.resolution}</p>}
            </li>
          ))}
        </ul>
      )}

      {err && <Notice tone="danger">{err}</Notice>}

      {booking.state === 'CONFIRMED' && booking.myRole !== 'admin' &&
        (form ? (
          <IssueForm booking={booking} onChanged={onChanged} onClose={() => setForm(false)} />
        ) : (
          <button type="button" className="text-[13px] text-brand hover:underline" onClick={() => setForm(true)}>이의 등록</button>
        ))}

      {done && review && (
        <div className="text-[13px] text-ink-2">
          <p className="tabular">
            {review.accuracy !== null && `통역 정확성 ${review.accuracy} · `}분야 이해도 {review.domain} · 커뮤니케이션 {review.communication}
          </p>
          {review.comment && <p className="mt-1 whitespace-pre-wrap break-words text-muted">“{review.comment}”</p>}
        </div>
      )}
      {done && !review && isClient && <ReviewForm booking={booking} onChanged={onChanged} />}
    </section>
  )
}
