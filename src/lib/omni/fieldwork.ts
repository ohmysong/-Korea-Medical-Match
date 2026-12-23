// 근무 당일 기록·리마인더·연장·완료 판단 — 「옴니 개발 명세」 §6 예약·현장·연장.
// 서버가 판단하고 화면은 같은 함수로 버튼만 고른다. 백엔드 src/omni/shared 로 복사된다.
import type { Session } from './types'
import { addDays, sessionTimeZone, startOfLocalDay, workDate } from './zoned-date'

const MIN = 60000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

// ───────────── 현장 기록 ─────────────

/** 통역사가 누르는 기록. 원격 근무는 ARRIVED 가 '접속' */
export const FIELD_KINDS = ['RECONFIRMED', 'DEPARTED', 'LATE', 'ARRIVED', 'STARTED', 'FINISHED'] as const
export type FieldKind = (typeof FIELD_KINDS)[number]

export interface FieldEvent {
  kind: FieldKind
  /** 실제 시각 (운영자 정정이면 정정된 시각) */
  occurredAt: string
  /** 서버에 남긴 시각 — 같은 종류가 여러 건이면 나중 기록이 이긴다 */
  recordedAt: string
  /** LATE: 도착 예상 시각 */
  eta?: string | null
  note?: string | null
}

export interface FieldStatus {
  reconfirmedAt: string | null
  departedAt: string | null
  late: { at: string; eta: string | null; reason: string | null } | null
  arrivedAt: string | null
  startedAt: string | null
  finishedAt: string | null
}

type Shift = Pick<Session, 'startsAt' | 'endsAt' | 'timezone' | 'place'>

export function fieldStatus(events: FieldEvent[]): FieldStatus {
  const last = (kind: FieldKind) =>
    events.filter((e) => e.kind === kind).sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt)).pop()
  const late = last('LATE')
  return {
    reconfirmedAt: last('RECONFIRMED')?.occurredAt ?? null,
    departedAt: last('DEPARTED')?.occurredAt ?? null,
    late: late ? { at: late.occurredAt, eta: late.eta ?? null, reason: late.note ?? null } : null,
    arrivedAt: last('ARRIVED')?.occurredAt ?? null,
    startedAt: last('STARTED')?.occurredAt ?? null,
    finishedAt: last('FINISHED')?.occurredAt ?? null,
  }
}

export type FieldCheck = { ok: true } | { ok: false; reason: 'TOO_EARLY' | 'TOO_LATE' | 'ALREADY' | 'ORDER' | 'REMOTE' }

const no = (reason: Exclude<FieldCheck, { ok: true }>['reason']): FieldCheck => ({ ok: false, reason })

/** 통역사가 지금 이 기록을 남길 수 있는가 */
export function canRecord(kind: FieldKind, shift: Shift, st: FieldStatus, now: number): FieldCheck {
  const start = Date.parse(shift.startsAt)
  const end = Date.parse(shift.endsAt)
  switch (kind) {
    case 'RECONFIRMED':
      if (st.reconfirmedAt || st.arrivedAt) return no('ALREADY')
      if (now < Date.parse(startOfLocalDay(addDays(workDate(shift), -1), sessionTimeZone(shift)))) return no('TOO_EARLY')
      return now < start ? { ok: true } : no('TOO_LATE')
    case 'DEPARTED':
      if (shift.place.workplace === 'REMOTE') return no('REMOTE')
      if (st.departedAt || st.arrivedAt) return no('ALREADY')
      if (now < start - DAY) return no('TOO_EARLY')
      return now < end ? { ok: true } : no('TOO_LATE')
    case 'LATE':
      // ETA 가 바뀌면 다시 알릴 수 있다
      if (st.arrivedAt) return no('ALREADY')
      if (now < start - DAY) return no('TOO_EARLY')
      return now < end ? { ok: true } : no('TOO_LATE')
    case 'ARRIVED':
      if (st.arrivedAt) return no('ALREADY')
      if (now < start - 3 * HOUR) return no('TOO_EARLY')
      return now < end ? { ok: true } : no('TOO_LATE')
    case 'STARTED':
      if (st.startedAt) return no('ALREADY')
      if (!st.arrivedAt) return no('ORDER')
      return now < end ? { ok: true } : no('TOO_LATE')
    case 'FINISHED':
      if (st.finishedAt) return no('ALREADY')
      return st.startedAt ? { ok: true } : no('ORDER')
  }
}

