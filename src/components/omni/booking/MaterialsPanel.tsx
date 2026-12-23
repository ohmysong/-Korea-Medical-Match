'use client'

// 업무 자료 — 의뢰사와 확정된 통역사가 함께 올리고 받는다. 올린 사람만 지울 수 있다.
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { attachmentUrl, deleteAttachment, listAttachments, uploadAttachment } from '@/lib/api/request-attachments'
import { useAuth } from '@/lib/auth-context'
import { Notice, Spinner, btnSecondary, errorMessage } from '@/components/omni/ui'
import { useAction } from './useAction'

const MAX = 25 * 1024 * 1024
// 백엔드 validateAttachmentUpload 와 같아야 한다
const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
}

export default function MaterialsPanel({ requestId }: { requestId: string }) {
  const input = useRef<HTMLInputElement>(null)
  const { user } = useAuth()
  const { data, error, mutate } = useSWR(['request-attachments', requestId], () => listAttachments(requestId), { shouldRetryOnError: false })
  const { busy, err, run } = useAction(() => void mutate())
  const [progress, setProgress] = useState(0)
  const [invalid, setInvalid] = useState('')

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const type = TYPES[file.name.split('.').pop()?.toLowerCase() ?? '']
    if (!type) return setInvalid('PDF·PNG·JPG·XLSX·ZIP 파일만 올릴 수 있습니다. 다른 문서는 PDF 나 ZIP 으로 바꿔 주세요.')
    if (file.size > MAX) return setInvalid('25MB 이하 파일만 올릴 수 있습니다.')
    setInvalid('')
    setProgress(0)
    await run('upload', () => uploadAttachment(requestId, file, type, setProgress))
  }

  async function open(id: string) {
    const win = window.open('', '_blank')
    const ok = await run('open', async () => {
      const { downloadUrl } = await attachmentUrl(requestId, id)
      if (win) win.location.href = downloadUrl
      else window.location.href = downloadUrl
    })
    if (!ok) win?.close()
  }

  return (
    <section className="space-y-3 rounded-md border border-line px-4 py-3">
      <h3 className="text-[13px] font-semibold text-ink">업무 자료</h3>
      {error ? (
        <Notice tone="danger">{errorMessage(error, '자료를 불러오지 못했습니다.')}</Notice>
      ) : !data ? (
        <p className="text-[13px] text-muted">불러오는 중…</p>
      ) : data.length === 0 ? (
        <p className="text-[13px] text-muted">발표 자료, 용어집, 회사 소개서처럼 미리 볼 자료를 올려 주세요.</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2 text-[13px]">
              <button type="button" className="min-w-0 flex-1 truncate text-left text-brand hover:underline" onClick={() => void open(f.id)}>{f.fileName}</button>
              <span className="text-[12px] text-subtle">{f.uploadedBy === user?.sub ? '내가 올림' : '상대방'}</span>
              {f.uploadedBy === user?.sub && (
                <button type="button" className="text-[12px] text-muted hover:text-danger" disabled={!!busy} onClick={() => void run('delete', () => deleteAttachment(requestId, f.id))}>삭제</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(invalid || err) && <Notice tone="danger">{invalid || err}</Notice>}
      <input ref={input} type="file" className="hidden" accept={Object.keys(TYPES).map((x) => `.${x}`).join(',')} onChange={(e) => void pick(e)} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnSecondary} disabled={!!busy || !!error} onClick={() => input.current?.click()}>
          {busy === 'upload' ? <><Spinner />올리는 중 {Math.round(progress * 100)}%</> : '자료 올리기'}
        </button>
        <span className="text-[12px] text-subtle">PDF·PNG·JPG·XLSX·ZIP · 25MB 이하</span>
      </div>
    </section>
  )
}
