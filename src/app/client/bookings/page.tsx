'use client'

// 의뢰사 — 내 예약 (결제·연락처·채팅·취소)
import useSWR from 'swr'
import * as omniApi from '@/lib/api/omni'
import BookingCard from '@/components/omni/booking/BookingCard'
import { Empty, Notice, Page, PageHeader, errorMessage } from '@/components/omni/ui'

export default function ClientBookingsPage() {
  const { data = [], error, isLoading, mutate } = useSWR('omni/bookings', () => omniApi.listBookings(), { refreshInterval: 30000 })
  const rows = data.filter((b) => b.state !== 'PAYMENT_FAILED')
  return (
    <Page>
      <PageHeader
        title="내 예약"
        desc="결제 후 예약이 확정됩니다. 휴대폰 번호는 첫 근무일 전날 00:00부터 서로 볼 수 있고, 그 전에는 옴니 채팅을 이용합니다."
      />
      {error && <div className="mb-4"><Notice tone="danger">{errorMessage(error, '예약을 불러오지 못했습니다.')}</Notice></div>}
      {isLoading ? (
        <p className="text-[14px] text-muted">불러오는 중…</p>
      ) : rows.length === 0 ? (
        <Empty title="아직 예약이 없습니다">의뢰 상세에서 통역사를 선택하고 결제하면 여기에 표시됩니다.</Empty>
      ) : (
        <div className="space-y-3">{rows.map((b) => <BookingCard key={b.id} booking={b} onChanged={() => mutate()} />)}</div>
      )}
    </Page>
  )
}
