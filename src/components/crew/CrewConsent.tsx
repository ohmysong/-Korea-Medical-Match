'use client'

// 크루·옴니 계정 연결 / 일정 연동 동의 문구.
// 같은 사업자(MAK)가 운영하지만, 크루에서 수집한 정보를 옴니에서(또는 반대로) 쓰는 것은
// 수집 목적과 다른 이용이라 본인이 고르는 선택 동의로 받는다(제3자 제공 아님).
// 문구를 바꾸면 백엔드 CREW_CONSENT_VERSION 도 함께 올린다.
import type { ReactNode } from 'react'

export const CREW_CONSENT_VERSION = 'crew-link-2026-12-04'

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-2 py-1.5">
      <dt className="text-[12px] font-semibold text-muted">{k}</dt>
      <dd className="text-[13px] leading-relaxed text-ink-2">{children}</dd>
    </div>
  )
}

export function AccountLinkTerms() {
  return (
    <dl className="divide-y divide-line">
      <Row k="운영">크루(makcrew)와 옴니(OMNI)는 모두 메디컬 액세스 코리아(MAK)가 운영합니다. 다른 회사에 제공하지 않습니다.</Row>
      <Row k="목적">크루 계정으로 옴니에 로그인하고, 두 계정이 같은 사람의 것임을 확인합니다.</Row>
      <Row k="이용 항목">크루 회원번호, 크루 로그인 이메일. 크루의 등급·평가·병원 업무 기록은 옴니로 가져오지 않습니다.</Row>
      <Row k="보유 기간">연결을 해제하면 즉시 삭제합니다. 동의·철회 기록(일시, 문구 버전)은 동의 사실 확인을 위해 크루와 같이 통역사 계약 종료 후 3년 또는 관련 법령에 따른 보관기간까지 보관 후 파기합니다.</Row>
      <Row k="거부권">동의하지 않을 수 있습니다. 동의하지 않으면 크루 계정으로 옴니에 로그인할 수 없고, 옴니 이메일·비밀번호로만 이용합니다. 크루 이용에는 영향이 없습니다.</Row>
    </dl>
  )
}

export function ScheduleSyncTerms() {
  return (
    <dl className="divide-y divide-line">
      <Row k="목적">크루와 옴니에서 같은 시간에 예약이 겹치지 않게 합니다.</Row>
      <Row k="이용 항목">
        크루 → 옴니: 크루에서 확정된 업무의 시작·종료 시간
        <br />
        옴니 → 크루: 옴니에서 확정된 예약의 시작·종료 시간
        <br />
        <span className="text-muted">병원명·의뢰사명·업무 내용·장소는 주고받지 않습니다.</span>
      </Row>
      <Row k="이용 방법">확정된 시간(현장 업무는 이동시간 앞뒤 2시간 포함)에는 다른 서비스의 추천·배정에서 제외됩니다. 근무 선호·프로필·평가는 각 서비스에서 따로 관리합니다.</Row>
      <Row k="보유 기간">일정이 끝나면 자동 삭제합니다. 연동을 끄거나 계정 연결을 해제하면 즉시 삭제합니다. 각 서비스의 기존 예약은 그대로 유지됩니다.</Row>
      <Row k="거부권">동의하지 않아도 불이익이 없습니다. 다만 일정이 겹치지 않도록 각 서비스에 불가 시간을 직접 등록해야 합니다.</Row>
    </dl>
  )
}

export function ConsentCheck({
  checked,
  onChange,
  required,
  label,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  required: boolean
  label: string
  children: ReactNode
}) {
  return (
    <div className="rounded-md border border-line">
      <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-[14px] text-ink-2">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-brand" />
        <span className="font-medium text-ink">{label}</span>
        <span className={`ml-auto text-[12px] ${required ? 'text-danger' : 'text-subtle'}`}>{required ? '필수' : '선택'}</span>
      </label>
      <details className="border-t border-line px-3 py-2">
        <summary className="cursor-pointer text-[12px] font-medium text-muted">내용 보기</summary>
        <div className="mt-1">{children}</div>
      </details>
    </div>
  )
}
