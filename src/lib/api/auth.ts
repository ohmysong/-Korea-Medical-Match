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
