// 통역사 보유 자격 · 의뢰 필요 자격에서 고르는 자격 목록.
// 매칭은 자격명이 똑같아야 맞으므로(candidate.ts credentials) 양쪽 모두 이 목록에서 고르게 한다.
// 목록에 없는 자격은 '기타(직접 입력)'로 적는다.

export const CREDENTIAL_GROUPS: { label: string; options: string[] }[] = [
  {
    label: '통역·번역',
    options: [
      '관광통역안내사',
      '의료통역능력검정',
      'ITT 통번역 전문1급',
      'ITT 통번역 1급',
      'ITT 통번역 2급',
      'ITT 통번역 3급',
      '번역능력인정시험(TCT) 1급',
      '번역능력인정시험(TCT) 2급',
      '통역대학원 졸업',
      'AIIC 회원',
    ],
  },
  {
    label: '영어',
    options: ['TOEIC', 'TOEIC Speaking', 'TOEFL', 'IELTS', 'OPIc', 'TEPS', 'FLEX 영어'],
  },
  {
    label: '중국어',
    options: ['HSK 6급', 'HSK 5급', 'HSK 4급', 'HSKK 고급', 'TSC', 'FLEX 중국어'],
  },
  {
    label: '일본어',
    options: ['JLPT N1', 'JLPT N2', 'JLPT N3', 'JPT', 'SJPT', 'FLEX 일본어'],
  },
  {
    label: '기타 언어',
    options: ['DELF/DALF (프랑스어)', 'DELE (스페인어)', 'Goethe-Zertifikat (독일어)', 'TestDaF (독일어)', 'ТРКИ/TORFL (러시아어)', 'VSTEP (베트남어)', 'TOPIK 6급', 'TOPIK 5급'],
  },
  {
    label: '무역·비즈니스',
    options: ['국제무역사', '무역영어 1급', '무역영어 2급', '보안 서약 가능'],
  },
]

export const CREDENTIAL_OPTIONS: string[] = CREDENTIAL_GROUPS.flatMap((g) => g.options)

export function isListedCredential(name: string) {
  return CREDENTIAL_OPTIONS.includes(name.trim())
}
