// 명세 §6 예약·현장·연장, §7 후기 — 현장 기록·리마인더·연장·완료·수행평가 규칙
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  attendanceVerdict, autoCompleteAt, canRecord, canRequestExtension, completionBlock, dueReminders, extensionPrice, fieldStatus,
  firstShiftPerDay, reviewUnit, validScores,
} from '../src/lib/omni/fieldwork.ts'
import { adjustment } from '../src/lib/omni/pricing.ts'

const place = { workplace: 'ONSITE', delivery: 'IN_PERSON', type: 'EXHIBITION_CENTER', country: 'KR', city: '서울' }
const shift = { startsAt: '2026-12-10T09:00:00+09:00', endsAt: '2026-12-10T18:00:00+09:00', timezone: 'Asia/Seoul', place }
const at = (s) => Date.parse(s)
const ev = (kind, occurredAt, extra = {}) => ({ kind, occurredAt, recordedAt: occurredAt, ...extra })
const empty = fieldStatus([])

test('기록은 순서와 시간대를 지킨다', () => {
  assert.equal(canRecord('RECONFIRMED', shift, empty, at('2026-12-08T23:59:00+09:00')).reason, 'TOO_EARLY')
  assert.equal(canRecord('RECONFIRMED', shift, empty, at('2026-12-09T00:00:00+09:00')).ok, true)
  assert.equal(canRecord('ARRIVED', shift, empty, at('2026-12-10T05:59:00+09:00')).reason, 'TOO_EARLY')
  assert.equal(canRecord('STARTED', shift, empty, at('2026-12-10T09:00:00+09:00')).reason, 'ORDER')
  const arrived = fieldStatus([ev('ARRIVED', '2026-12-10T08:50:00+09:00')])
  assert.equal(canRecord('ARRIVED', shift, arrived, at('2026-12-10T08:55:00+09:00')).reason, 'ALREADY')
  assert.equal(canRecord('STARTED', shift, arrived, at('2026-12-10T09:12:00+09:00')).ok, true)
  assert.equal(canRecord('FINISHED', shift, arrived, at('2026-12-10T18:00:00+09:00')).reason, 'ORDER')
  assert.equal(canRecord('DEPARTED', { ...shift, place: { ...place, workplace: 'REMOTE' } }, empty, at('2026-12-10T08:00:00+09:00')).reason, 'REMOTE')
})

test('정정 기록은 나중 기록이 이기고 원본은 목록에 남는다', () => {
  const events = [
    ev('ARRIVED', '2026-12-10T09:20:00+09:00'),
    { kind: 'ARRIVED', occurredAt: '2026-12-10T08:55:00+09:00', recordedAt: '2026-12-11T10:00:00+09:00', note: '앱 오류' },
  ]
  assert.equal(fieldStatus(events).arrivedAt, '2026-12-10T08:55:00+09:00')
  assert.equal(events.length, 2)
})

test('09:00 도착·09:12 시작이면 정시, 늦거나 기록이 없으면 운영자 판정 전까지 감점 없음', () => {
  const ok = fieldStatus([ev('ARRIVED', '2026-12-10T09:00:00+09:00'), ev('STARTED', '2026-12-10T09:12:00+09:00')])
  assert.equal(attendanceVerdict(shift, ok, null), 'ON_TIME')
  const late = fieldStatus([ev('ARRIVED', '2026-12-10T09:05:00+09:00')])
  assert.equal(attendanceVerdict(shift, late, null), null)
  assert.equal(attendanceVerdict(shift, late, 'EXCUSED'), 'EXCUSED')
  assert.equal(attendanceVerdict(shift, empty, null), null)
})

test('리마인더: 전날 18:00, 3시간 전, 확정 전에 지난 것은 보내지 않음', () => {
  const kinds = (now, confirmed = '2026-12-01T00:00:00Z', st = empty) => dueReminders(shift, st, confirmed, at(now)).map((r) => r.kind)
  assert.deepEqual(kinds('2026-12-09T17:59:00+09:00'), [])
  assert.deepEqual(kinds('2026-12-09T18:00:00+09:00'), ['DAY_BEFORE'])
  assert.deepEqual(kinds('2026-12-09T20:00:00+09:00', '2026-12-09T19:00:00+09:00'), [])
  assert.deepEqual(kinds('2026-12-10T06:00:00+09:00'), ['THREE_HOURS'])
  assert.deepEqual(kinds('2026-12-10T09:10:00+09:00'), ['NOT_ARRIVED'])
  assert.deepEqual(kinds('2026-12-10T09:10:00+09:00', undefined, fieldStatus([ev('ARRIVED', '2026-12-10T08:50:00+09:00')])), [])
  assert.deepEqual(kinds('2026-12-12T09:10:00+09:00'), [])
})

