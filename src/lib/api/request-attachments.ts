// 의뢰 첨부(업무 자료) — 의뢰사와 확정된 통역사만 본다. 백엔드 requests/:id/attachments (S3 서명 주소)
import { apiFetch } from './client'
import { putToStorage } from './files'

export interface RequestAttachment {
  id: string
  uploadedBy: string
  category: 'pre_material' | 'completion_report' | 'dispute_evidence' | 'other'
  fileName: string
  contentType: string
  sizeBytes: string
  createdAt: string
}

const base = (requestId: string) => `/requests/${encodeURIComponent(requestId)}/attachments`

export const listAttachments = (requestId: string) => apiFetch<RequestAttachment[]>(base(requestId))
export const attachmentUrl = (requestId: string, id: string) => apiFetch<{ downloadUrl: string }>(`${base(requestId)}/${id}/download-url`)
export const deleteAttachment = (requestId: string, id: string) => apiFetch(`${base(requestId)}/${id}`, { method: 'DELETE' })

export async function uploadAttachment(requestId: string, file: File, contentType: string, onProgress?: (ratio: number) => void) {
  const ticket = await apiFetch<{ attachment: RequestAttachment; upload: { uploadUrl: string; requiredHeaders: Record<string, string> } }>(
    `${base(requestId)}/upload-url`,
    { method: 'POST', body: JSON.stringify({ category: 'pre_material', fileName: file.name, contentType, sizeBytes: file.size }) },
  )
  await putToStorage(ticket.upload.uploadUrl, file, ticket.upload.requiredHeaders, onProgress)
  await apiFetch(`${base(requestId)}/${ticket.attachment.id}/complete`, { method: 'POST' })
}
