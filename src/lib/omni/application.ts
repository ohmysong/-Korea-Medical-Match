// 통역사 지원서 — 프로필(payload.omni)을 다 채우고 '지원서 제출'을 누르면 payload.omniApplication 에
// 접수 시각을 남긴다. 운영자는 지원자 관리에서 접수 여부와 첨부한 자격증·학위증을 보고 심사한다.
import type { InterpreterProfile } from './types'

export interface OmniApplication {
  submittedAt?: string
}

export function applicationOf(payload: Record<string, unknown> | null | undefined): OmniApplication {
  const raw = payload?.omniApplication
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const submittedAt = (raw as Record<string, unknown>).submittedAt
  return typeof submittedAt === 'string' ? { submittedAt } : {}
}

/** 제출 전에 채워야 하는 항목 — 비어 있으면 제출할 수 있다 */
export function applicationProblems(p: InterpreterProfile): string[] {
  const problems: string[] = []
  const certs = p.certificates ?? []
  const degrees = p.degrees ?? []
  if (!p.displayName?.trim()) problems.push('닉네임을 입력해 주세요.')
  if (!p.introduction?.trim()) problems.push('자기소개를 입력해 주세요.')
  if (!p.languagePairs.length) problems.push('언어쌍을 하나 이상 추가해 주세요.')
  if (!certs.length && !degrees.length) problems.push('보유 자격이나 학위를 하나 이상 등록해 주세요.')
  if (certs.some((c) => !c.fileIds.length)) problems.push('모든 보유 자격에 자격증을 첨부해 주세요.')
  if (degrees.some((d) => !d.fileIds.length)) problems.push('모든 학위에 학위증(졸업증명서)을 첨부해 주세요.')
  return problems
}
