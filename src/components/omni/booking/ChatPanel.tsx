'use client'

// 옴니 채팅 — 결제 전·번호 공개 전에는 연락처가 든 메시지를 보낼 수 없다 (요청서 §2 필터 적용).
// 화면에서 먼저 안내하고, 최종 판단은 서버가 한다(400 CONTACT_BLOCKED).
import { useState } from 'react'
import useSWR from 'swr'
import * as omniApi from '@/lib/api/omni'
import { ApiError } from '@/lib/api/client'
import { CONTACT_BLOCK_MESSAGE, filterChatMessage } from '@/lib/omni/contact'
import { Notice, Spinner, btnPrimary, errorMessage, textareaCls } from '@/components/omni/ui'

export default function ChatPanel({ offerId, counterpartLabel }: { offerId: string; counterpartLabel: string }) {
  const { data, error, mutate } = useSWR(['omni/messages', offerId], () => omniApi.listMessages(offerId), {
    refreshInterval: 10000,
    shouldRetryOnError: false,
  })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const open = data?.contactsOpen ?? false
  const local = text.trim() ? filterChatMessage(text, open) : null

  async function send() {
    const body = text.trim()
    if (!body) return
    if (local?.blocked) {
      setErr(local.message ?? CONTACT_BLOCK_MESSAGE)
      return
    }
    setBusy(true)
    setErr('')
    try {
      const sent = await omniApi.sendMessage(offerId, body)
      setText('')
      await mutate((prev) => (prev ? { ...prev, messages: [...prev.messages, sent] } : prev), { revalidate: true })
    } catch (e) {
      const b = e instanceof ApiError ? (e.body as { code?: string; message?: string } | null) : null
      setErr(b?.code === 'CONTACT_BLOCKED' ? (b.message ?? CONTACT_BLOCK_MESSAGE) : errorMessage(e, '메시지를 보내지 못했습니다.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-md border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <p className="text-[13px] font-semibold text-ink">{counterpartLabel} · 옴니 채팅</p>
        <p className="text-[11px] text-subtle">{open ? '연락처 공개됨' : '연락처 비공개 기간'}</p>
      </div>
      <div className="max-h-72 space-y-2 overflow-y-auto px-3 py-3">
        {error && <Notice tone="danger">{errorMessage(error, '채팅을 불러오지 못했습니다.')}</Notice>}
        {!error && data && data.messages.length === 0 && (
          <p className="text-[12px] text-muted">업무 내용·일정·준비 자료를 채팅으로 확인하세요.</p>
        )}
        {data?.messages.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-md px-3 py-2 text-[13px] ${m.mine ? 'bg-brand text-white' : 'bg-canvas text-ink'}`}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={`mt-1 text-[10px] ${m.mine ? 'text-white/70' : 'text-subtle'}`}>
                {new Date(m.createdAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-line px-3 py-3">
        {(err || local?.blocked) && <Notice tone="warning">{err || local?.message}</Notice>}
        <textarea
          rows={2}
          className={textareaCls}
          value={text}
          maxLength={2000}
          placeholder="일정·업무·준비 자료를 적어 주세요"
          onChange={(e) => {
            setText(e.target.value)
            setErr('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send()
          }}
        />
        <div className="flex justify-end">
          <button type="button" className={btnPrimary} disabled={busy || !text.trim() || !!local?.blocked} onClick={() => void send()}>
            {busy && <Spinner />}보내기
          </button>
        </div>
      </div>
    </div>
  )
}
