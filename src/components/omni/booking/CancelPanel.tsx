'use client'

// 확정 예약 취소 (요청서 §3): 취소 버튼을 누르면 근무일별 요율·최종 부담액·예상 환불액을 먼저 보여 준다.
// 미리보기와 실제 취소는 서버의 같은 정책 함수로 계산한다.
import { useMemo, useState } from 'react'
import useSWR from 'swr'
import * as omniApi from '@/lib/api/omni'
import type { Booking } from '@/lib/api/omni'
import { formatWorkDate } from '@/lib/omni/booking-labels'
import { formatKrw } from '@/lib/omni/labels'
import { localDate } from '@/lib/omni/zoned-date'
import { Notice, Spinner, btnPrimary, btnSecondary, errorMessage, inputCls } from '@/components/omni/ui'

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1 ${strong ? 'border-t border-line pt-2 text-[14px] font-bold text-ink' : 'text-[13px] text-ink-2'}`}>
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  )
}

export default function CancelPanel({ booking, onDone, onClose }: { booking: Booking; onDone: () => void; onClose: () => void }) {
  const asInterpreter = booking.myRole === 'interpreter'
  const dates = booking.remainingDates
  const [picked, setPicked] = useState<string[]>(dates)
  const [noShow, setNoShow] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const sorted = useMemo(() => [...picked].sort(), [picked])
  // 노쇼는 근무일 당일에만 — 오늘(행사 시간대) 근무일을 골랐을 때만 보인다
  const [today] = useState(() => localDate(new Date(), booking.timeZone ?? 'Asia/Seoul'))
  const canNoShow = sorted.length > 0 && sorted.every((d) => d === today)

  const preview = useSWR(
    !asInterpreter && sorted.length ? ['omni/cancel-quote', booking.id, sorted.join(','), noShow && canNoShow] : null,
    () => omniApi.cancellationQuote(booking.id, sorted, noShow && canNoShow),
    { shouldRetryOnError: false, revalidateOnFocus: false },
  )
  const q = preview.data

  async function confirm() {
    setBusy(true)
    setErr('')
    try {
      await omniApi.cancelBooking(booking.id, sorted, asInterpreter ? 'INTERPRETER' : noShow && canNoShow ? 'CLIENT_NO_SHOW' : 'CLIENT', note || undefined)
      onDone()
    } catch (e) {
      setErr(errorMessage(e, '취소하지 못했습니다.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 rounded-md border border-danger/25 bg-surface px-4 py-3">
      <p className="text-[14px] font-semibold text-ink">{asInterpreter ? '통역사 사정으로 근무일 취소' : '예약 취소'}</p>
      <div>
        <p className="mb-1 text-[12px] text-muted">취소할 근무일</p>
        <div className="flex flex-wrap gap-2">
          {dates.map((d) => (
            <label key={d} className="flex items-center gap-1.5 rounded-sm border border-line px-2 py-1 text-[13px] text-ink-2">
              <input
                type="checkbox"
                className="accent-brand"
                checked={picked.includes(d)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, d] : picked.filter((x) => x !== d))}
              />
              {formatWorkDate(d)}
            </label>
          ))}
        </div>
      </div>

      {!asInterpreter && canNoShow && (
        <label className="flex items-center gap-1.5 text-[12px] text-ink-2">
          <input type="checkbox" className="accent-brand" checked={noShow} onChange={(e) => setNoShow(e.target.checked)} />
          당일 노쇼(현장 미진행)로 처리
        </label>
      )}

      {asInterpreter ? (
        <Notice tone="warning">
          통역사 사정으로 취소하면 의뢰사에게 해당 근무일의 통역료·매칭 수수료를 전액 환불하고, 통역사 보상금은 없습니다. 의뢰사는 같은 의뢰로 다른 통역사를 고를 수 있습니다.
        </Notice>
      ) : preview.error ? (
        <Notice tone="danger">{errorMessage(preview.error, '취소 금액을 계산하지 못했습니다.')}</Notice>
      ) : !sorted.length ? (
        <p className="text-[13px] text-muted">취소할 근무일을 고르세요.</p>
      ) : !q ? (
        <p className="text-[13px] text-muted">계산 중…</p>
      ) : (
        <div className="rounded-md bg-canvas px-3 py-2">
          <table className="w-full text-[12px]">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 font-medium">근무일</th>
                <th className="py-1 font-medium">접수 기준</th>
                <th className="py-1 text-right font-medium">요율</th>
                <th className="py-1 text-right font-medium">통역사 보상금</th>
                <th className="py-1 text-right font-medium">유지 수수료</th>
              </tr>
            </thead>
            <tbody className="tabular text-ink">
              {q.lines.map((l) => (
                <tr key={l.date} className="border-t border-line">
                  <td className="py-1">{formatWorkDate(l.date)}</td>
                  <td className="py-1 text-muted">{l.daysBefore === 0 ? '당일' : `${l.daysBefore}일 전`}</td>
                  <td className="py-1 text-right font-semibold">{l.ratePct}%</td>
                  <td className="py-1 text-right">{formatKrw(l.compensationKrw)}</td>
                  <td className="py-1 text-right">{formatKrw(l.retainedFeeKrw + l.retainedFeeVatKrw)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-2">
            <Row label="최초 결제액" value={formatKrw(q.originalChargeKrw)} />
            {q.remainingChargeKrw > 0 && <Row label="남는 근무일 결제액" value={formatKrw(q.remainingChargeKrw)} />}
            <Row label="통역사 보상금 (통역료 × 취소율)" value={formatKrw(q.compensationKrw)} />
            <Row label={`옴니 유지 수수료 (보상금 × 30%)${q.retainedFeeVatKrw ? ' + 부가세' : ''}`} value={formatKrw(q.retainedFeeKrw + q.retainedFeeVatKrw)} />
            <Row label="최종 부담액" value={formatKrw(q.clientBurdenKrw)} />
            <Row label="예상 환불액" value={formatKrw(q.refundKrw)} strong />
          </dl>
          <p className="mt-2 text-[11px] leading-relaxed text-subtle">
            각 근무일의 날짜 경계는 행사 시간대 기준입니다. 카드 결제수수료는 차감하지 않습니다. 의뢰사가 직접 결제한 항공·숙박은 플랫폼 환불에서 제외되며,
            통역사가 대납한 승인 경비는 증빙 확인 후 별도 정산합니다. 정책 {q.policyVersion}
          </p>
        </div>
      )}

      <input className={inputCls} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="취소 사유 (선택)" />
      {err && <Notice tone="danger">{err}</Notice>}
      <div className="flex gap-2">
        <button type="button" className={btnPrimary} disabled={busy || !sorted.length || (!asInterpreter && !q)} onClick={() => void confirm()}>
          {busy && <Spinner />}취소 확정
        </button>
        <button type="button" className={btnSecondary} onClick={onClose}>닫기</button>
      </div>
    </div>
  )
}
