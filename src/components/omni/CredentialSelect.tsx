'use client'

// 자격 고르기 — 목록(드롭다운)에서 고르고, 없으면 '기타(직접 입력)'
import { useState } from 'react'
import { CREDENTIAL_GROUPS, isListedCredential } from '@/lib/omni/credentials'
import { inputCls, selectCls } from './ui'

const OTHER = '__other__'

export default function CredentialSelect({
  value,
  onChange,
  exclude = [],
  placeholder = '자격을 고르세요',
  ariaLabel = '자격',
}: {
  value: string
  onChange: (name: string) => void
  /** 이미 고른 자격 — 목록에서 숨긴다 */
  exclude?: string[]
  placeholder?: string
  ariaLabel?: string
}) {
  const [custom, setCustom] = useState(() => !!value.trim() && !isListedCredential(value))
  const selected = custom ? OTHER : isListedCredential(value) ? value.trim() : ''

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <select
        className={selectCls + (custom ? ' sm:w-48' : '')}
        aria-label={ariaLabel}
        value={selected}
        onChange={(e) => {
          if (e.target.value === OTHER) {
            setCustom(true)
            onChange('')
          } else {
            setCustom(false)
            onChange(e.target.value)
          }
        }}
      >
        <option value="">{placeholder}</option>
        {CREDENTIAL_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.filter((o) => o === selected || !exclude.includes(o)).map((o) => <option key={o} value={o}>{o}</option>)}
          </optgroup>
        ))}
        <option value={OTHER}>기타 (직접 입력)</option>
      </select>
      {custom && (
        <input className={inputCls + ' flex-1'} value={value} onChange={(e) => onChange(e.target.value)} placeholder="자격명을 적어 주세요" aria-label={`${ariaLabel} 직접 입력`} autoFocus />
      )}
    </div>
  )
}
