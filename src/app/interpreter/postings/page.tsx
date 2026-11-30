'use client'

// 통역사 — 공고 열람·지원 (요청서 §1): 일정·언어·지역이 맞는 공고만 보이고, 희망 통역료를 1회 제시한다.
// 재입찰·가격 수정은 없다. 예산은 공고가 밝힌 기준(수수료 포함 여부)과 같은 기준으로 비교한다.
import { useState } from 'react'
import useSWR from 'swr'
import * as omniApi from '@/lib/api/omni'
import type { Posting } from '@/lib/api/omni'
import { SellerSettlement } from '@/components/omni/QuoteBreakdown'
import { Badge, Empty, Field, Notice, Page, PageHeader, Spinner, btnPrimary, btnSecondary, errorMessage, inputCls } from '@/components/omni/ui'
import { totalChargeKrw, withinBudget } from '@/lib/omni/booking'
import { SOURCE_LABELS } from '@/lib/omni/booking-labels'
import { industryPathLabel } from '@/lib/omni/catalog'
import { MODE_LABELS, PURPOSE_LABELS, ROLE_LABELS, expenseSummary, formatKrw, pairLabel } from '@/lib/omni/labels'
import { OFFER_STATUS_LABELS } from '@/lib/omni/offer'
import { formatSession } from '@/lib/omni/time'

function budgetLabel(p: Posting) {
  if (!p.budget) return '예산 상한 없음'
  return p.budget.kind === 'TOTAL'
    ? `총 결제액 ${formatKrw(p.budget.capKrw)} 이내 (옴니 수수료·부가세 포함 기준)`
    : `통역료 ${formatKrw(p.budget.capKrw)} 이내 (수수료 제외 기준)`
}

function PostingItem({ posting, onChanged }: { posting: Posting; onChanged: () => void }) {
  const r = posting.request
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(posting.registeredWorkKrw ? String(posting.registeredWorkKrw) : '')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const work = Number(amount) || 0
  const fits = work > 0 && withinBudget(posting.budget, work)

  async function apply() {
    setBusy(true)
    setErr('')
    try {
      await omniApi.applyToPosting(posting.requestId, work)
      setOpen(false)
      onChanged()
    } catch (e) {
      setErr(errorMessage(e, '지원하지 못했습니다.'))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <article className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="brand">잔여 {posting.remainingSeats}/{posting.headcount}명</Badge>
        {posting.applied && <Badge tone="success">지원함</Badge>}
        {posting.myOffer && !posting.applied && <Badge tone="warning">{SOURCE_LABELS[posting.myOffer.source]} 받음</Badge>}
      </div>
      <p className="mt-2 text-[15px] font-semibold text-ink">
        {r.languagePairs.map(pairLabel).join(', ')} · {r.roles.map((x) => ROLE_LABELS[x]).join('·')}
        {r.modes.length > 0 && ` · ${r.modes.map((m) => MODE_LABELS[m]).join('·')}`}
      </p>
      <p className="mt-1 text-[13px] text-muted">
        {r.purposes.map((p) => PURPOSE_LABELS[p]).join(' · ')} · {r.industry.primaryCode ? industryPathLabel(r.industry.primaryCode) : r.industry.otherText}
      </p>
      <ul className="mt-2 space-y-0.5 text-[13px] text-ink-2">
        {r.sessions.map((s) => (
          <li key={s.id} className="tabular">
            {formatSession(s.startsAt, s.timezone)} ~ {formatSession(s.endsAt, s.timezone).split(' ').slice(-2).join(' ')} · {s.place.city}
            {s.place.country !== 'KR' && ` (${s.timezone})`}
          </li>
        ))}
      </ul>
      {r.brief && <p className="mt-2 whitespace-pre-wrap rounded-md bg-canvas px-3 py-2 text-[13px] text-ink-2">{r.brief}</p>}
      <p className="mt-2 text-[13px] text-ink">{budgetLabel(posting)}</p>
      <p className="text-[12px] text-muted">{expenseSummary(r.expenses)}</p>
      {posting.registeredWorkKrw !== null && (
        <p className="text-[12px] text-muted">내 등록 요금 기준 통역료 {formatKrw(posting.registeredWorkKrw)}</p>
      )}

      {posting.applied ? (
        <p className="mt-3 text-[13px] text-ink-2">
          희망 통역료 {formatKrw(posting.myOffer?.proposedWorkKrw ?? 0)}로 지원했습니다 · {OFFER_STATUS_LABELS[posting.myOffer?.status ?? ''] ?? posting.myOffer?.status}
          <span className="block text-[12px] text-muted">지원 금액은 다시 제시할 수 없습니다. 업무 범위가 바뀌면 매칭 제안 화면에서 변경 조건을 제시하세요.</span>
        </p>
      ) : open ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Field label="희망 통역료 (원, 1회 제시)" hint="이 업무 전체에 받을 보수입니다. 옴니 수수료·부가세는 의뢰사가 별도로 부담합니다.">
              <input inputMode="numeric" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
            </Field>
            {work > 0 && (
              <p className={`text-[12px] ${fits ? 'text-muted' : 'text-danger'}`}>
                의뢰사 총 결제예정액 {formatKrw(totalChargeKrw(work))} {fits ? '· 예산 범위 안' : '· 공고 예산을 넘어 지원할 수 없습니다'}
              </p>
            )}
            {err && <Notice tone="danger">{err}</Notice>}
            {confirming ? (
              <div className="space-y-2">
                <Notice tone="warning">지원 후에는 금액을 바꾸거나 다시 제시할 수 없습니다. {formatKrw(work)}로 지원할까요?</Notice>
                <div className="flex gap-2">
                  <button type="button" className={btnPrimary} disabled={busy} onClick={() => void apply()}>{busy && <Spinner />}지원 확정</button>
                  <button type="button" className={btnSecondary} onClick={() => setConfirming(false)}>다시 보기</button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button type="button" className={btnPrimary} disabled={!fits} onClick={() => setConfirming(true)}>지원하기</button>
                <button type="button" className={btnSecondary} onClick={() => setOpen(false)}>닫기</button>
              </div>
            )}
          </div>
          {work > 0 && (
            <div className="rounded-md bg-canvas px-4 py-3">
              <p className="mb-1 text-[12px] font-semibold text-muted">예상 정산 (국내 거주 프리랜서 기준)</p>
              <SellerSettlement workKrw={work} />
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <button type="button" className={btnPrimary} disabled={posting.remainingSeats === 0} onClick={() => setOpen(true)}>희망 통역료 제시하고 지원</button>
        </div>
      )}
    </article>
  )
}

export default function InterpreterPostingsPage() {
  const { data = [], error, isLoading, mutate } = useSWR('omni/postings', () => omniApi.listPostings())
  return (
    <Page>
      <PageHeader title="공고" desc="내 언어·지역·가능 일정에 맞는 공고입니다. 열람과 지원은 무료이며, 희망 통역료는 한 번만 제시합니다." />
      {error && <div className="mb-4"><Notice tone="danger">{errorMessage(error, '공고를 불러오지 못했습니다.')}</Notice></div>}
      {isLoading ? (
        <p className="text-[14px] text-muted">불러오는 중…</p>
      ) : data.length === 0 ? (
        <Empty title="지금 맞는 공고가 없습니다">프로필의 언어·지역과 가능 일정을 최신으로 유지하면 맞는 공고가 보입니다.</Empty>
      ) : (
        <div className="space-y-3">{data.map((p) => <PostingItem key={p.requestId} posting={p} onChanged={() => mutate()} />)}</div>
      )}
    </Page>
  )
}
