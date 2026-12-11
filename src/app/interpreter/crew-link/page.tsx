'use client'

// 크루 계정 연결·일정 연동 관리 — 연결, 일정 연동 켜기/끄기, 연결 해제.
// 연동을 끄거나 연결을 해제해도 각 서비스의 프로필과 기존 예약은 그대로다.
import { useState } from 'react'
import useSWR from 'swr'
import * as crewApi from '@/lib/api/crew-link'
import type { CrewLinkStatus } from '@/lib/api/crew-link'
import { crewSignIn } from '@/lib/crew/firebase-auth'
import { AccountLinkTerms, ConsentCheck, ScheduleSyncTerms } from '@/components/crew/CrewConsent'
import { Badge, Field, Notice, Page, PageHeader, Section, Spinner, btnGhost, btnPrimary, btnSecondary, errorMessage, inputCls } from '@/components/omni/ui'
import PasswordInput from '@/components/ui/PasswordInput'

type Msg = { tone: 'success' | 'danger'; text: string } | null

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '—')

function LinkForm({ onDone, syncAvailable }: { onDone: (s: CrewLinkStatus) => void; syncAvailable: boolean }) {
  const [cred, setCred] = useState({ email: '', password: '' })
  const [agreeLink, setAgreeLink] = useState(false)
  const [agreeSync, setAgreeSync] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!agreeLink) return setMsg({ tone: 'danger', text: '크루 계정 연결에 동의해 주세요.' })
    setBusy(true)
    setMsg(null)
    try {
      const crew = await crewSignIn(cred.email, cred.password)
      onDone(await crewApi.linkCrew({ idToken: crew.idToken, agreeAccountLink: true, agreeScheduleSync: agreeSync && syncAvailable }))
    } catch (err) {
      setMsg({ tone: 'danger', text: errorMessage(err, '크루 계정을 연결하지 못했습니다.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="크루 계정 연결" desc="크루(makcrew)에도 통역사로 등록되어 있다면, 크루 계정으로 로그인해 본인 계정임을 확인하고 연결합니다.">
      <form onSubmit={submit} className="max-w-md space-y-4">
        <Field label="크루 이메일" required>
          <input className={inputCls} type="email" autoComplete="username" required value={cred.email} onChange={(e) => setCred((p) => ({ ...p, email: e.target.value }))} />
        </Field>
        <Field label="크루 비밀번호" required hint="비밀번호는 크루에서만 확인하며 옴니에 저장되지 않습니다.">
          <PasswordInput className={inputCls} autoComplete="current-password" required value={cred.password} onChange={(e) => setCred((p) => ({ ...p, password: e.target.value }))} />
        </Field>
        <div className="space-y-2">
          <ConsentCheck checked={agreeLink} onChange={setAgreeLink} required label="크루 계정 연결">
            <AccountLinkTerms />
          </ConsentCheck>
          {syncAvailable && (
            <ConsentCheck checked={agreeSync} onChange={setAgreeSync} required={false} label="크루·옴니 일정 연동 (겹침 방지)">
              <ScheduleSyncTerms />
            </ConsentCheck>
          )}
        </div>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <button type="submit" className={btnPrimary} disabled={busy}>
          {busy && <Spinner />}크루 계정 확인 후 연결
        </button>
      </form>
    </Section>
  )
}

function Linked({ status, onChange }: { status: CrewLinkStatus; onChange: (s: CrewLinkStatus) => void }) {
  const [agree, setAgree] = useState(false)
  const [confirmUnlink, setConfirmUnlink] = useState(false)
  const [busy, setBusy] = useState<'sync' | 'unlink' | null>(null)
  const [msg, setMsg] = useState<Msg>(null)

  async function toggleSync(enabled: boolean) {
    if (enabled && !agree) return setMsg({ tone: 'danger', text: '일정 연동에 동의해 주세요.' })
    setBusy('sync')
    setMsg(null)
    try {
      const next = await crewApi.setScheduleSync(enabled, agree)
      onChange(next)
      setAgree(false)
      setMsg({ tone: 'success', text: enabled ? '일정 연동을 켰습니다.' : '일정 연동을 껐습니다. 크루에 공유했던 옴니 일정을 지웠습니다.' })
    } catch (err) {
      setMsg({ tone: 'danger', text: errorMessage(err, '변경하지 못했습니다.') })
    } finally {
      setBusy(null)
    }
  }

  async function unlink() {
    setBusy('unlink')
    setMsg(null)
    try {
      onChange(await crewApi.unlinkCrew())
    } catch (err) {
      setMsg({ tone: 'danger', text: errorMessage(err, '연결을 해제하지 못했습니다.') })
      setConfirmUnlink(false)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Section title="연결된 크루 계정" aside={<Badge tone="success">연결됨</Badge>}>
        <dl className="grid max-w-md grid-cols-[7rem_1fr] gap-y-2 text-[14px]">
          <dt className="text-muted">크루 이메일</dt>
          <dd className="text-ink">{status.crewEmail ?? '—'}</dd>
          <dt className="text-muted">연결일</dt>
          <dd className="tabular text-ink">{fmt(status.linkedAt)}</dd>
        </dl>
        <p className="mt-3 text-[13px] text-muted">로그인 화면의 ‘크루 계정으로 로그인’으로 옴니에 들어올 수 있습니다. 크루의 등급·평가와 옴니의 프로필·요율·후기는 각 서비스에서 따로 관리합니다.</p>
      </Section>

      <Section
        title="일정 연동"
        desc="확정된 예약의 시작·종료 시간만 서로 반영해, 같은 시간에 크루와 옴니 예약이 겹치지 않게 합니다."
        aside={<Badge tone={status.scheduleSync ? 'success' : 'neutral'}>{status.scheduleSync ? '켜짐' : '꺼짐'}</Badge>}
      >
        {!status.scheduleSyncAvailable ? (
          <Notice tone="warning">일정 연동은 준비 중입니다. 그동안은 각 서비스에 불가 시간을 직접 등록해 주세요.</Notice>
        ) : status.scheduleSync ? (
          <div className="space-y-3">
            {status.syncError ? (
              <Notice tone="warning">최근 크루 반영에 실패했습니다. 다음 예약 변경 때 다시 반영합니다. 급한 일정은 크루에 불가 시간을 직접 등록해 주세요.</Notice>
            ) : (
              <p className="text-[13px] text-muted">마지막 반영: {fmt(status.lastSyncedAt)}</p>
            )}
            <button type="button" className={btnSecondary} disabled={busy !== null} onClick={() => toggleSync(false)}>
              {busy === 'sync' && <Spinner />}일정 연동 끄기
            </button>
          </div>
        ) : (
          <div className="max-w-xl space-y-3">
            <ConsentCheck checked={agree} onChange={setAgree} required label="크루·옴니 일정 연동 (겹침 방지)">
              <ScheduleSyncTerms />
            </ConsentCheck>
            <button type="button" className={btnPrimary} disabled={busy !== null} onClick={() => toggleSync(true)}>
              {busy === 'sync' && <Spinner />}일정 연동 켜기
            </button>
          </div>
        )}
      </Section>

      <Section title="연결 해제" desc="해제하면 크루에 공유한 옴니 일정이 지워지고, 크루 계정으로 옴니에 로그인할 수 없게 됩니다. 옴니 프로필과 기존 예약은 그대로이며 옴니 이메일로 계속 로그인할 수 있습니다.">
        {confirmUnlink ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] text-ink">정말 연결을 해제할까요?</span>
            <button type="button" className={btnPrimary} disabled={busy !== null} onClick={unlink}>
              {busy === 'unlink' && <Spinner />}해제
            </button>
            <button type="button" className={btnGhost} disabled={busy !== null} onClick={() => setConfirmUnlink(false)}>
              취소
            </button>
          </div>
        ) : (
          <button type="button" className={btnGhost} onClick={() => setConfirmUnlink(true)}>
            크루 계정 연결 해제
          </button>
        )}
      </Section>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </>
  )
}

export default function CrewLinkPage() {
  const { data, error, isLoading, mutate } = useSWR('interpreter/crew-link', () => crewApi.getCrewLink(), { shouldRetryOnError: false })
  const update = (s: CrewLinkStatus) => mutate(s, { revalidate: false })
  return (
    <Page>
      <PageHeader title="크루 계정 연결" desc="크루(makcrew)와 옴니를 함께 하는 통역사를 위한 선택 기능입니다. 연결하지 않아도 옴니를 그대로 이용할 수 있습니다." />
      {isLoading ? (
        <p className="text-[14px] text-muted">불러오는 중…</p>
      ) : error || !data ? (
        <Notice tone="warning">연결 상태를 불러오지 못했습니다 ({errorMessage(error, '')}).</Notice>
      ) : data.linked ? (
        <Linked status={data} onChange={update} />
      ) : (
        <LinkForm onDone={update} syncAvailable={data.scheduleSyncAvailable} />
      )}
    </Page>
  )
}
