'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { ApiError } from '@/lib/api/client'
import { confirmPasswordReset } from '@/lib/api/auth'
import AuthShell, { FieldError, FieldLabel, fieldCls } from '@/components/auth/AuthShell'
import PasswordInput from '@/components/ui/PasswordInput'

const noopSubscribe = () => () => {}

export default function ResetPasswordPage() {
  // 정적 내보내기라 useSearchParams 대신 주소를 직접 읽는다(서버 렌더에서는 빈 값)
  const token = useSyncExternalStore(
    noopSubscribe,
    () => new URLSearchParams(window.location.search).get('token') ?? '',
    () => '',
  )
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [doneEmail, setDoneEmail] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (password.length < 12) next.password = '비밀번호는 12자 이상으로 정해주세요'
    if (password !== confirm) next.confirm = '비밀번호가 서로 다릅니다'
    setErrors(next)
    if (Object.keys(next).length) return
    setLoading(true)
    setError('')
    try {
      setDoneEmail((await confirmPasswordReset(token, password)).email)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '비밀번호를 바꾸지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="비밀번호 설정"
      subtitle="로그인에 쓸 새 비밀번호를 정해 주세요"
      footer={
        <p className="text-[14px] text-muted">
          <Link href="/login" className="font-semibold text-brand hover:text-brand-hover">로그인으로 돌아가기</Link>
        </p>
      }
    >
      {doneEmail ? (
        <div role="status" className="rounded-md border border-success/25 bg-success-soft px-4 py-4 text-[14px] leading-relaxed text-success">
          비밀번호를 저장했습니다. {doneEmail} 와 새 비밀번호로 로그인해 주세요.
          <div className="mt-4">
            <Link href="/login" className="font-semibold text-brand hover:text-brand-hover">로그인 화면으로 →</Link>
          </div>
        </div>
      ) : !token ? (
        <p role="alert" className="rounded-md border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] text-danger">
          링크가 올바르지 않습니다. 메일의 링크를 다시 열거나{' '}
          <Link href="/find-account" className="font-semibold underline">비밀번호 찾기</Link>를 다시 해 주세요.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <div>
            <FieldLabel htmlFor="np-pw" required>새 비밀번호</FieldLabel>
            <PasswordInput id="np-pw" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="12자 이상" aria-invalid={!!errors.password} className={fieldCls(!!errors.password)} />
            <FieldError id="np-pw-err">{errors.password}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="np-pw2" required>새 비밀번호 확인</FieldLabel>
            <PasswordInput id="np-pw2" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!errors.confirm} className={fieldCls(!!errors.confirm)} />
            <FieldError id="np-pw2-err">{errors.confirm}</FieldError>
          </div>
          {error && <p role="alert" className="rounded-md border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] text-danger">{error}</p>}
          <button type="submit" disabled={loading} className="inline-flex h-12 w-full items-center justify-center rounded-md bg-brand text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-brand-hover active:bg-brand-press disabled:cursor-wait disabled:opacity-70">
            {loading ? '저장 중...' : '비밀번호 저장'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
