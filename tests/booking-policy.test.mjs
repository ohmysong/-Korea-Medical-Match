// 「OMNI 매칭 연락처·취소환불 개발요청서」(2026-11-30) §4 개발 검수 예시 + 경계 사례
import test from 'node:test'
import assert from 'node:assert/strict'
import { quote } from '../src/lib/omni/pricing.ts'
import {
  POLICY_USER_PROPOSAL, POLICY_RELAXED, bookedDays, cancellationQuote, cancellationKey, nextRefundState, percentOf, policyByVersion,
} from '../src/lib/omni/cancellation.ts'
import { contactVisibility, revealAt, filterChatMessage, findContacts, maskContacts } from '../src/lib/omni/contact.ts'
import { mergeCandidates, decideConfirmation, canApply, isListed, totalChargeKrw, withinBudget } from '../src/lib/omni/booking.ts'

const seoul = { workplace: 'ONSITE', delivery: 'IN_PERSON', type: 'EXHIBITION_CENTER', country: 'KR', city: '서울' }
const session = (id, date, place = seoul, timezone = 'Asia/Seoul', off = '+09:00') =>
  ({ id, startsAt: `${date}T09:00:00${off}`, endsAt: `${date}T18:00:00${off}`, timezone, place })

// ───── 취소·환불 ─────

test('복제한 결제 산식이 pricing.quote 와 일치한다', () => {
  for (const w of [0, 1, 99, 133000, 266000, 300000, 1234567]) {
    assert.equal(totalChargeKrw(w), quote({ workKrw: w }).chargeKrw)
    const q = quote({ workKrw: w })
    assert.deepEqual([percentOf(w, 30), percentOf(q.clientFeeKrw, 10)], [q.clientFeeKrw, q.feeVatKrw])
  }
})

test('300,000원 1일 예약을 전날 취소 → 보상금 150,000 · 유지 수수료 45,000 · 399,000 중 199,500 환불', () => {
  const days = bookedDays([session('s1', '2026-12-10')], { s1: 300000 })
  const r = cancellationQuote({ policy: POLICY_USER_PROPOSAL, days, cancelDates: ['2026-12-10'], receivedAt: '2026-12-09T15:00:00+09:00', cause: 'CLIENT' })
  assert.equal(r.lines[0].ratePct, 50)
  assert.deepEqual([r.compensationKrw, r.retainedFeeKrw, r.retainedFeeVatKrw], [150000, 45000, 4500])
  assert.deepEqual([r.originalChargeKrw, r.refundKrw, r.clientBurdenKrw], [399000, 199500, 199500])
  assert.equal(r.isFullCancellation, true)
  assert.equal(r.interpreterPayoutKrw, 150000)
})

test('유지 수수료 부가세 미적용 정책이면 환불액이 4,500원 늘어난다', () => {
  const days = bookedDays([session('s1', '2026-12-10')], { s1: 300000 })
  const r = cancellationQuote({ policy: { ...POLICY_USER_PROPOSAL, vatOnRetainedFee: false }, days, cancelDates: ['2026-12-10'], receivedAt: '2026-12-09T10:00:00+09:00', cause: 'CLIENT' })
  assert.equal(r.refundKrw, 204000)
})

test('월·화 이틀 예약을 일요일에 모두 취소 → 월 50%, 화 30%', () => {
  // 2026-12-07 월, 12-08 화, 12-06 일
  const days = bookedDays([session('m', '2026-12-07'), session('t', '2026-12-08')], { m: 300000, t: 300000 })
  const r = cancellationQuote({ policy: POLICY_USER_PROPOSAL, days, cancelDates: ['2026-12-07', '2026-12-08'], receivedAt: '2026-12-06T20:00:00+09:00', cause: 'CLIENT' })
  assert.deepEqual(r.lines.map((l) => [l.date, l.daysBefore, l.ratePct]), [['2026-12-07', 1, 50], ['2026-12-08', 2, 30]])
  assert.equal(r.compensationKrw, 150000 + 90000)
})

