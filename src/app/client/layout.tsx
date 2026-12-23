'use client'

import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import PortalShell, { type PortalNavGroup } from '@/components/layout/PortalShell'
import RequireRole from '@/components/auth/RequireRole'
import { useAuth } from '@/lib/auth-context'
import * as companyApi from '@/lib/api/company'
import { ApiError } from '@/lib/api/client'

// 의뢰사 포털. 백엔드 역할명은 아직 'hospital' 이지만 화면에서는 '의뢰사'로 부른다.
const NAV_GROUPS: PortalNavGroup[] = [
  {
    label: null,
    items: [
      { href: '/client', label: '내 의뢰', exact: true },
      { href: '/client/bookings', label: '내 예약' },
    ],
  },
  {
    label: '통역 의뢰',
    items: [{ href: '/client/requests/new', label: '새 의뢰 등록' }],
  },
  {
    label: '설정',
    items: [
      { href: '/client/profile', label: '기업 프로필' },
      { href: '/client/password', label: '비밀번호 변경' },
    ],
  },
]

function ClientShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { user, logout } = useAuth()
  const { data: company, error } = useSWR('company/profile', () => companyApi.getCompanyProfile(), { shouldRetryOnError: false })
  // 가입 신청 후 운영자 승인 전 — 서버가 403 ACCOUNT_PENDING_APPROVAL 로 의뢰사 API 를 막는다
  const pending = error instanceof ApiError && (error.body as { code?: string } | null)?.code === 'ACCOUNT_PENDING_APPROVAL'

  return (
    <PortalShell
      code="Client"
      name="의뢰사 포털"
      navGroups={NAV_GROUPS}
      notificationsHref="/client/notifications"
      context={
        <>
          <p className="truncate text-[13px] font-semibold text-ink">{company?.companyName || user?.displayName || '기업 정보 미등록'}</p>
          <p className="mt-0.5 text-[12px] text-muted">일반·비즈니스 통역 의뢰</p>
        </>
      }
      user={{ name: user?.displayName ?? '담당자', sub: user?.email ?? '', initial: '의' }}
      onLogout={() => {
        logout()
        router.push('/login')
      }}
    >
      {pending ? (
        <div className="mx-auto max-w-lg px-6 py-16 text-center">
          <p className="text-[18px] font-semibold text-ink">가입 승인 대기 중입니다</p>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            옴니 운영자가 기업 정보를 확인한 뒤 승인합니다. 승인되면 이 화면을 새로고침해 바로 통역 의뢰를 등록할 수 있습니다.
          </p>
        </div>
      ) : (
        children
      )}
    </PortalShell>
  )
}

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="hospital">
      <ClientShell>{children}</ClientShell>
    </RequireRole>
  )
}
