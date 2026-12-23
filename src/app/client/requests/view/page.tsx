'use client'

// 의뢰 상세 — 「OMNI 매칭 연락처·취소환불 개발요청서」(2026-11-30) §1
// 추천 후보(최대 3명)와 공고 지원자를 한 목록으로 보여 주고(동일 통역사는 한 행), 의뢰사가 순위와 무관하게 고른다.
// 지정 의뢰 = 통역사 등록 요금, 공고 지원 = 통역사 제출 금액. 가격 협의(역제안·재입찰·인하 요청)는 없다.
import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import * as requestsApi from '@/lib/api/requests'
import * as omniApi from '@/lib/api/omni'
import type { CandidateRow, CandidatesResponse } from '@/lib/api/omni'
import { ClientQuote } from '@/components/omni/QuoteBreakdown'
import ChatPanel from '@/components/omni/booking/ChatPanel'
import { Badge, Empty, Notice, Page, PageHeader, Section, Spinner, btnPrimary, btnSecondary, errorMessage } from '@/components/omni/ui'
import type { CandidateSort } from '@/lib/omni/booking'
import { BOOKING_STATE_LABELS, PATH_LABELS, SOURCE_LABELS } from '@/lib/omni/booking-labels'
import { industryPathLabel } from '@/lib/omni/catalog'
import {
  DELIVERY_LABELS, MODE_LABELS, PLACE_TYPE_LABELS, PURPOSE_LABELS,
  REQUIRED_INDUSTRY_LABELS, ROLE_LABELS, SCHEDULE_LABELS, WORKPLACE_LABELS, expenseSummary, formatKrw, pairLabel,
} from '@/lib/omni/labels'
import { OFFER_STATUS_LABELS } from '@/lib/omni/offer'
import { readOmniRequest } from '@/lib/omni/request-adapter'
import { formatSession } from '@/lib/omni/time'
import type { RequestInput } from '@/lib/omni/types'
import { IntroMediaView } from '@/components/omni/IntroMediaUpload'

