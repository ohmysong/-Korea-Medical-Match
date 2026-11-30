// 운영자 — 의뢰사(기업) 계정 목록·승인 (백엔드 admin/hospitals: 역할명은 아직 'hospital')
import { apiFetch } from './client'

export interface ClientAccount {
  id: string
  email: string | null
  displayName: string | null
  phone: string | null
  status: string | null
  active: boolean | null
  contactName: string | null
  companyName: string | null
  businessNumber?: string | null
  verificationStatus: string | null
  createdAt?: string | null
}

export const listClients = () => apiFetch<ClientAccount[]>('/admin/hospitals')
export const approveClient = (id: string) => apiFetch<ClientAccount>(`/admin/hospitals/${id}/approve`, { method: 'PATCH' })
