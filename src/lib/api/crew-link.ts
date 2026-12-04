import { apiFetch } from './client'
import type { LoginResponse } from './types'

export type CrewLoginResult = ({ linked: true } & LoginResponse) | { linked: false; crewEmail: string | null }

export interface CrewLinkStatus {
  linked: boolean
  crewEmail: string | null
  linkedAt: string | null
  scheduleSync: boolean
  lastSyncedAt: string | null
  syncError: boolean
  scheduleSyncAvailable: boolean
  consentVersion: string
}

/** 크루 로그인 토큰으로 옴니 로그인 — 연결된 옴니 계정이 없으면 linked:false */
export function crewLogin(idToken: string) {
  return apiFetch<CrewLoginResult>('/auth/crew/login', { method: 'POST', body: JSON.stringify({ idToken }), auth: false })
}

/** 크루 통역사가 옴니 통역사로 시작 — 새 옴니 계정 + 크루 계정 연결 */
export function crewStart(input: {
  idToken: string
  displayName: string
  phone: string
  email: string
  password: string
  agreePrivacy: boolean
  agreeAccountLink: boolean
  agreeScheduleSync: boolean
}) {
  return apiFetch<LoginResponse & { scheduleSync: boolean }>('/auth/crew/start', { method: 'POST', body: JSON.stringify(input), auth: false })
}

export function getCrewLink() {
  return apiFetch<CrewLinkStatus>('/interpreter/crew-link')
}

export function linkCrew(input: { idToken: string; agreeAccountLink: boolean; agreeScheduleSync: boolean }) {
  return apiFetch<CrewLinkStatus>('/interpreter/crew-link', { method: 'POST', body: JSON.stringify(input) })
}

export function setScheduleSync(enabled: boolean, agree = false) {
  return apiFetch<CrewLinkStatus>('/interpreter/crew-link/schedule-sync', { method: 'PUT', body: JSON.stringify({ enabled, agree }) })
}

export function unlinkCrew() {
  return apiFetch<CrewLinkStatus>('/interpreter/crew-link', { method: 'DELETE' })
}