// ───────────── 출근 판정 ─────────────

export type AttendanceVerdict = 'ON_TIME' | 'LATE' | 'NO_SHOW' | 'EXCUSED'

/**
 * 정시 도착만 자동으로 판정한다. 늦었거나 기록이 없으면 운영자가 사유를 확인해 정할 때까지 null —
 * 버튼 지연이나 확인되지 않은 사유로 감점하지 않는다(명세 §7, §10).
 */
export function attendanceVerdict(shift: Shift, st: FieldStatus, decided: AttendanceVerdict | null): AttendanceVerdict | null {
  if (decided) return decided
  if (st.arrivedAt && Date.parse(st.arrivedAt) <= Date.parse(shift.startsAt)) return 'ON_TIME'
  return null
}

// ───────────── 리마인더 ─────────────

export type ReminderKind = 'DAY_BEFORE' | 'THREE_HOURS' | 'NOT_ARRIVED'

export interface DueReminder {
  kind: ReminderKind
  date: string
  dueAt: string
}

/** 하루에 세션이 여럿이면 그날 첫 출근 기준으로 한 번만 */
export function firstShiftPerDay<T extends Shift>(shifts: T[]): T[] {
  const first = new Map<string, T>()
  for (const s of shifts) {
    const d = workDate(s)
    const cur = first.get(d)
    if (!cur || Date.parse(s.startsAt) < Date.parse(cur.startsAt)) first.set(d, s)
  }
  return [...first.values()].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}

/**
 * 지금 보내야 할 알림. 확정 시점에 이미 지난 알림은 보내지 않는다(명세 §6 알림·정정).
 * 서버가 멈췄다 켜져도 의미가 남아 있는 동안에만 보낸다.
 */
export function dueReminders(shift: Shift, st: FieldStatus, confirmedAt: string, now: number): DueReminder[] {
  const start = Date.parse(shift.startsAt)
  const date = workDate(shift)
  const dayBefore = Date.parse(startOfLocalDay(addDays(date, -1), sessionTimeZone(shift))) + 18 * HOUR
  const plan: { kind: ReminderKind; due: number; until: number; skip: boolean }[] = [
    { kind: 'DAY_BEFORE', due: dayBefore, until: start - 3 * HOUR, skip: false },
    { kind: 'THREE_HOURS', due: start - 3 * HOUR, until: start, skip: !!st.arrivedAt },
    { kind: 'NOT_ARRIVED', due: start + 10 * MIN, until: start + HOUR, skip: !!st.arrivedAt },
  ]
  return plan
    .filter((p) => !p.skip && Date.parse(confirmedAt) <= p.due && now >= p.due && now < p.until)
    .map((p) => ({ kind: p.kind, date, dueAt: new Date(p.due).toISOString() }))
}

// ───────────── 연장 ─────────────

export type ExtensionState = 'REQUESTED' | 'ACCEPTED' | 'PAID' | 'DECLINED' | 'WITHDRAWN' | 'EXPIRED'
export const OPEN_EXTENSION_STATES: ExtensionState[] = ['REQUESTED', 'ACCEPTED']
export const MAX_EXTENSION_MINUTES = 12 * 60
/** 응답·결제가 없으면 요청을 닫는 시간. 자동완료를 무기한 막지 않게 한다 */
export const EXTENSION_TTL_MS = DAY

/**
 * 근무가 시작된 뒤부터 종료 12시간 뒤까지 요청할 수 있다.
 * 시작된 근무일은 취소 대상이 아니므로 연장 결제분이 취소 환불에 섞이지 않는다.
 */
export function canRequestExtension(shift: Pick<Session, 'startsAt' | 'endsAt'>, now: number): boolean {
  return now >= Date.parse(shift.startsAt) && now <= Date.parse(shift.endsAt) + 12 * HOUR
}

export interface ExtensionPrice {
  workKrw: number
  basis: 'OVERTIME_RATE' | 'PRO_RATA'
}

/**
 * 연장 통역료. 등록 요금에 연장 단가가 있으면 단위 올림, 없으면 그날 약정 통역료를 시간 비율로 계산한다.
 * 어느 쪽이든 양측이 금액을 보고 승인해야 확정된다.
 */
