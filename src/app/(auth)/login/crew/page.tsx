'use client'

// 크루 계정으로 로그인
// 1) 크루 이메일·비밀번호로 본인 확인(크루 Firebase) → 2) 연결된 옴니 계정이 있으면 바로 로그인
// 3) 없으면 "옴니 통역사로 시작"(새 옴니 계정 + 연결) 또는 "기존 옴니 계정에 연결"(옴니 로그인 후 연결) 중 선택
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { ApiError } from '@/lib/api/client'
import { crewLogin, crewStart } from '@/lib/api/crew-link'
import { crewSignIn, CrewSignInError } from '@/lib/crew/firebase-auth'
import AuthShell, { FieldError, FieldLabel, fieldCls } from '@/components/auth/AuthShell'
import { AccountLinkTerms, ConsentCheck, ScheduleSyncTerms } from '@/components/crew/CrewConsent'
import PasswordInput from '@/components/ui/PasswordInput'

type Step = 'signin' | 'choose' | 'start'

const primaryBtn =
  'inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-brand text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-brand-hover active:bg-brand-press disabled:cursor-wait disabled:opacity-70'

function ErrorBox({ children }: { children: string }) {
  return (
    <div role="alert" className="mb-5 rounded-md border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] text-danger">
      {children}
    </div>
  )
}

