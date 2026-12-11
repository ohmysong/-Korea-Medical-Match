'use client'

// 내 계정 비밀번호 변경. 비밀번호 없이 만들어진 계정(예전 통역사 가입 → 설정 링크로 들어온 경우 등)은
// 현재 비밀번호 없이 새로 설정한다.
import { useState } from 'react'
import useSWR from 'swr'
import * as authApi from '@/lib/api/auth'
import { Field, Notice, Page, PageHeader, Section, Spinner, btnPrimary, errorMessage, inputCls } from '@/components/omni/ui'
import PasswordInput from '@/components/ui/PasswordInput'

type Msg = { tone: 'success' | 'danger'; text: string } | null

export default function ChangePassword() {
  const { data, error, isLoading, mutate } = useSWR('auth/password', () => authApi.passwordStatus())
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const hasPassword = data?.hasPassword ?? true
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((p) => ({ ...p, [k]: e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (hasPassword && !form.current) return setMsg({ tone: 'danger', text: '현재 비밀번호를 입력해 주세요.' })
    if (form.next.length < 12) return setMsg({ tone: 'danger', text: '새 비밀번호는 12자 이상으로 정해 주세요.' })
    if (form.next !== form.confirm) return setMsg({ tone: 'danger', text: '새 비밀번호가 서로 다릅니다.' })
    setBusy(true)
    setMsg(null)
    try {
      await authApi.changePassword({ currentPassword: hasPassword ? form.current : undefined, newPassword: form.next })
      setForm({ current: '', next: '', confirm: '' })
      setMsg({ tone: 'success', text: hasPassword ? '비밀번호를 바꿨습니다.' : '비밀번호를 설정했습니다. 다음부터 이메일과 이 비밀번호로 로그인할 수 있습니다.' })
      await mutate({ hasPassword: true }, { revalidate: false })
    } catch (err) {
      setMsg({ tone: 'danger', text: errorMessage(err, '비밀번호를 저장하지 못했습니다.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page>
      <PageHeader title={hasPassword ? '비밀번호 변경' : '비밀번호 설정'} desc="로그인에 쓰는 비밀번호입니다. 12자 이상으로 정해 주세요." />
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <Notice tone="danger">{errorMessage(error, '계정 정보를 불러오지 못했습니다.')}</Notice>
      ) : (
        <Section title={hasPassword ? '비밀번호 변경' : '비밀번호 설정'} desc={hasPassword ? undefined : '아직 비밀번호가 없는 계정입니다. 비밀번호를 정하면 이메일로 로그인할 수 있습니다.'}>
          <form onSubmit={submit} className="max-w-md space-y-4">
            {hasPassword && (
              <Field label="현재 비밀번호" required>
                <PasswordInput className={inputCls} autoComplete="current-password" value={form.current} onChange={set('current')} />
              </Field>
            )}
            <Field label="새 비밀번호" required hint="12자 이상">
              <PasswordInput className={inputCls} autoComplete="new-password" value={form.next} onChange={set('next')} />
            </Field>
            <Field label="새 비밀번호 확인" required>
              <PasswordInput className={inputCls} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
            </Field>
            {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
            <button type="submit" disabled={busy} className={btnPrimary}>{busy ? '저장 중...' : '저장'}</button>
          </form>
        </Section>
      )}
    </Page>
  )
}