test('요율 구간: 8일 이상 0 · 4~7일 30(완화 20) · 2~3일 30 · 전날 50 · 당일 100 · 노쇼 100', () => {
  const days = bookedDays([session('s', '2026-12-20')], { s: 100000 })
  const rate = (policy, receivedDate, cause = 'CLIENT') =>
    cancellationQuote({ policy, days, cancelDates: ['2026-12-20'], receivedAt: `${receivedDate}T12:00:00+09:00`, cause }).lines[0].ratePct
  assert.deepEqual(
    ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map((d) => rate(POLICY_USER_PROPOSAL, d)),
    [0, 0, 30, 30, 30, 30, 50, 100],
  )
  assert.equal(rate(POLICY_RELAXED, '2026-12-15'), 20)
  assert.equal(rate(POLICY_RELAXED, '2026-12-17'), 30)
  assert.equal(rate(POLICY_USER_PROPOSAL, '2026-12-20', 'CLIENT_NO_SHOW'), 100)
  assert.throws(() => rate(POLICY_USER_PROPOSAL, '2026-12-12', 'CLIENT_NO_SHOW'), /NO_SHOW_ONLY_ON_WORK_DAY/)
  assert.equal(policyByVersion(POLICY_RELAXED.version), POLICY_RELAXED)
  assert.throws(() => policyByVersion('nope'), /UNKNOWN_CANCELLATION_POLICY/)
})

test('해외 행사는 현지 시간으로 날짜 경계를 계산한다', () => {
  const berlin = { ...seoul, country: 'DE', city: 'Berlin' }
  const days = bookedDays([session('b', '2026-12-10', berlin, 'Europe/Berlin', '+01:00')], { b: 300000 })
  // 한국 시간 12-09 07:00 = 베를린 12-08 23:00 → 2일 전(30%). 한국 날짜로 계산했다면 전날(50%)
  const r = cancellationQuote({ policy: POLICY_USER_PROPOSAL, days, cancelDates: ['2026-12-10'], receivedAt: '2026-12-09T07:00:00+09:00', cause: 'CLIENT' })
  assert.deepEqual([r.lines[0].timeZone, r.lines[0].daysBefore, r.lines[0].ratePct], ['Europe/Berlin', 2, 30])
})

test('부분 취소: 수행한 날은 수행분으로 남고 남은 근무일을 돌려준다', () => {
  const days = bookedDays([session('a', '2026-12-07'), session('b', '2026-12-08'), session('c', '2026-12-09')], { a: 300000, b: 300000, c: 300000 }, ['a'])
  const r = cancellationQuote({ policy: POLICY_USER_PROPOSAL, days, cancelDates: ['2026-12-09'], receivedAt: '2026-12-07T19:00:00+09:00', cause: 'CLIENT' })
  assert.equal(r.lines[0].ratePct, 30)
  assert.equal(r.remainingChargeKrw, quote({ workKrw: 600000 }).chargeKrw)
  assert.equal(r.refundKrw, quote({ workKrw: 900000 }).chargeKrw - r.clientBurdenKrw)
  assert.deepEqual(r.remainingDates, ['2026-12-07', '2026-12-08'])
  assert.equal(r.isFullCancellation, false)
  assert.throws(() => cancellationQuote({ policy: POLICY_USER_PROPOSAL, days, cancelDates: ['2026-12-07'], receivedAt: '2026-12-07T19:00:00+09:00', cause: 'CLIENT' }), /ALREADY_PERFORMED/)
})

test('통역사 사정 취소는 미수행분 통역료·수수료 전액 환불, 다툼은 보류', () => {
  const days = bookedDays([session('s', '2026-12-10')], { s: 300000 })
  const base = { policy: POLICY_USER_PROPOSAL, days, cancelDates: ['2026-12-10'], receivedAt: '2026-12-10T08:00:00+09:00' }
  const i = cancellationQuote({ ...base, cause: 'INTERPRETER' })
  assert.deepEqual([i.refundKrw, i.interpreterPayoutKrw, i.retainedFeeKrw], [399000, 0, 0])
  const d = cancellationQuote({ ...base, cause: 'DISPUTED' })
  assert.deepEqual([d.status, d.refundKrw, d.interpreterPayoutKrw], ['HOLD', 0, 0])
})

