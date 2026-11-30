'use client'

// 운영자 — 의뢰사 가입 승인. 셀프 가입(/auth/client-signup)은 승인 대기로 저장되고, 승인 전에는 의뢰를 등록할 수 없다.
import { useState } from 'react'
import useSWR from 'swr'
import * as adminClients from '@/lib/api/admin-clients'
import type { ClientAccount } from '@/lib/api/admin-clients'
import { Badge, Empty, Notice, Page, PageHeader, Spinner, btnPrimary, errorMessage } from '@/components/omni/ui'

function fmt(iso?: string | null) {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
}

const isPending = (c: ClientAccount) => c.status !== 'approved'

export default function AdminClientsPage() {
  const { data = [], error, isLoading, mutate } = useSWR('admin/hospitals', () => adminClients.listClients())
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [showAll, setShowAll] = useState(false)
  const pending = data.filter(isPending)
  const rows = showAll ? data : pending

  async function approve(c: ClientAccount) {
    setBusy(c.id)
    setErr('')
    try {
      const saved = await adminClients.approveClient(c.id)
      await mutate((prev) => (prev ?? []).map((x) => (x.id === c.id ? { ...x, ...saved } : x)), { revalidate: false })
    } catch (e) {
      setErr(errorMessage(e, '승인하지 못했습니다.'))
    } finally {
      setBusy('')
    }
  }

  return (
    <Page>
      <PageHeader
        title="의뢰사 승인"
        desc="가입 신청한 기업 계정입니다. 승인하면 바로 로그인해 통역 의뢰를 등록할 수 있습니다."
        actions={
          <button type="button" className="text-[13px] text-brand hover:underline" onClick={() => setShowAll(!showAll)}>
            {showAll ? `승인 대기만 보기 (${pending.length})` : `전체 보기 (${data.length})`}
          </button>
        }
      />
      {error && <div className="mb-4"><Notice tone="danger">{errorMessage(error, '목록을 불러오지 못했습니다.')}</Notice></div>}
      {err && <div className="mb-4"><Notice tone="danger">{err}</Notice></div>}
      {isLoading ? (
        <p className="text-[14px] text-muted">불러오는 중…</p>
      ) : rows.length === 0 ? (
        <Empty title={showAll ? '의뢰사 계정이 없습니다' : '승인 대기 중인 가입 신청이 없습니다'} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-[13px]">
            <thead className="bg-canvas text-left text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">회사</th>
                <th className="px-4 py-2 font-medium">담당자</th>
                <th className="px-4 py-2 font-medium">이메일 · 연락처</th>
                <th className="px-4 py-2 font-medium">사업자번호</th>
                <th className="px-4 py-2 font-medium">신청일</th>
                <th className="px-4 py-2 font-medium">상태</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-line align-top">
                  <td className="px-4 py-3 font-semibold text-ink">{c.companyName ?? '-'}</td>
                  <td className="px-4 py-3 text-ink-2">{c.contactName ?? c.displayName ?? '-'}</td>
                  <td className="px-4 py-3 text-ink-2">
                    <div>{c.email ?? '-'}</div>
                    <div className="tabular text-muted">{c.phone ?? '-'}</div>
                  </td>
                  <td className="tabular px-4 py-3 text-ink-2">{c.businessNumber ?? '-'}</td>
                  <td className="px-4 py-3 text-muted">{fmt(c.createdAt)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={isPending(c) ? 'warning' : 'success'}>{isPending(c) ? '승인 대기' : '승인됨'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isPending(c) && (
                      <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => void approve(c)}>
                        {busy === c.id && <Spinner />}승인
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  )
}