export default function CrewLoginPage() {
  const router = useRouter()
  const { setSession } = useAuth()
  const [step, setStep] = useState<Step>('signin')
  const [cred, setCred] = useState({ email: '', password: '' })
  const [idToken, setIdToken] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    displayName: '',
    phone: '',
    email: '',
    password: '',
    passwordConfirm: '',
    agreeTerms: false,
    agreePrivacy: false,
    agreeAccountLink: false,
    agreeScheduleSync: false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((p) => ({ ...p, [k]: v }))
    setErrors((p) => ({ ...p, [k]: '' }))
  }

  function failMessage(err: unknown, fallback: string) {
    if (err instanceof CrewSignInError) return err.message
    if (err instanceof ApiError) return err.message
    return fallback
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const crew = await crewSignIn(cred.email, cred.password)
      const res = await crewLogin(crew.idToken)
      if (res.linked) {
        await setSession(res)
        router.push('/interpreter')
        return
      }
      setIdToken(crew.idToken)
      setForm((p) => ({ ...p, email: p.email || res.crewEmail || crew.email }))
      setStep('choose')
    } catch (err) {
      setError(failMessage(err, '크루 계정을 확인하지 못했습니다.'))
    } finally {
      setLoading(false)
    }
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!form.displayName.trim()) e.displayName = '이름을 입력해주세요'
    if (!form.phone.trim()) e.phone = '연락처를 입력해주세요'
    if (!form.email.trim()) e.email = '이메일을 입력해주세요'
    if (form.password.length < 12) e.password = '비밀번호는 12자 이상으로 정해주세요'
    if (form.password !== form.passwordConfirm) e.passwordConfirm = '비밀번호가 서로 다릅니다'
    if (!form.agreeTerms) e.agreeTerms = '이용약관에 동의해주세요'
    if (!form.agreePrivacy) e.agreePrivacy = '개인정보처리방침에 동의해주세요'
    if (!form.agreeAccountLink) e.agreeAccountLink = '크루 계정 연결에 동의해야 이 방법으로 시작할 수 있습니다'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleStart(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    setError('')
    try {
      const res = await crewStart({
        idToken,
        displayName: form.displayName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        password: form.password,
        agreePrivacy: form.agreePrivacy,
        agreeAccountLink: form.agreeAccountLink,
        agreeScheduleSync: form.agreeScheduleSync,
      })
      await setSession(res)
      router.push('/interpreter/profile')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // 크루 로그인 확인이 만료됨(30분) — 다시 확인
        setStep('signin')
        setIdToken('')
        setError(err.message)
      } else {
        setError(failMessage(err, '옴니 통역사 계정을 만들지 못했습니다.'))
      }
    } finally {
      setLoading(false)
    }
  }

  const backToLogin = (
    <p className="text-[14px] text-muted">
      옴니 계정이 있으신가요?{' '}
      <Link href="/login" className="font-semibold text-brand hover:text-brand-hover">
        옴니 계정으로 로그인
      </Link>
    </p>
  )

  if (step === 'choose') {
    return (
      <AuthShell title="크루 계정 확인 완료" subtitle="이 크루 계정과 연결된 옴니 계정이 아직 없습니다" footer={backToLogin}>
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setStep('start')}
            className="w-full rounded-md border border-line p-4 text-left transition-colors hover:border-brand hover:bg-brand-soft/40"
          >
            <p className="text-[15px] font-semibold text-ink">옴니 통역사로 시작하기</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              옴니 통역사 계정을 새로 만들고 크루 계정과 연결합니다. 이름·연락처는 새로 입력하고, 옴니 프로필(산업 분야·경력·요율)은 가입 후 작성합니다.
            </p>
          </button>
          <div className="rounded-md border border-line p-4">
            <p className="text-[15px] font-semibold text-ink">이미 옴니 통역사 계정이 있어요</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              옴니 이메일로 로그인한 뒤 <b className="text-ink-2">통역사 포털 › 크루 계정 연결</b>에서 크루 계정을 연결하세요.
            </p>
            <Link href="/login" className="mt-2 inline-block text-[13px] font-semibold text-brand hover:text-brand-hover">
              옴니 계정으로 로그인 →
            </Link>
          </div>
        </div>
      </AuthShell>
    )
  }

  if (step === 'start') {
    return (
      <AuthShell title="옴니 통역사로 시작" subtitle="옴니에서 쓸 정보를 입력해주세요. 크루의 등급·평가는 옴니로 가져오지 않습니다." footer={backToLogin}>
        {error && <ErrorBox>{error}</ErrorBox>}
        <form onSubmit={handleStart} className="space-y-4" noValidate>
          <div>
            <FieldLabel htmlFor="cs-name" required>이름</FieldLabel>
            <input id="cs-name" autoComplete="name" value={form.displayName} onChange={(e) => set('displayName', e.target.value)} className={fieldCls(!!errors.displayName)} />
            <FieldError id="cs-name-err">{errors.displayName}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="cs-phone" required>연락처</FieldLabel>
            <input id="cs-phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="010-0000-0000" className={fieldCls(!!errors.phone)} />
            <FieldError id="cs-phone-err">{errors.phone}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="cs-email" required>옴니 로그인 이메일</FieldLabel>
            <input id="cs-email" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} className={fieldCls(!!errors.email)} />
            <FieldError id="cs-email-err">{errors.email}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="cs-pw" required>옴니 비밀번호</FieldLabel>
            <PasswordInput id="cs-pw" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="12자 이상" className={fieldCls(!!errors.password)} />
            <FieldError id="cs-pw-err">{errors.password}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="cs-pw2" required>비밀번호 확인</FieldLabel>
            <PasswordInput id="cs-pw2" autoComplete="new-password" value={form.passwordConfirm} onChange={(e) => set('passwordConfirm', e.target.value)} className={fieldCls(!!errors.passwordConfirm)} />
            <FieldError id="cs-pw2-err">{errors.passwordConfirm}</FieldError>
          </div>
          <p className="text-[12px] leading-relaxed text-muted">옴니 비밀번호를 정해 두면 크루 계정 없이도 옴니에 로그인할 수 있습니다.</p>

          <div className="space-y-2">
            {([
              ['agreeTerms', '이용약관'],
              ['agreePrivacy', '개인정보처리방침'],
            ] as const).map(([key, label]) => (
              <div key={key}>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-line px-3 py-2.5 text-[14px] text-ink-2">
                  <input type="checkbox" checked={form[key]} onChange={(e) => set(key, e.target.checked)} className="h-4 w-4 shrink-0 accent-brand" />
                  <span><span className="font-medium text-ink">{label}</span>에 동의합니다</span>
                  <span className="ml-auto text-[12px] text-danger">필수</span>
                </label>
                <FieldError id={`cs-${key}-err`}>{errors[key]}</FieldError>
              </div>
            ))}
            <div>
              <ConsentCheck checked={form.agreeAccountLink} onChange={(v) => set('agreeAccountLink', v)} required label="크루 계정 연결">
                <AccountLinkTerms />
              </ConsentCheck>
              <FieldError id="cs-link-err">{errors.agreeAccountLink}</FieldError>
            </div>
            <ConsentCheck checked={form.agreeScheduleSync} onChange={(v) => set('agreeScheduleSync', v)} required={false} label="크루·옴니 일정 연동 (겹침 방지)">
              <ScheduleSyncTerms />
            </ConsentCheck>
          </div>

          <button type="submit" disabled={loading} className={primaryBtn}>
            {loading && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />}
            {loading ? '처리 중...' : '옴니 통역사로 시작'}
          </button>
        </form>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="크루 계정으로 로그인" subtitle="크루(makcrew) 통역사 이메일·비밀번호로 확인합니다" footer={backToLogin}>
      {error && <ErrorBox>{error}</ErrorBox>}
      <form onSubmit={handleSignIn} className="space-y-5">
        <div>
          <FieldLabel htmlFor="crew-email">크루 이메일</FieldLabel>
          <input id="crew-email" required type="email" autoComplete="username" value={cred.email} onChange={(e) => setCred((p) => ({ ...p, email: e.target.value }))} placeholder="email@example.com" className={fieldCls()} />
        </div>
        <div>
          <FieldLabel htmlFor="crew-password">크루 비밀번호</FieldLabel>
          <PasswordInput id="crew-password" required autoComplete="current-password" value={cred.password} onChange={(e) => setCred((p) => ({ ...p, password: e.target.value }))} placeholder="••••••••" className={fieldCls()} />
        </div>
        <p className="text-[12px] leading-relaxed text-muted">비밀번호는 크루(makcrew)에서만 확인하며 옴니에 저장되지 않습니다.</p>
        <button type="submit" disabled={loading} className={primaryBtn}>
          {loading && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />}
          {loading ? '확인 중...' : '크루 계정으로 계속'}
        </button>
      </form>
    </AuthShell>
  )
}