export function extensionPrice(input: {
  minutes: number
  sessionMinutes: number
  sessionWorkKrw: number
  overtime: { unitMinutes: number; krw: number } | null
}): ExtensionPrice {
  const { minutes, sessionMinutes, sessionWorkKrw, overtime } = input
  if (!Number.isSafeInteger(minutes) || minutes <= 0 || minutes > MAX_EXTENSION_MINUTES) throw new RangeError('INVALID_MINUTES')
  if (overtime && overtime.unitMinutes > 0 && overtime.krw > 0) {
    return { workKrw: Math.ceil(minutes / overtime.unitMinutes) * overtime.krw, basis: 'OVERTIME_RATE' }
  }
  if (!(sessionMinutes > 0)) throw new RangeError('INVALID_SESSION')
  return { workKrw: Math.round((sessionWorkKrw * minutes) / sessionMinutes), basis: 'PRO_RATA' }
}

// ───────────── 완료 ─────────────

export const AUTO_COMPLETE_AFTER_MS = DAY

export type CompletionBlock = 'NOT_CONFIRMED' | 'WORK_REMAINING' | 'OPEN_ISSUE' | 'OPEN_EXTENSION' | 'HOLD'

export interface CompletionInput {
  confirmed: boolean
  /** 취소되지 않은 세션과 종료 기록 */
  shifts: { endsAt: string; finishedAt: string | null }[]
  openIssues: number
  openExtensions: number
  heldCancellations: number
  now: number
}

/** 의뢰사가 완료를 확인할 수 있는가. 종료 버튼을 못 눌렀어도 예정 종료시각이 지났으면 확인할 수 있다 */
export function completionBlock(i: CompletionInput): CompletionBlock | null {
  if (!i.confirmed || !i.shifts.length) return 'NOT_CONFIRMED'
  if (i.shifts.some((s) => !s.finishedAt && Date.parse(s.endsAt) > i.now)) return 'WORK_REMAINING'
  if (i.openIssues) return 'OPEN_ISSUE'
  if (i.openExtensions) return 'OPEN_EXTENSION'
  if (i.heldCancellations) return 'HOLD'
  return null
}

/** 자동완료 예정 시각. 모든 근무의 종료 기록이 있을 때만 (없으면 null = 자동완료 안 함) */
export function autoCompleteAt(shifts: { finishedAt: string | null; finishRecordedAt: string | null }[]): string | null {
  if (!shifts.length || shifts.some((s) => !s.finishedAt || !s.finishRecordedAt)) return null
  return new Date(Math.max(...shifts.map((s) => Date.parse(s.finishRecordedAt as string))) + AUTO_COMPLETE_AFTER_MS).toISOString()
}

// ───────────── 후기 → 수행평가 ─────────────

export interface ReviewScores {
  /** 통역이 포함되지 않은 업무(가이드·수행 등)면 null */
  accuracy: number | null
  domain: number
  communication: number
}

export function validScores(s: ReviewScores, needsAccuracy: boolean): boolean {
  const ok = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5
  return ok(s.domain) && ok(s.communication) && (needsAccuracy ? ok(s.accuracy) : s.accuracy === null)
}

export function reviewAverage(s: ReviewScores): number {
  const v = [s.accuracy, s.domain, s.communication].filter((x): x is number => x !== null)
  return v.reduce((a, b) => a + b, 0) / v.length
}

const ATTENDANCE_POINT: Partial<Record<AttendanceVerdict, number>> = { ON_TIME: 1, LATE: 0.5, NO_SHOW: 0 }

/** 명세 §7: 품질 (평균−1)/4 를 80%, 출근 지표를 20%. 한 가지뿐이면 그 값만, 둘 다 없으면 null */
export function reviewUnit(reviews: ReviewScores[], verdicts: AttendanceVerdict[]): number | null {
  const quality = reviews.length ? (reviews.reduce((s, r) => s + reviewAverage(r), 0) / reviews.length - 1) / 4 : null
  const points = verdicts.map((v) => ATTENDANCE_POINT[v]).filter((p): p is number => p !== undefined)
  const attendance = points.length ? points.reduce((a, b) => a + b, 0) / points.length : null
  if (quality === null) return attendance
  if (attendance === null) return quality
  return quality * 0.8 + attendance * 0.2
}