test('경비에는 취소율을 적용하지 않고 대납 실비만 남긴다', () => {
  const days = bookedDays([session('s', '2026-12-10')], { s: 300000 })
  const r = cancellationQuote({
    policy: POLICY_USER_PROPOSAL, days, cancelDates: ['2026-12-10'], receivedAt: '2026-12-09T10:00:00+09:00', cause: 'CLIENT',
    expense: { collectedKrw: 120000, unrecoverableAdvanceKrw: 45000 },
  })
  assert.deepEqual([r.expenseRefundKrw, r.expenseReimburseKrw, r.refundKrw], [75000, 45000, 199500 + 75000])
})

test('취소 재전송·PG 지연에도 중복 환불하지 않는다', () => {
  assert.equal(cancellationKey('bk1', ['2026-12-08', '2026-12-07', '2026-12-08']), cancellationKey('bk1', ['2026-12-07', '2026-12-08']))
  assert.equal(nextRefundState('REQUESTED', 'TIMEOUT'), 'REFUND_PENDING')
  assert.equal(nextRefundState('REFUND_PENDING', 'TIMEOUT'), 'REFUND_PENDING')
  assert.equal(nextRefundState('REFUND_PENDING', 'SUCCEEDED'), 'REFUNDED')
  assert.equal(nextRefundState('REFUNDED', 'FAILED'), 'REFUNDED')
  assert.equal(nextRefundState('REFUNDED', 'SUCCEEDED'), 'REFUNDED')
})

// ───── 연락처 공개 ─────

const reveal = (over) => contactVisibility({
  state: 'CONFIRMED', firstWorkDate: '2026-12-02', timeZone: 'Asia/Seoul', viewerId: 'client', ownerId: 'intp', earlyShares: [], now: '2026-11-30T15:00:00+09:00', ...over,
})

test('이틀 뒤 행사를 오늘 결제 → 오늘은 비공개, 내일 00:00 공개, 공개 전 취소 시 열리지 않음', () => {
  assert.deepEqual([reveal({}).visible, reveal({}).reason], [false, 'NOT_YET'])
  assert.equal(reveal({}).revealAt, '2026-11-30T15:00:00.000Z') // = 12-01 00:00 KST
  assert.equal(reveal({ now: '2026-11-30T23:59:59+09:00' }).visible, false)
  assert.equal(reveal({ now: '2026-12-01T00:00:00+09:00' }).visible, true)
  assert.equal(reveal({ state: 'CANCELLED', now: '2026-12-01T09:00:00+09:00' }).visible, false)
  assert.equal(reveal({ state: 'PENDING_PAYMENT', now: '2026-12-01T09:00:00+09:00' }).visible, false)
})

test('전날·당일 새로 확정된 예약은 확정 즉시 공개', () => {
  assert.equal(reveal({ firstWorkDate: '2026-11-30' }).visible, true)
  assert.equal(reveal({ firstWorkDate: '2026-12-01' }).visible, true)
})

test('해외 행사는 현지 전날 00:00 에 공개', () => {
  assert.equal(revealAt('2026-12-10', 'Europe/Berlin'), '2026-12-08T23:00:00.000Z')
  assert.equal(revealAt('2026-12-10', 'America/New_York'), '2026-12-09T05:00:00.000Z')
})

test('부분 취소 후 남은 첫 근무일로 공개일을 다시 계산', () => {
  assert.equal(reveal({ firstWorkDate: '2026-12-05', now: '2026-12-01T09:00:00+09:00' }).visible, false)
})