test('해외 근무는 현지 전날 18:00 기준', () => {
  const ny = { startsAt: '2026-12-10T09:00:00-05:00', endsAt: '2026-12-10T18:00:00-05:00', timezone: 'America/New_York', place: { ...place, country: 'US', city: 'New York' } }
  assert.equal(dueReminders(ny, empty, '2026-12-01T00:00:00Z', at('2026-12-09T18:00:00-05:00'))[0].dueAt, '2026-12-09T23:00:00.000Z')
})

test('같은 날 세션이 여럿이면 첫 출근만 알린다', () => {
  const pm = { ...shift, startsAt: '2026-12-10T14:00:00+09:00' }
  assert.deepEqual(firstShiftPerDay([pm, shift]), [shift])
})

test('연장: 등록 단가는 단위 올림, 없으면 시간 비율. 명세 예시 20,000원 연장 = 추가 26,600원', () => {
  const base = { sessionMinutes: 600, sessionWorkKrw: 300000 }
  assert.deepEqual(extensionPrice({ ...base, minutes: 40, overtime: { unitMinutes: 30, krw: 20000 } }), { workKrw: 40000, basis: 'OVERTIME_RATE' })
  assert.deepEqual(extensionPrice({ ...base, minutes: 60, overtime: null }), { workKrw: 30000, basis: 'PRO_RATA' })
  assert.throws(() => extensionPrice({ ...base, minutes: 0, overtime: null }))
  assert.equal(adjustment({ workKrw: 100000 }, { workKrw: 120000 }).chargeKrw, 26600)
  assert.equal(canRequestExtension(shift, at('2026-12-10T08:59:00+09:00')), false)
  assert.equal(canRequestExtension(shift, at('2026-12-10T19:00:00+09:00')), true)
})

test('완료: 남은 근무·이의·미결 연장·보류가 있으면 막고, 자동완료는 종료 기록이 모두 있을 때만', () => {
  const base = { confirmed: true, shifts: [{ endsAt: shift.endsAt, finishedAt: null }], openIssues: 0, openExtensions: 0, heldCancellations: 0, now: at('2026-12-10T18:01:00+09:00') }
  assert.equal(completionBlock(base), null)
  assert.equal(completionBlock({ ...base, now: at('2026-12-10T17:00:00+09:00') }), 'WORK_REMAINING')
  assert.equal(completionBlock({ ...base, openIssues: 1 }), 'OPEN_ISSUE')
  assert.equal(completionBlock({ ...base, openExtensions: 1 }), 'OPEN_EXTENSION')
  assert.equal(completionBlock({ ...base, heldCancellations: 1 }), 'HOLD')
  assert.equal(completionBlock({ ...base, shifts: [] }), 'NOT_CONFIRMED')
  assert.equal(autoCompleteAt([{ finishedAt: null, finishRecordedAt: null }]), null)
  assert.equal(autoCompleteAt([{ finishedAt: '2026-12-10T09:00:00Z', finishRecordedAt: '2026-12-10T10:00:00Z' }]), '2026-12-11T10:00:00.000Z')
})

test('수행평가: 품질 80% + 출근 20%, 한쪽만 있으면 그 값만, EXCUSED 는 제외', () => {
  const five = { accuracy: 5, domain: 5, communication: 5 }
  assert.equal(reviewUnit([], []), null)
  assert.equal(reviewUnit([five], []), 1)
  assert.equal(reviewUnit([], ['LATE']), 0.5)
  assert.equal(reviewUnit([five], ['NO_SHOW']), 0.8)
  assert.equal(reviewUnit([], ['EXCUSED']), null)
  assert.equal(validScores({ accuracy: null, domain: 4, communication: 4 }, true), false)
  assert.equal(validScores({ accuracy: null, domain: 4, communication: 4 }, false), true)
})
