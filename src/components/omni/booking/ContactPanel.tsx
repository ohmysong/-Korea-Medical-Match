'use client'

// 휴대폰 번호 공개 (요청서 §2): 첫 근무일 전날 00:00(국내 KST·해외 현지) 공개, 결제 후 조기 공유는 번호 소유자 동의 시 요청자에게만.
import { useState } from 'react'
import * as omniApi from '@/lib/api/omni'
import type { Booking, ContactShare } from '@/lib/api/omni'
import { SHARE_PURPOSE_LABELS, formatInZone } from '@/lib/omni/booking-labels'
import { Badge, Field, Notice, Spinner, btnPrimary, btnSecondary, errorMessage, inputCls, selectCls } from '@/components/omni/ui'

export default function ContactPanel({ booking, counterpartLabel, onChanged }: { booking: Booking; counterpartLabel: string; onChanged: () => void }) {
  const [phone, setPhone] = useState<string | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [form, setForm] = useState(false)
  const [purpose, setPurpose] = useState<ContactShare['purpose']>('VISA')
  const [reason, setReason] = useState('')
  const [recipient, setRecipient] = useState('')
  const c = booking.contact
  if (!c) return null

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key)
    setErr('')
    try {
      await fn()
      onChanged()
    } catch (e) {
      setErr(errorMessage(e, '처리하지 못했습니다.'))
    } finally {
      setBusy('')
    }
  }

  const pendingMine = booking.contactShares.find((s) => s.mine && !s.consentedAt && !s.declinedAt)
  const toConsent = booking.contactShares.filter((s) => s.awaitingMyConsent)

  return (
    <div className="space-y-3 rounded-md border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-ink">{counterpartLabel} 휴대폰 번호</p>
        {c.visible ? (
          <Badge tone="success">{c.reason === 'EARLY_SHARE' ? '조기 공유 동의됨' : '공개'}</Badge>
        ) : (
          <Badge tone="neutral">비공개</Badge>
        )}
      </div>

      {c.visible ? (
        phone ? (
          <p className="tabular text-[18px] font-bold text-ink">{phone}</p>
        ) : (
          <button
            type="button"
            className={btnSecondary}
            disabled={busy === 'view'}
            onClick={() =>
              run('view', async () => {
                const r = await omniApi.viewContact(booking.id)
                setPhone(r.phone ?? '등록된 번호가 없습니다')
              })
            }
          >
            {busy === 'view' && <Spinner />}번호 보기
          </button>
        )
      ) : c.reason === 'NOT_YET' ? (
        <p className="text-[13px] text-muted">
          {formatInZone(c.revealAt, booking.timeZone)}부터 서로 번호를 볼 수 있어요. 그 전에는 옴니 채팅을 이용해 주세요.
        </p>
      ) : c.reason === 'CANCELLED' ? (
        <p className="text-[13px] text-muted">취소된 예약은 번호를 볼 수 없습니다.</p>
      ) : (
        <p className="text-[13px] text-muted">결제가 끝나고 예약이 확정되면 첫 근무일 전날부터 번호가 공개됩니다.</p>
      )}

      {c.visible && phone && (
        <p className="text-[11px] text-subtle">열람 시각이 기록됩니다. 번호 열람 여부는 취소율에 영향을 주지 않습니다.</p>
      )}

      {toConsent.map((s) => (
        <div key={s.id} className="rounded-md bg-warning-soft px-3 py-2 text-[13px]">
          <p className="font-semibold text-ink">연락처 조기 공유 요청 — {SHARE_PURPOSE_LABELS[s.purpose]}</p>
          <p className="mt-0.5 text-ink-2">사유: {s.reason} · 받을 사람: {s.recipientName}</p>
          <p className="mt-1 text-[12px] text-muted">동의하면 이 예약의 요청자에게만 내 번호가 공개됩니다. 여권 사본 등 서류는 이 동의에 포함되지 않습니다.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => run('consent', () => omniApi.respondEarlyShare(s.id, true))}>
              {busy === 'consent' && <Spinner />}동의
            </button>
            <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => run('decline', () => omniApi.respondEarlyShare(s.id, false))}>거절</button>
          </div>
        </div>
      ))}

      {booking.contactShares.filter((s) => s.mine).map((s) => (
        <p key={s.id} className="text-[12px] text-muted">
          조기 공유 요청 ({SHARE_PURPOSE_LABELS[s.purpose]}) — {s.consentedAt ? '상대방 동의' : s.declinedAt ? '상대방 거절' : '동의 대기'}
        </p>
      ))}

      {!c.visible && booking.canRequestEarlyShare && !pendingMine && (
        form ? (
          <div className="space-y-2 border-t border-line pt-3">
            <p className="text-[12px] text-muted">항공·숙박·비자 준비로 번호가 일찍 필요할 때만 요청하세요. 상대방이 동의해야 공개됩니다.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="사유 구분">
                <select className={selectCls} value={purpose} onChange={(e) => setPurpose(e.target.value as ContactShare['purpose'])}>
                  {(Object.keys(SHARE_PURPOSE_LABELS) as ContactShare['purpose'][]).map((p) => <option key={p} value={p}>{SHARE_PURPOSE_LABELS[p]}</option>)}
                </select>
              </Field>
              <Field label="번호를 받을 사람" required>
                <input className={inputCls} value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="출장 담당 김OO" />
              </Field>
            </div>
            <Field label="사유" required>
              <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="비자 초청장 작성에 연락처 기재 필요" />
            </Field>
            <div className="flex gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={!!busy || !reason.trim() || !recipient.trim()}
                onClick={() =>
                  run('share', async () => {
                    await omniApi.requestEarlyShare(booking.id, { purpose, reason, recipientName: recipient })
                    setForm(false)
                  })
                }
              >
                {busy === 'share' && <Spinner />}요청 보내기
              </button>
              <button type="button" className={btnSecondary} onClick={() => setForm(false)}>닫기</button>
            </div>
          </div>
        ) : (
          <button type="button" className="text-[12px] text-brand hover:underline" onClick={() => setForm(true)}>
            연락처 조기 공유 요청 (항공·숙박·비자 준비)
          </button>
        )
      )}

      {err && <Notice tone="danger">{err}</Notice>}
    </div>
  )
}