test('행사 5일 전 비자 준비 조기 공유: 소유자 동의 후 요청자에게만 공개', () => {
  const base = { firstWorkDate: '2026-12-05', now: '2026-11-30T12:00:00+09:00' }
  const pending = { requesterId: 'client', ownerId: 'intp', reason: '비자 초청장', purpose: 'VISA', requestedAt: '2026-11-30T10:00:00+09:00', consentedAt: null }
  assert.equal(reveal({ ...base, earlyShares: [pending] }).visible, false)
  const ok = { ...pending, consentedAt: '2026-11-30T11:00:00+09:00' }
  assert.deepEqual([reveal({ ...base, earlyShares: [ok] }).visible, reveal({ ...base, earlyShares: [ok] }).reason], [true, 'EARLY_SHARE'])
  // 다른 사람이 보는 소유자 번호에는 적용 안 됨 (반대 방향)
  assert.equal(reveal({ ...base, earlyShares: [ok], viewerId: 'intp', ownerId: 'client' }).visible, false)
  // 같은 날 취소 시 요율: 사용자 제시안 30%, 완화안 20%
  const days = bookedDays([session('s', '2026-12-05')], { s: 300000 })
  const at = { days, cancelDates: ['2026-12-05'], receivedAt: '2026-11-30T18:00:00+09:00', cause: 'CLIENT' }
  assert.equal(cancellationQuote({ ...at, policy: POLICY_USER_PROPOSAL }).lines[0].ratePct, 30)
  assert.equal(cancellationQuote({ ...at, policy: POLICY_RELAXED }).lines[0].ratePct, 20)
})

// ───── 채팅 연락처 필터 ─────

test('전화번호·이메일·메신저 아이디·링크는 막는다', () => {
  const blocked = [
    '제 번호는 010-1234-5678 입니다', '01012345678로 연락주세요', '+82 10 1234 5678', '02)345-6789',
    '공일공 일이삼사 오육칠팔', '０１０ １２３４ ５６７８',
    'kim.interp@gmail.com 으로 보내주세요', 'kim (at) naver (dot) com',
    '카톡 아이디 omni_kim', '카톡: omnikim', 'wechat id: zhang88', 'LINE ID: tanaka_t', 'telegram @kim_interp',
    '@kim_interp 로 DM 주세요', 'open.kakao.com/o/abc123', 't.me/kiminterp', '아이디는 kimkim92',
  ]
  for (const text of blocked) {
    const r = filterChatMessage(text, false)
    assert.equal(r.blocked, true, 'should block: ' + text)
    assert.ok(r.message)
  }
})

test('업무상 숫자(일정·금액·시간·인원)는 통과한다', () => {
  const allowed = [
    '12월 3일 09:00~18:00 코엑스 B홀입니다', '2026-12-03 오전 9시 집합', '통역료 300,000원, 총 399,000원',
    '예산 1,500,000원 이내', '참석자 12명, 부스 번호 A-1023', '반일 4시간 → 종일 8시간 변경 가능할까요?',
    '자료는 12/1까지 드릴게요', '라인 정비 공장 견학이 있습니다', 'production line manager 와 미팅', 'Did you get the deck?',
    '주문번호 20261203001', '1,234,567,890원',
  ]
  for (const text of allowed) assert.equal(filterChatMessage(text, false).blocked, false, 'should allow: ' + text + ' ' + JSON.stringify(findContacts(text)))
})

test('공개 이후에는 필터를 적용하지 않고, 알림 미리보기는 마스킹한다', () => {
  assert.equal(filterChatMessage('010-1234-5678', true).blocked, false)
  assert.equal(maskContacts('연락 010-1234-5678 주세요'), '연락 [연락처 비공개] 주세요')
})

// ───── 지정 의뢰·공고·확정 ─────