function Dl({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-[8rem_1fr]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function RequestSummary({ omni }: { omni: RequestInput }) {
  const ind = omni.industry
  return (
    <div className="space-y-4">
      <Dl
        rows={[
          ['언어', omni.languagePairs.map(pairLabel).join(', ')],
          ['역할', omni.roles.map((r) => ROLE_LABELS[r]).join(' · ')],
          ['통역 방식', omni.modes.length ? omni.modes.map((m) => MODE_LABELS[m]).join(' · ') : omni.modeAdvice ? '상담 필요' : '-'],
          ['업무·목적', omni.purposes.map((p) => PURPOSE_LABELS[p]).join(' · ')],
          ['주산업', ind.primaryCode ? `${industryPathLabel(ind.primaryCode)} (${ind.primaryCode})` : `직접 입력: ${ind.otherText}`],
          ...(ind.secondaryCodes.length ? [['보조산업', ind.secondaryCodes.map((c) => industryPathLabel(c)).join(' / ')] as [string, string]] : []),
          ['경력 조건', REQUIRED_INDUSTRY_LABELS[omni.requiredIndustry]],
          ['일정 조건', `${SCHEDULE_LABELS[omni.schedule]} · ${omni.headcount}명`],
          ['예산', omni.budget ? `${omni.budget.kind === 'TOTAL' ? '총 결제액' : '통역료'} 상한 ${formatKrw(omni.budget.capKrw)}` : '상한 없음'],
          ['항공·숙박', expenseSummary(omni.expenses)],
        ]}
      />
      <ol className="space-y-2">
        {omni.sessions.map((s, i) => (
          <li key={s.id} className="rounded-md border border-line px-3 py-2 text-[13px]">
            <span className="font-semibold text-ink">일정 {i + 1}</span>{' '}
            <span className="tabular text-ink-2">{formatSession(s.startsAt, s.timezone)} ~ {formatSession(s.endsAt, s.timezone).split(' ').slice(-2).join(' ')}</span>
            <span className="ml-1 text-subtle">({s.timezone})</span>
            <p className="mt-0.5 text-muted">
              {WORKPLACE_LABELS[s.place.workplace]} · {DELIVERY_LABELS[s.place.delivery]}
              {s.place.workplace === 'ONSITE' && ` · ${PLACE_TYPE_LABELS[s.place.type]}`} · {s.place.city}
              {s.place.name && ` · ${s.place.name}`}{s.place.detail && ` / ${s.place.detail}`}
            </p>
          </li>
        ))}
      </ol>
      {omni.brief && <p className="whitespace-pre-wrap rounded-md bg-canvas px-3 py-2 text-[13px] text-ink-2">{omni.brief}</p>}
    </div>
  )
}

const INACTIVE = ['withdrawn', 'declined', 'expired']

function CandidateCard({ row, requestId, seatsFull, onChanged }: { row: CandidateRow; requestId: string; seatsFull: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [paying, setPaying] = useState(false)
  const [detail, setDetail] = useState(false)
  const [chat, setChat] = useState(false)
  const offer = row.offer
  const status = (offer?.status ?? '').toLowerCase()
  const activeOffer = offer && !INACTIVE.includes(status) ? offer : null
  const agreed = !!activeOffer?.terms && (status === 'accepted' || status === 'selected')
  const booked = row.booking && (row.booking.state === 'CONFIRMED' || row.booking.state === 'COMPLETED')
  const canDirect = !booked && !seatsFull && row.workKrw !== null && (!activeOffer || !activeOffer.terms) && !row.applied
  // 서버가 수락된 조건(또는 지원 금액)을 반영해 workKrw·quote 를 계산해 준다
  const workKrw = row.workKrw
  const charge = row.quote?.chargeKrw ?? null

  async function run(key: string, fn: () => Promise<unknown>, fallback: string) {
    setBusy(key)
    setErr('')
    try {
      await fn()
      onChanged()
    } catch (e) {
      setErr(errorMessage(e, fallback))
      onChanged()
    } finally {
      setBusy('')
    }
  }

  return (
    <article className={`rounded-lg border bg-surface p-5 ${booked ? 'border-success' : 'border-line'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {row.rank !== null && <span className="text-[12px] text-subtle">추천 {row.rank}순위</span>}
            <Badge tone={row.applied ? 'brand' : 'neutral'}>{PATH_LABELS[row.path]}</Badge>
            {activeOffer && (activeOffer.source === 'DIRECT' || activeOffer.source === 'ADMIN') && <Badge tone="neutral">{SOURCE_LABELS[activeOffer.source]}</Badge>}
            {row.booking && <Badge tone={booked ? 'success' : 'warning'}>{BOOKING_STATE_LABELS[row.booking.state]}</Badge>}
          </div>
          <p className="mt-1 text-[16px] font-semibold text-ink">{row.displayName}</p>
          {row.introduction && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{row.introduction}</p>}
          <div className="mt-2"><IntroMediaView userId={row.interpreterId} /></div>
        </div>
        <div className="text-right">
          {workKrw !== null && charge !== null ? (
            <>
              <p className="tabular text-[20px] font-bold text-ink">{formatKrw(charge ?? 0)}</p>
              <p className="text-[11px] text-subtle">
                총 결제예정액 · 수수료·부가세 포함 · {row.applied ? '지원 견적' : '등록 요금'}
              </p>
              {row.withinBudget === false && <p className="text-[11px] text-warning">예산 초과</p>}
            </>
          ) : (
            <p className="text-[13px] text-warning">등록 요금 확인 필요</p>
          )}
        </div>
      </div>

      {row.reviews && (
        <div className="mt-3 text-[13px]">
          <p className="text-ink-2"><span className="tabular font-semibold text-ink">평가 {row.reviews.average.toFixed(1)}</span> / 5 · {row.reviews.count}건</p>
          {row.reviews.recent.filter((r) => r.comment).slice(0, 2).map((r) => (
            <p key={r.createdAt} className="mt-1 line-clamp-2 text-muted">“{r.comment}”</p>
          ))}
        </div>
      )}

      {row.evidence.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {row.evidence.slice(0, 3).map((e) => (
            <li key={e} className="rounded-sm bg-canvas px-2 py-1 text-[12px] text-ink-2">{e}</li>
          ))}
        </ul>
      )}

      {activeOffer?.pendingTerms && (
        <div className="mt-3 rounded-md border border-warning/25 bg-warning-soft px-3 py-2 text-[13px]">
          <p className="font-semibold text-ink">업무 범위 변경 제안</p>
          <p className="text-ink-2">{activeOffer.pendingTerms.scope} · 새 통역료 {formatKrw(activeOffer.pendingTerms.workKrw)}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => run('terms-yes', () => omniApi.respondTermsChange(activeOffer.id, true), '응답하지 못했습니다.')}>변경 조건 동의</button>
            <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => run('terms-no', () => omniApi.respondTermsChange(activeOffer.id, false), '응답하지 못했습니다.')}>기존 조건 유지</button>
          </div>
        </div>
      )}

      {(detail || paying) && workKrw !== null && (
        <div className="mt-3 max-w-md rounded-md bg-canvas px-4 py-3">
          <ClientQuote workKrw={workKrw} />
        </div>
      )}

      {err && <div className="mt-3"><Notice tone="danger">{err}</Notice></div>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {booked ? (
          <Link href="/client/bookings" className={btnPrimary}>예약 보기</Link>
        ) : paying ? (
          <>
            <button
              type="button"
              className={btnPrimary}
              disabled={!!busy}
              onClick={() =>
                run('pay', async () => {
                  const b = await omniApi.createBooking(requestId, activeOffer!.id)
                  await omniApi.payBooking(b.id)
                  setPaying(false)
                }, '결제하지 못했습니다.')
              }
            >
              {busy === 'pay' && <Spinner />}{formatKrw(charge ?? 0)} 카드 결제
            </button>
            <button type="button" className={btnSecondary} onClick={() => setPaying(false)}>취소</button>
          </>
        ) : agreed && !activeOffer?.pendingTerms ? (
          <button type="button" className={btnPrimary} disabled={seatsFull} onClick={() => setPaying(true)}>
            {seatsFull ? '자리 마감' : '이 조건으로 결제·예약'}
          </button>
        ) : activeOffer && !agreed && activeOffer.terms ? (
          <span className="text-[13px] text-muted">{OFFER_STATUS_LABELS[status] ?? status} — 통역사가 수락하면 결제할 수 있어요</span>
        ) : canDirect ? (
          <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => run('direct', () => omniApi.sendDirectRequest(requestId, row.interpreterId), '지정 의뢰를 보내지 못했습니다.')}>
            {busy === 'direct' && <Spinner />}등록 요금으로 지정 의뢰
          </button>
        ) : null}
        {!booked && activeOffer && (
          <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => run('withdraw', () => omniApi.withdrawOffer(requestId, activeOffer.id), '철회하지 못했습니다.')}>
            요청 철회
          </button>
        )}
        {workKrw !== null && !paying && (
          <button type="button" className="text-[13px] text-brand hover:underline" onClick={() => setDetail(!detail)}>{detail ? '견적 접기' : '견적 상세'}</button>
        )}
        {activeOffer && (
          <button type="button" className="text-[13px] text-brand hover:underline" onClick={() => setChat(!chat)}>{chat ? '채팅 닫기' : '채팅'}</button>
        )}
      </div>
      {chat && activeOffer && <div className="mt-3"><ChatPanel offerId={activeOffer.id} counterpartLabel={row.displayName} /></div>}
    </article>
  )
}

function PostingControl({ data, requestId, onChanged }: { data: CandidatesResponse; requestId: string; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const { postingState, headcount, confirmedCount, budget } = data.request
  const open = postingState === 'OPEN'

  async function toggle() {
    setBusy(true)
    setErr('')
    try {
      if (open) await omniApi.closePosting(requestId)
      else await omniApi.publishPosting(requestId)
      onChanged()
    } catch (e) {
      setErr(errorMessage(e, '공고 상태를 바꾸지 못했습니다.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[14px] font-semibold text-ink">공고</p>
        <Badge tone={open ? 'success' : 'neutral'}>{open ? '게시 중' : postingState === 'CLOSED' ? '마감' : postingState === 'WITHDRAWN' ? '내림' : '미게시'}</Badge>
      </div>
      <p className="mt-2 text-[13px] text-muted">
        확정 {confirmedCount}/{headcount}명 ·{' '}
        {budget ? `${budget.kind === 'TOTAL' ? '총 결제액(수수료 포함)' : '통역료(수수료 제외)'} ${formatKrw(budget.capKrw)} 이내` : '예산 미입력 — 공고에는 예산이 필요합니다'}
      </p>
      <p className="mt-2 text-[12px] leading-relaxed text-subtle">
        공고를 올리면 일정·언어·예산이 맞는 통역사가 희망 통역료를 한 번 제시해 지원합니다. 게시·지원·마감은 무료이며, 공고 중에도 추천 후보에게 지정 의뢰할 수 있습니다.
      </p>
      {err && <div className="mt-2"><Notice tone="danger">{err}</Notice></div>}
      {confirmedCount < headcount && (
        <button type="button" className={(open ? btnSecondary : btnPrimary) + ' mt-3 w-full'} disabled={busy || (!open && !budget)} onClick={() => void toggle()}>
          {busy && <Spinner />}{open ? '공고 마감' : '공고 올리기'}
        </button>
      )}
    </div>
  )
}

function RequestView() {
  const id = useSearchParams().get('id') ?? ''
  const [sort, setSort] = useState<CandidateSort>('RECOMMENDED')
  const req = useSWR(id ? ['hospital/requests', id] : null, () => requestsApi.getInterpretRequest(id))
  const cands = useSWR(id ? ['omni/candidates', id, sort] : null, () => omniApi.getCandidates(id, sort), { refreshInterval: 30000 })

  if (!id) return <Page><Empty title="의뢰 번호가 없습니다"><Link href="/client" className="text-brand underline">내 의뢰로 이동</Link></Empty></Page>
  if (req.isLoading) return <Page><p className="text-[14px] text-muted">불러오는 중…</p></Page>
  if (req.error || !req.data) {
    return <Page><Notice tone="danger">{errorMessage(req.error, '의뢰를 불러오지 못했습니다.')}</Notice></Page>
  }

  const r = req.data
  const omni = readOmniRequest(r)
  const cancelled = r.status === 'cancelled' || r.omniStage === 'cancelled'
  const data = cands.data
  const seatsFull = !!data && data.request.confirmedCount >= data.request.headcount
  const refresh = () => {
    void cands.mutate()
    void req.mutate()
  }

  return (
    <Page wide>
      <PageHeader
        title="의뢰 상세"
        desc={<span className="tabular">{r.id}{cancelled && ' · 취소됨'}</span>}
        actions={<Link href="/client" className={btnSecondary}>목록으로</Link>}
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-5">
          <Section
            title="후보"
            desc="추천 후보와 공고 지원자를 함께 보여 드립니다. 추천 순위와 관계없이 원하는 통역사를 고르세요. 금액은 옴니 수수료·부가세를 포함한 총 결제예정액입니다."
            aside={
              <div className="flex items-center gap-2 text-[13px]">
                <button type="button" className={sort === 'RECOMMENDED' ? 'font-semibold text-ink' : 'text-brand hover:underline'} onClick={() => setSort('RECOMMENDED')}>추천순</button>
                <span className="text-subtle">·</span>
                <button type="button" className={sort === 'TOTAL_ASC' ? 'font-semibold text-ink' : 'text-brand hover:underline'} onClick={() => setSort('TOTAL_ASC')}>총액 낮은 순</button>
              </div>
            }
          >
            {!omni ? (
              <Notice tone="neutral">이전 방식의 의뢰입니다. 후보 추천은 OMNI 의뢰에서만 제공됩니다.</Notice>
            ) : cands.error ? (
              <Notice tone="danger">{errorMessage(cands.error, '후보를 불러오지 못했습니다.')}</Notice>
            ) : !data ? (
              <p className="text-[13px] text-muted">불러오는 중…</p>
            ) : data.rows.length === 0 ? (
              <Empty title="조건에 맞는 후보가 아직 없습니다">
                공고를 올리면 조건이 맞는 통역사가 직접 지원할 수 있습니다. 날짜·지역·예산 조건을 조정해 보셔도 좋습니다.
              </Empty>
            ) : (
              <div className="space-y-3">
                {data.rows.map((row) => (
                  <CandidateCard key={row.interpreterId} row={row} requestId={id} seatsFull={seatsFull || cancelled} onChanged={refresh} />
                ))}
              </div>
            )}
          </Section>

          <Section title="의뢰 내용">
            {omni ? (
              <RequestSummary omni={omni} />
            ) : (
              <Dl rows={[['언어', r.language ?? '-'], ['내용', r.procedureContent ?? '-'], ['분야', r.department ?? '-'], ['메모', r.notes ?? '-']]} />
            )}
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {omni && data && !cancelled && <PostingControl data={data} requestId={id} onChanged={refresh} />}
          <div className="rounded-lg border border-line bg-surface p-5 text-[12px] leading-relaxed text-muted">
            <p className="mb-1 text-[13px] font-semibold text-ink">진행 방법</p>
            <ol className="list-decimal space-y-1 pl-4">
              <li>지정 의뢰는 통역사 등록 요금으로 보냅니다. 통역사가 수락하면 결제할 수 있어요.</li>
              <li>공고 지원자는 제출한 금액이 적용되며 바로 결제할 수 있어요.</li>
              <li>결제가 승인돼야 예약이 확정되고, 1명 공고는 자동 마감됩니다.</li>
              <li>휴대폰 번호는 첫 근무일 전날 00:00부터 서로 볼 수 있어요. 그 전에는 옴니 채팅을 이용합니다.</li>
            </ol>
            <Link href="/client/bookings" className="mt-3 inline-block text-brand hover:underline">내 예약 보기 →</Link>
          </div>
        </aside>
      </div>
    </Page>
  )
}

export default function RequestViewPage() {
  return (
    <Suspense fallback={<Page><p className="text-[14px] text-muted">불러오는 중…</p></Page>}>
      <RequestView />
    </Suspense>
  )
}
