'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ApiError } from '@/lib/api/client'
import { findEmail, requestPasswordReset } from '@/lib/api/auth'
import AuthShell, { FieldLabel, fieldCls } from '@/components/auth/AuthShell'

type Tab = 'email' | 'password'

const btnCls =
  'inline-flex h-12 w-full items-center justify-center rounded-md bg-brand text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-brand-hover active:bg-brand-press disabled:cursor-wait disabled:opacity-70'

function message(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback
}

function FindEmail() {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [emails, setEmails] = useState<string[] | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !phone.trim()) {
      setError('이름과 연락처를 입력해 주세요.')
      return
    }
    setLoading(true)
    setError('')
    setEmails(null)
    try {
      setEmails((await findEmail(name.trim(), phone.trim())).emails)
    } catch (err) {
      setError(message(err, '아이디를 찾지 못했습니다.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="text-[13px] leading-relaxed text-muted">아이디는 가입할 때 입력한 이메일입니다. 가입 시 입력한 이름과 연락처로 찾을 수 있습니다.</p>
      <div>
        <FieldLabel htmlFor="fe-name" required>이름</FieldLabel>
        <input id="fe-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={fieldCls()} />
      </div>
      <div>
        <FieldLabel htmlFor="fe-phone" required>연락처</FieldLabel>
        <input id="fe-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="010-1234-5678" className={fieldCls()} />
      </div>
      {error && <p role="alert" className="rounded-md border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] text-danger">{error}</p>}
      {emails && (
        <div role="status" className="rounded-md border border-success/25 bg-success-soft px-3.5 py-3 text-[14px] text-success">
          <p>가입된 아이디(이메일)</p>
          <ul className="mt-1.5 font-semibold">
            {emails.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </div>
      )}
      <button type="submit" disabled={loading} className={btnCls}>{loading ? '찾는 중...' : '아이디 찾기'}</button>
    </form>
  )
}

function ResetPassword() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) {
      setError('이메일을 입력해 주세요.')
      return
    }
    setLoading(true)
    setError('')
    try {
      await requestPasswordReset(email.trim())
      setSent(true)
    } catch (err) {
      setError(message(err, '요청을 보내지 못했습니다.'))
    } finally {
      setLoading(false)
    }
  }

  if (sent)
    return (
      <div role="status" className="rounded-md border border-success/25 bg-success-soft px-4 py-4 text-[14px] leading-relaxed text-success">
        가입된 이메일이라면 비밀번호 재설정 링크를 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요. 링크는 1시간 동안 쓸 수 있습니다.
      </div>
    )

  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="text-[13px] leading-relaxed text-muted">가입한 이메일로 비밀번호 재설정 링크를 보내 드립니다.</p>
      <div>
        <FieldLabel htmlFor="rp-email" required>이메일</FieldLabel>
        <input id="rp-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" className={fieldCls()} />
      </div>
      {error && <p role="alert" className="rounded-md border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] text-danger">{error}</p>}
      <button type="submit" disabled={loading} className={btnCls}>{loading ? '보내는 중...' : '재설정 링크 받기'}</button>
    </form>
  )
}

export default function FindAccountPage() {
  const [tab, setTab] = useState<Tab>('password')
  return (
    <AuthShell
      title="아이디·비밀번호 찾기"
      footer={
        <p className="text-[14px] text-muted">
          <Link href="/login" className="font-semibold text-brand hover:text-brand-hover">로그인으로 돌아가기</Link>
        </p>
      }
    >
      <div role="tablist" className="mb-6 grid grid-cols-2 rounded-md border border-line p-1">
        {([
          ['email', '아이디 찾기'],
          ['password', '비밀번호 찾기'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-10 rounded-[5px] text-[14px] font-semibold transition-colors ${tab === id ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'email' ? <FindEmail /> : <ResetPassword />}
    </AuthShell>
  )
}