test('동일 통역사가 추천·지원 두 경로에 있으면 한 행으로, 적용 견적은 제출 금액', () => {
  const rows = mergeCandidates(
    [{ interpreterId: 'a', rank: 1, registeredWorkKrw: 300000, evidence: ['반도체 전시 통역 4회', '전자공학 전공', 'x', 'y'] },
     { interpreterId: 'b', rank: 2, registeredWorkKrw: 250000, evidence: [] }],
    [{ interpreterId: 'a', proposedWorkKrw: 280000, submittedAt: '2026-11-30T10:00:00Z' },
     { interpreterId: 'c', proposedWorkKrw: 200000, submittedAt: '2026-11-30T11:00:00Z' }],
  )
  assert.deepEqual(rows.map((r) => [r.interpreterId, r.path, r.workKrw]), [['a', 'BOTH', 280000], ['b', 'RECOMMENDED', 250000], ['c', 'APPLIED', 200000]])
  assert.equal(rows[0].evidence.length, 3)
  assert.equal(rows[0].totalChargeKrw, quote({ workKrw: 280000 }).chargeKrw)
  const cheap = mergeCandidates([{ interpreterId: 'a', rank: 1, registeredWorkKrw: 300000, evidence: [] }], [{ interpreterId: 'c', proposedWorkKrw: 200000, submittedAt: '' }], 'TOTAL_ASC')
  assert.deepEqual(cheap.map((r) => r.interpreterId), ['c', 'a'])
})

test('공고 미게시 지정 의뢰는 공고 목록에 노출되지 않는다', () => {
  assert.equal(isListed({ id: 'p', state: 'DRAFT', headcount: 1, confirmedInterpreterIds: [], budget: null }), false)
  assert.equal(isListed({ id: 'p', state: 'OPEN', headcount: 1, confirmedInterpreterIds: [], budget: null }), true)
})

test('지원은 1회, 예산은 같은 기준(수수료 포함 여부)으로 비교', () => {
  const posting = { id: 'p', state: 'OPEN', headcount: 1, confirmedInterpreterIds: [], budget: { kind: 'TOTAL', capKrw: 399000 } }
  assert.deepEqual(canApply(posting, [], 'a', 300000), { ok: true })
  assert.deepEqual(canApply(posting, [], 'a', 300001), { ok: false, reason: 'OVER_BUDGET' })
  assert.deepEqual(canApply(posting, [{ interpreterId: 'a', proposedWorkKrw: 1, submittedAt: '' }], 'a', 300000), { ok: false, reason: 'ALREADY_APPLIED' })
  assert.equal(withinBudget({ kind: 'WORK', capKrw: 300000 }, 300000), true)
})

test('1명 공고: 결제 승인된 한 명만 확정하고 마감, 결제 실패 시 마감하지 않음, 중복 확정 방지', () => {
  const terms = { sessionIds: ['s1'], scope: '종일 부스 통역', workKrw: 300000 }
  const posting = { id: 'p', state: 'OPEN', headcount: 1, confirmedInterpreterIds: [], budget: null }
  const attempt = (id, payment, path = 'DIRECT', it = terms) => ({ interpreterId: id, path, clientTerms: terms, interpreterTerms: it, payment })
  assert.deepEqual(decideConfirmation(posting, attempt('a', 'FAILED')), { action: 'REJECT', reason: 'PAYMENT_NOT_APPROVED' })
  assert.deepEqual(decideConfirmation(posting, attempt('a', 'APPROVED', 'DIRECT', { ...terms, workKrw: 280000 })), { action: 'REJECT', reason: 'TERMS_MISMATCH' })
  const ok = decideConfirmation(posting, attempt('a', 'APPROVED'))
  assert.deepEqual(ok, { action: 'CONFIRM', postingState: 'CLOSED', remainingSeats: 0 })
  const after = { ...posting, state: 'CLOSED', confirmedInterpreterIds: ['a'] }
  assert.deepEqual(decideConfirmation(after, attempt('b', 'APPROVED', 'APPLICATION')), { action: 'REJECT', reason: 'NO_SEATS' })
  const multi = { ...posting, headcount: 3 }
  assert.deepEqual(decideConfirmation(multi, attempt('a', 'APPROVED')), { action: 'CONFIRM', postingState: 'OPEN', remainingSeats: 2 })
})
