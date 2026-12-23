import { ApiError, apiFetch } from './client'

/** 백엔드 managed-files — S3 에 직접 올리고(서명된 주소), 완료를 알려 검증받는다 */
export type FilePurpose =
  | 'interpreter_intro_media'
  | 'interpreter_certificate'
  | 'interpreter_academic_certificate'
  | 'interpreter_career_evidence'

export interface ManagedFile {
  id: string
  purpose: FilePurpose
  targetId: string
  fileName: string
  contentType: string
  sizeBytes: string
  createdAt: string
}

interface UploadTicket {
  file: ManagedFile
  upload: { uploadUrl: string; expiresInSeconds: number; requiredHeaders: Record<string, string> }
}

export function listFiles(purpose: FilePurpose, targetId: string) {
  return apiFetch<ManagedFile[]>(`/files?purpose=${encodeURIComponent(purpose)}&targetId=${encodeURIComponent(targetId)}`)
}

export function fileDownloadUrl(fileId: string) {
  return apiFetch<{ downloadUrl: string; expiresInSeconds: number }>(`/files/${encodeURIComponent(fileId)}/download-url`)
}

export function deleteFile(fileId: string) {
  return apiFetch<{ id: string; deleted: true }>(`/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' })
}

export function putToStorage(url: string, file: File, headers: Record<string, string>, onProgress?: (ratio: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError(xhr.status, `파일을 올리지 못했습니다. (저장소 응답 ${xhr.status})`))
    xhr.onerror = () => reject(new ApiError(0, '파일 저장소에 연결하지 못했습니다. 네트워크를 확인하거나 운영자에게 문의해 주세요.'))
    xhr.send(file)
  })
}

/** 업로드 주소 발급 → S3 업로드 → 완료 확인 */
export async function uploadFile(input: {
  purpose: FilePurpose
  targetId: string
  file: File
  contentType: string
  onProgress?: (ratio: number) => void
}) {
  const ticket = await apiFetch<UploadTicket>('/files/upload-url', {
    method: 'POST',
    body: JSON.stringify({
      purpose: input.purpose,
      targetId: input.targetId,
      fileName: input.file.name,
      contentType: input.contentType,
      sizeBytes: input.file.size,
    }),
  })
  await putToStorage(ticket.upload.uploadUrl, input.file, ticket.upload.requiredHeaders, input.onProgress)
  const done = await apiFetch<{ file: ManagedFile }>(`/files/${encodeURIComponent(ticket.file.id)}/complete`, { method: 'POST' })
  return done.file
}
