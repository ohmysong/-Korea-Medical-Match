'use client'

// 통역사 — 확정된 예약 (연락처 공개·조기 공유 동의·채팅·사정상 취소)
import useSWR from 'swr'
import * as omniApi from '@/lib/api/omni'
import BookingCard from '@/components/omni/booking/BookingCard'
import { Empty, Notice, Page, PageHeader, errorMessage } from '@/components/omni/ui'

export default function InterpreterBookingsPage() {
  const { data = [], error, isLoading, mutate } = useSWR('omni/bookings', () => omniApi.listBookings(), { refreshInterval: 30000 })
  return (
    <Page>
      <PageHeader
        title="내 예약"
        desc="의뢰사 결제가 끝난 예약입니다. 번호는 첫 근무일 전날 00:00(해외 행사는 현지 시간)부터 공개됩니다."
      />
      {error && <div className="mb-4"><Notice tone="danger">{errorMessage(error, '예약을 불러오지 못했습니다.')}</Notice></div>}
      {isLoading ? (
        <p className="text-[14px] text-muted">불러오는 중…</p>
      ) : data.length === 0 ? (
        <Empty title="확정된 예약이 없습니다">지정 의뢰를 수락하거나 공고에 지원해 의뢰사가 결제하면 여기에 표시됩니다.</Empty>
      ) : (
        <div className="space-y-3">{data.map((b) => <BookingCard key={b.id} booking={b} onChanged={() => mutate()} />)}</div>
      )}
    </Page>
  )
}
