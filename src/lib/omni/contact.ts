// 휴대폰 번호 공개 시점과 채팅 연락처 필터 — 「OMNI 매칭 연락처·취소환불 개발요청서」(2026-11-30) §2.
// 판단은 서버가 한다(프로필·채팅·알림 API 가 비공개 번호를 싣지 않도록). 화면은 같은 함수로 안내 문구만 만든다.
// 백엔드 src/omni/shared 로 복사된다.
import { addDays, startOfLocalDay } from './zoned-date'

// ───────────── 공개 시점 ─────────────

export type BookingState = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED'

export interface EarlyShare {
  /** 요청자(번호를 받을 사람) */
  requesterId: string
  /** 번호 소유자 */
  ownerId: string
  reason: string
  /** 'OUTBOUND_ESCORT'(한국 출발 동행) 등 항공·숙박·비자 준비 사유 구분 */
  purpose: 'FLIGHT' | 'LODGING' | 'VISA' | 'OTHER'
  requestedAt: string
  consentedAt: string | null
  declinedAt?: string | null
}

export interface RevealInput {
  state: BookingState
  /** 취소되지 않은 근무일 중 가장 이른 날과 그 시간대 (부분 취소 후 재계산된 값) */
  firstWorkDate: string | null
  timeZone: string
  viewerId: string
  ownerId: string
  earlyShares?: EarlyShare[]
  now: string
}

export interface RevealDecision {
  visible: boolean
  reason: 'SCHEDULED' | 'EARLY_SHARE' | 'NOT_YET' | 'NOT_CONFIRMED' | 'CANCELLED'
  /** 예약된 공개 시각(UTC ISO). 공개가 중단됐으면 null */
  revealAt: string | null
}

/** 첫 근무일 전날 00:00 (해당 시간대) */
export function revealAt(firstWorkDate: string, timeZone: string): string {
  return startOfLocalDay(addDays(firstWorkDate, -1), timeZone)
}

export function contactVisibility(input: RevealInput): RevealDecision {
  if (input.state === 'CANCELLED') return { visible: false, reason: 'CANCELLED', revealAt: null }
  // 결제 전에는 비공개. 완료된 예약은 사후 연락(분실물 등)을 위해 확정과 같게 취급한다
  if (input.state !== 'CONFIRMED' && input.state !== 'COMPLETED') {
    return { visible: false, reason: 'NOT_CONFIRMED', revealAt: null }
  }
  if (!input.firstWorkDate) return { visible: false, reason: 'CANCELLED', revealAt: null }
  const at = revealAt(input.firstWorkDate, input.timeZone)
  if (Date.parse(input.now) >= Date.parse(at)) return { visible: true, reason: 'SCHEDULED', revealAt: at }
  const early = (input.earlyShares ?? []).some(
    (s) => s.ownerId === input.ownerId && s.requesterId === input.viewerId && !!s.consentedAt && !s.declinedAt,
  )
  if (early) return { visible: true, reason: 'EARLY_SHARE', revealAt: at }
  return { visible: false, reason: 'NOT_YET', revealAt: at }
}

/** 조기 공유는 결제 완료(확정) 후에만 요청할 수 있다 */
export function canRequestEarlyShare(state: BookingState): boolean {
  return state === 'CONFIRMED'
}

// ───────────── 채팅 연락처 필터 ─────────────

export type ContactKind = 'PHONE' | 'EMAIL' | 'MESSENGER' | 'LINK'

export interface ContactFinding {
  kind: ContactKind
  match: string
}

export interface FilterResult {
  blocked: boolean
  findings: ContactFinding[]
  /** 발신자에게 보여줄 수정 안내 */
  message: string | null
}

const KO_DIGITS: Record<string, string> = { 공: '0', 영: '0', 빵: '0', 일: '1', 이: '2', 삼: '3', 사: '4', 오: '5', 육: '6', 륙: '6', 칠: '7', 팔: '8', 구: '9' }

function normalize(text: string): string {
  return text.normalize('NFKC')
}

