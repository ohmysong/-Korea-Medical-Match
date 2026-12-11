'use client'

// 통역사 자기소개 음성·영상 — 올리는 즉시 저장된다(프로필 저장 버튼과 별개)
import { useRef, useState } from 'react'
import useSWR from 'swr'
import { deleteFile, fileDownloadUrl, listFiles, uploadFile, type ManagedFile } from '@/lib/api/files'
import { Notice, Spinner, btnGhost, btnSecondary, errorMessage } from './ui'

const PURPOSE = 'interpreter_intro_media'
const MAX_BYTES = 100 * 1024 * 1024
const MAX_FILES = 4

// 백엔드 managed-file-policy 의 interpreter_intro_media 와 같아야 한다
const TYPES: Record<string, string[]> = {
  mp3: ['audio/mpeg'],
  wav: ['audio/wav', 'audio/x-wav'],
  m4a: ['audio/mp4', 'audio/x-m4a'],
  ogg: ['audio/ogg'],
  webm: ['audio/webm', 'video/webm'],
  mp4: ['video/mp4', 'audio/mp4'],
  mov: ['video/quicktime'],
}
const ACCEPT = ['audio/*', 'video/*', ...Object.keys(TYPES).map((x) => `.${x}`)].join(',')

/** 확장자에 맞는 MIME — 브라우저가 준 값이 허용 목록에 없으면 확장자 기본값을 쓴다 */
function contentTypeOf(file: File) {
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : ''
  const allowed = TYPES[ext]
  if (!allowed) return null
  const given = file.type.split(';')[0].trim().toLowerCase()
  return allowed.includes(given) ? given : allowed[0]
}

