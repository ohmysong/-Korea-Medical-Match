import { apiFetch } from './client'
import type { AuthenticatedUser, LoginResponse } from './types'

export function login(email: string, password: string) {
  return apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    auth: false,
  })
}

export function me() {
  return apiFetch<AuthenticatedUser>('/auth/me')
}

/** 의뢰사(기업) 가입 신청 — 승인 대기 계정 생성. 운영자 승인 후 의뢰를 등록할 수 있다 */
export function clientSignup(input: {
  companyName: string
  contactName: string
  email: string
  phone: string
  password: string
  businessNumber?: string
  agreePrivacy: boolean
}) {
  return apiFetch<{ id: string; status: string }>('/auth/client-signup', {
    method: 'POST',
    body: JSON.stringify(input),
    auth: false,
  })
}

/** 통역사 가입 — 지원서 + 승인 대기 로그인 계정. 승인 전에도 로그인해 프로필을 작성할 수 있다 */
export function interpreterSignup(input: {
  name: string
  email: string
  phone: string
  country?: string | null
  password: string
  agreePrivacy: boolean
}) {
  return apiFetch<{ id: string; status: string }>('/auth/interpreter-signup', {
    method: 'POST',
    body: JSON.stringify(input),
    auth: false,
  })
}

/** 비밀번호 찾기 — 계정이 있으면 재설정 링크 메일 발송(있는지 여부는 알려 주지 않음) */
export function requestPasswordReset(email: string) {
  return apiFetch<{ ok: true }>('/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ email }),
    auth: false,
  })
}

/** 메일 링크의 토큰으로 새 비밀번호 저장 */
export function confirmPasswordReset(token: string, password: string) {
  return apiFetch<{ ok: true; email: string }>('/auth/password-reset/confirm', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
    auth: false,
  })
}

/** 아이디(이메일) 찾기 — 이름·연락처가 맞으면 일부를 가린 이메일 */
export function findEmail(name: string, phone: string) {
  return apiFetch<{ emails: string[] }>('/auth/find-email', {
    method: 'POST',
    body: JSON.stringify({ name, phone }),
    auth: false,
  })
}

/** 내 계정에 비밀번호가 설정돼 있는지 */
export function passwordStatus() {
  return apiFetch<{ hasPassword: boolean }>('/auth/password')
}

/** 비밀번호 변경 — 비밀번호가 아직 없는 계정은 currentPassword 없이 설정 */
export function changePassword(input: { currentPassword?: string; newPassword: string }) {
  return apiFetch<{ ok: true }>('/auth/password', { method: 'POST', body: JSON.stringify(input) })
}