const EMAIL = /[A-Za-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|＠|골뱅이)\s*[A-Za-z0-9-]+(?:\s*(?:\.|\(dot\)|\[dot\]|점)\s*[A-Za-z0-9-]+)+/gi
const LINK = /\b(?:open\.kakao\.com|qr\.kakao\.com|pf\.kakao\.com|t\.me|wa\.me|line\.me|instagram\.com|m\.me|telegram\.me|discord\.gg|weixin\.qq\.com)\/?\S*/gi
// 국내: 0 으로 시작하는 9~11자리(구분자 허용). 국제: + 로 시작하는 8~15자리.
const PHONE = /(?:\+\s?\d{1,3}[\s.\-()]*)?(?<![\d,.])0\d{1,2}[\s.\-)]*\d{3,4}[\s.\-]*\d{4}(?![\d,])|\+\s?\d[\d\s.\-()]{7,18}\d/g
const KO_PHONE = /[공영빵일이삼사오육륙칠팔구](?:[\s.\-]*[공영빵일이삼사오육륙칠팔구]){8,}/g
// 메신저 이름 뒤 아이디. 영어 일반어와 겹치는 이름(line·id·messenger)은 ':' '=' 또는 'id' 가 붙을 때만
const MESSENGER = /(?:카카오톡|카톡|kakao(?:talk)?|라인|위챗|wechat|weixin|텔레그램|telegram|왓츠앱|whatsapp|인스타(?:그램)?|instagram|insta|스카이프|skype|디스코드|discord)\s*(?:아이디|id)?\s*[:：=은는]?\s*@?([A-Za-z][A-Za-z0-9._-]{2,})/gi
const MESSENGER_WEAK = /(?:\bline|\bid|아이디|messenger|facebook|페이스북|메신저)\s*(?:id)?\s*(?:[:：=]|은|는)\s*@?([A-Za-z][A-Za-z0-9._-]{2,})|\bline\s+id\s+@?([A-Za-z][A-Za-z0-9._-]{2,})/gi
const HANDLE = /(?<![A-Za-z0-9._%+-])@[A-Za-z][A-Za-z0-9._]{2,}/g

/** 업무상 숫자(금액·날짜·시간·인원)는 통과시키고 식별 가능한 연락처만 찾는다 */
export function findContacts(raw: string): ContactFinding[] {
  const text = normalize(raw)
  const found: ContactFinding[] = []
  const push = (kind: ContactKind, match: string) => found.push({ kind, match: match.trim() })
  const masked = text.replace(EMAIL, (m) => { push('EMAIL', m); return ' ' })
    .replace(LINK, (m) => { push('LINK', m); return ' ' })
  masked.replace(PHONE, (m) => {
    const digits = m.replace(/\D/g, '')
    if (digits.length >= 9 && digits.length <= 15) push('PHONE', m)
    return ' '
  })
  for (const m of masked.match(KO_PHONE) ?? []) {
    const digits = m.replace(/[^공영빵일이삼사오육륙칠팔구]/g, '').split('').map((c) => KO_DIGITS[c]).join('')
    if (digits.startsWith('0') && digits.length >= 9) push('PHONE', m)
  }
  for (const m of masked.matchAll(MESSENGER)) push('MESSENGER', m[0])
  for (const m of masked.matchAll(MESSENGER_WEAK)) push('MESSENGER', m[0])
  for (const m of masked.match(HANDLE) ?? []) push('MESSENGER', m)
  return found
}

export const CONTACT_BLOCK_MESSAGE =
  '연락처(전화번호·이메일·메신저 아이디)는 첫 근무일 전날부터 예약 화면에서 서로 확인할 수 있어요. ' +
  '그 전에는 옴니 채팅으로 대화해 주세요. 항공·숙박·비자 준비로 일찍 필요하면 예약 화면의 ‘연락처 조기 공유 요청’을 이용해 주세요.'

/** 비공개 기간이면 연락처가 들어간 메시지 전송을 막는다. 공개 이후에는 통과 */
export function filterChatMessage(text: string, contactsVisible: boolean): FilterResult {
  if (contactsVisible) return { blocked: false, findings: [], message: null }
  const findings = findContacts(text)
  return findings.length
    ? { blocked: true, findings, message: CONTACT_BLOCK_MESSAGE }
    : { blocked: false, findings: [], message: null }
}

/** 수신자 알림 미리보기 등 서버가 이미 저장된 텍스트를 내보낼 때의 마스킹 */
export function maskContacts(text: string): string {
  let out = normalize(text)
  for (const f of findContacts(text)) out = out.split(f.match).join('[연락처 비공개]')
  return out
}
