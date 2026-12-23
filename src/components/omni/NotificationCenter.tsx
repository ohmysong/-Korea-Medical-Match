'use client'

// 내 알림 — 문자·메일 설정과 관계없이 모든 알림이 여기에 남는다.
import Link from 'next/link'
import useSWR from 'swr'
import {
  NOTIFICATIONS_KEY, getPreference, listNotifications, readAllNotifications, savePreference, type NotificationPreference,
} from '@/lib/api/notifications'
import { Empty, Notice, Page, PageHeader, Section, btnSecondary, errorMessage } from '@/components/omni/ui'
import { useAction } from './booking/useAction'

const SETTINGS: [keyof NotificationPreference, string, string][] = [
  ['smsEnabled', '문자', '새 의뢰·예약·근무 알림을 문자로 받습니다.'],
  ['emailEnabled', '이메일', '같은 내용을 이메일로 받습니다.'],
]

/** 예전 알림에 남은 주소를 지금 화면으로 바꾼다 */
function target(link: string | null): string | null {
  if (!link?.startsWith('/')) return null
  return link === '/interpreter/offers' ? '/interpreter' : link
}

export default function NotificationCenter({ settings = true }: { settings?: boolean }) {
  const { data, error, mutate } = useSWR(NOTIFICATIONS_KEY, listNotifications)
  const pref = useSWR(settings ? 'notification-preference' : null, getPreference, { shouldRetryOnError: false })
  const read = useAction(() => void mutate())
  const save = useAction(() => void pref.mutate())
  return (
    <Page>
      <PageHeader
        title="알림"
        desc="최근 60일 동안 받은 알림입니다."
        actions={data?.unread ? <button type="button" className={btnSecondary} disabled={!!read.busy} onClick={() => void read.run('read', readAllNotifications)}>모두 읽음</button> : undefined}
      />
      <div className="space-y-5">
        {(error || read.err) && <Notice tone="danger">{read.err || errorMessage(error, '알림을 불러오지 못했습니다.')}</Notice>}
        {!data && !error && <p className="text-[14px] text-muted">불러오는 중…</p>}
        {data && data.items.length === 0 && <Empty title="받은 알림이 없습니다" />}
        {data && data.items.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {data.items.map((n) => {
              const href = target(n.link)
              const body = (
                <>
                  <p className={`text-[14px] ${n.readAt ? 'text-ink-2' : 'font-semibold text-ink'}`}>
                    {!n.readAt && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-brand" aria-label="읽지 않음" />}
                    {n.title}
                  </p>
                  {n.body && <p className="mt-0.5 break-words text-[13px] text-muted">{n.body}</p>}
                  <p className="tabular mt-1 text-[12px] text-subtle">{new Date(n.createdAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                </>
              )
              return (
                <li key={n.id}>
                  {href ? <Link href={href} className="block px-5 py-3.5 hover:bg-wash">{body}</Link> : <div className="px-5 py-3.5">{body}</div>}
                </li>
              )
            })}
          </ul>
        )}
        {settings && pref.data && (
          <Section title="받는 방법" desc="끄더라도 알림은 이 화면에 계속 남습니다.">
            <div className="space-y-3">
              {SETTINGS.map(([key, label, desc]) => (
                <label key={key} className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1 accent-brand" checked={pref.data![key]} disabled={!!save.busy} onChange={(e) => void save.run(key, () => savePreference({ [key]: e.target.checked }))} />
                  <span>
                    <span className="block text-[14px] font-medium text-ink">{label}</span>
                    <span className="block text-[13px] text-muted">{desc}</span>
                  </span>
                </label>
              ))}
              {save.err && <Notice tone="danger">{save.err}</Notice>}
            </div>
          </Section>
        )}
      </div>
    </Page>
  )
}