const isVideo = (f: ManagedFile) => f.contentType.startsWith('video/')
const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`)

function Player({ file }: { file: ManagedFile }) {
  const { data, error, isLoading } = useSWR(['file-url', file.id], () => fileDownloadUrl(file.id), { revalidateOnFocus: false })
  if (isLoading) return <p className="text-[12px] text-muted">불러오는 중…</p>
  if (error || !data) return <p className="text-[12px] text-danger">재생 주소를 받지 못했습니다.</p>
  return isVideo(file) ? (
    <video controls preload="metadata" src={data.downloadUrl} className="mt-2 max-h-72 w-full rounded-md bg-ink" />
  ) : (
    <audio controls preload="metadata" src={data.downloadUrl} className="mt-2 w-full" />
  )
}

/** 소개 음성·영상 목록(보기 전용) — 운영자 상세, 의뢰사 후보 카드에서 쓴다. 파일이 없으면 emptyText(없으면 아무것도) 표시 */
export function IntroMediaView({ userId, emptyText }: { userId: string; emptyText?: string }) {
  const { data: files = [], error, isLoading } = useSWR(['files', PURPOSE, userId], () => listFiles(PURPOSE, userId), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  const [playing, setPlaying] = useState<string | null>(null)
  if (isLoading) return null
  if (error) return emptyText ? <p className="text-[12px] text-subtle">소개 파일을 불러오지 못했습니다.</p> : null
  if (!files.length) return emptyText ? <p className="text-[12px] text-subtle">{emptyText}</p> : null
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-1.5">
        {files.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setPlaying(playing === f.id ? null : f.id)}
            aria-expanded={playing === f.id}
            className={`inline-flex h-8 max-w-full items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors ${
              playing === f.id ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong text-ink-2 hover:border-ink'
            }`}
          >
            <span aria-hidden>{isVideo(f) ? '▶' : '♪'}</span>
            <span className="truncate">{isVideo(f) ? '소개 영상' : '소개 음성'} · {f.fileName}</span>
          </button>
        ))}
      </div>
      {playing && files.some((f) => f.id === playing) && <Player file={files.find((f) => f.id === playing)!} />}
    </div>
  )
}

export default function IntroMediaUpload({ userId }: { userId: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { data: files = [], error, isLoading, mutate } = useSWR(['files', PURPOSE, userId], () => listFiles(PURPOSE, userId))
  const [progress, setProgress] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMsg(null)
    const contentType = contentTypeOf(file)
    if (!contentType) return setMsg({ tone: 'danger', text: `올릴 수 없는 형식입니다. ${Object.keys(TYPES).join(', ')} 파일만 올릴 수 있습니다.` })
    if (file.size > MAX_BYTES) return setMsg({ tone: 'danger', text: `파일이 너무 큽니다(${sizeLabel(file.size)}). 100MB 이하로 올려 주세요.` })
    setProgress(0)
    try {
      await uploadFile({ purpose: PURPOSE, targetId: userId, file, contentType, onProgress: setProgress })
      await mutate()
      setMsg({ tone: 'success', text: `${file.name} 을(를) 올렸습니다.` })
    } catch (err) {
      setMsg({ tone: 'danger', text: errorMessage(err, '파일을 올리지 못했습니다.') })
    } finally {
      setProgress(null)
    }
  }

  async function remove(f: ManagedFile) {
    setDeleting(f.id)
    setMsg(null)
    try {
      await deleteFile(f.id)
      await mutate(files.filter((x) => x.id !== f.id), { revalidate: false })
      if (playing === f.id) setPlaying(null)
    } catch (err) {
      setMsg({ tone: 'danger', text: errorMessage(err, '삭제하지 못했습니다.') })
    } finally {
      setDeleting(null)
    }
  }

  const uploading = progress !== null
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium text-ink-2">자기소개 음성·영상</span>
        <span className="text-[12px] text-subtle">한국어·외국어 소개 · mp3·m4a·wav·mp4·mov 등 · 파일당 100MB · 최대 {MAX_FILES}개</span>
      </div>

      {isLoading ? (
        <p className="text-[13px] text-muted">불러오는 중…</p>
      ) : error ? (
        <Notice tone="warning">올린 파일 목록을 불러오지 못했습니다 ({errorMessage(error, '')}).</Notice>
      ) : files.length > 0 ? (
        <ul className="mb-3 divide-y divide-line rounded-md border border-line">
          {files.map((f) => (
            <li key={f.id} className="px-3 py-2.5">
              <div className="flex items-center gap-3">
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-wash text-[11px] font-semibold text-muted">
                  {isVideo(f) ? '영상' : '음성'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] text-ink">{f.fileName}</p>
                  <p className="text-[12px] text-subtle">{sizeLabel(Number(f.sizeBytes))}</p>
                </div>
                <button type="button" className={btnGhost} onClick={() => setPlaying(playing === f.id ? null : f.id)} aria-expanded={playing === f.id}>
                  {playing === f.id ? '닫기' : isVideo(f) ? '보기' : '듣기'}
                </button>
                <button type="button" className={btnGhost} disabled={deleting === f.id} onClick={() => remove(f)}>
                  {deleting === f.id ? '삭제 중…' : '삭제'}
                </button>
              </div>
              {playing === f.id && <Player file={f} />}
            </li>
          ))}
        </ul>
      ) : null}

      <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={onPick} />
      <button
        type="button"
        className={btnSecondary}
        disabled={uploading || files.length >= MAX_FILES || !!error}
        onClick={() => inputRef.current?.click()}
      >
        {uploading ? (
          <>
            <Spinner />
            올리는 중 {Math.round((progress ?? 0) * 100)}%
          </>
        ) : (
          '+ 음성·영상 파일 올리기'
        )}
      </button>
      {files.length >= MAX_FILES && <p className="mt-1.5 text-[12px] text-subtle">최대 {MAX_FILES}개까지 올릴 수 있습니다. 새로 올리려면 하나를 삭제해 주세요.</p>}
      <p className="mt-1.5 text-[12px] text-subtle">올리면 바로 저장됩니다(프로필 저장 버튼과 별개). 운영자가 확인하고, 승인된 뒤에는 의뢰사가 추천 후보를 볼 때 함께 듣거나 볼 수 있습니다.</p>
      {msg && <div className="mt-2"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </div>
  )
}
