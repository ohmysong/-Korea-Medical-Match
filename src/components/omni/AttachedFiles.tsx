'use client'

// 프로필 항목(학위·자격·경력)마다 붙이는 증빙 파일 — 파일은 올리는 즉시 저장소에 올라가고,
// 항목에는 파일 id 만 남긴다. 항목과의 연결은 프로필(또는 경력) 저장 때 함께 저장된다.
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { deleteFile, fileDownloadUrl, listFiles, uploadFile, type FilePurpose, type ManagedFile } from '@/lib/api/files'
import { Spinner, btnGhost, errorMessage } from './ui'

const MAX_BYTES = 25 * 1024 * 1024

// 백엔드 managed-file-policy 의 DOCUMENTS 와 같아야 한다
const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
const ACCEPT = Object.keys(TYPES).map((x) => `.${x}`).join(',')

function contentTypeOf(file: File) {
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : ''
  return TYPES[ext] ?? null
}

const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`)

function useFiles(purpose: FilePurpose, userId: string | undefined) {
  return useSWR(userId ? ['files', purpose, userId] : null, () => listFiles(purpose, userId!), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
}

async function openFile(id: string) {
  // 팝업 차단을 피하려고 클릭 직후 창을 먼저 연다
  const win = window.open('', '_blank')
  try {
    const { downloadUrl } = await fileDownloadUrl(id)
    if (win) win.location.href = downloadUrl
    else window.location.href = downloadUrl
  } catch {
    win?.close()
    alert('파일 주소를 받지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
}

function FileChip({ file, onRemove, removing }: { file: ManagedFile; onRemove?: () => void; removing?: boolean }) {
  return (
    <li className="flex items-center gap-2 rounded-sm border border-line bg-canvas px-2 py-1 text-[12px]">
      <button type="button" onClick={() => openFile(file.id)} className="min-w-0 flex-1 truncate text-left text-brand hover:underline">
        {file.fileName}
      </button>
      <span className="shrink-0 text-subtle">{sizeLabel(Number(file.sizeBytes))}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} disabled={removing} className="shrink-0 text-muted hover:text-danger">
          {removing ? '삭제 중…' : '삭제'}
        </button>
      )}
    </li>
  )
}

/** 보기 전용 — 운영자 검증 화면 등 */
export function AttachedFilesView({ purpose, userId, fileIds }: { purpose: FilePurpose; userId: string | null | undefined; fileIds: string[] | undefined }) {
  const { data: files = [], error, isLoading } = useFiles(purpose, userId ?? undefined)
  const ids = fileIds ?? []
  if (!ids.length) return <span className="text-[12px] text-subtle">증빙 없음</span>
  if (!userId) return <span className="text-[12px] text-subtle">증빙 {ids.length}개 (계정 없음)</span>
  if (isLoading) return <span className="text-[12px] text-subtle">증빙 불러오는 중…</span>
  if (error) return <span className="text-[12px] text-danger">증빙을 불러오지 못했습니다</span>
  const mine = files.filter((f) => ids.includes(f.id))
  if (!mine.length) return <span className="text-[12px] text-subtle">증빙 파일이 삭제되었습니다</span>
  return (
    <ul className="flex flex-wrap gap-1">
      {mine.map((f) => <FileChip key={f.id} file={f} />)}
    </ul>
  )
}

/** 올리기·삭제 — fileIds 를 바꾸면 onChange 로 알린다 */
export default function AttachedFiles({
  purpose,
  userId,
  fileIds,
  onChange,
  label = '증빙 첨부',
}: {
  purpose: FilePurpose
  userId: string | undefined
  fileIds: string[] | undefined
  onChange: (next: string[]) => void
  label?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { data: files = [], error, mutate } = useFiles(purpose, userId)
  const [progress, setProgress] = useState<number | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const ids = fileIds ?? []
  const mine = files.filter((f) => ids.includes(f.id))

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !userId) return
    setErr('')
    const contentType = contentTypeOf(file)
    if (!contentType) return setErr('PDF, PNG, JPG 파일만 올릴 수 있습니다.')
    if (file.size > MAX_BYTES) return setErr(`파일이 너무 큽니다(${sizeLabel(file.size)}). 25MB 이하로 올려 주세요.`)
    setProgress(0)
    try {
      const saved = await uploadFile({ purpose, targetId: userId, file, contentType, onProgress: setProgress })
      await mutate()
      onChange([...ids, saved.id])
    } catch (e2) {
      setErr(errorMessage(e2, '파일을 올리지 못했습니다.'))
    } finally {
      setProgress(null)
    }
  }

  async function remove(f: ManagedFile) {
    setRemoving(f.id)
    setErr('')
    try {
      await deleteFile(f.id)
      await mutate(files.filter((x) => x.id !== f.id), { revalidate: false })
      onChange(ids.filter((id) => id !== f.id))
    } catch (e2) {
      setErr(errorMessage(e2, '삭제하지 못했습니다.'))
    } finally {
      setRemoving(null)
    }
  }

  return (
    <div className="space-y-1.5">
      {mine.length > 0 && (
        <ul className="space-y-1">
          {mine.map((f) => <FileChip key={f.id} file={f} onRemove={() => remove(f)} removing={removing === f.id} />)}
        </ul>
      )}
      <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={onPick} />
      <button type="button" className={btnGhost} disabled={!userId || progress !== null || !!error} onClick={() => inputRef.current?.click()}>
        {progress !== null ? (
          <>
            <Spinner />
            올리는 중 {Math.round(progress * 100)}%
          </>
        ) : (
          `+ ${label}`
        )}
      </button>
      <span className="ml-2 text-[12px] text-subtle">PDF·PNG·JPG · 25MB 이하</span>
      {error && <p className="text-[12px] text-danger">첨부 파일 목록을 불러오지 못했습니다 ({errorMessage(error, '')}).</p>}
      {err && <p className="text-[12px] text-danger">{err}</p>}
    </div>
  )
}
