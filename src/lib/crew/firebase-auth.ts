// 크루(makcrew) 계정 확인 — 크루 Firebase Auth 에 이메일·비밀번호로 로그인해 1회용 확인 토큰(ID token)만 받는다.
// 비밀번호는 옴니 서버로 보내지 않고 크루(Firebase)에만 보낸다. 토큰은 저장하지 않고 화면 안에서만 쓴다.
const API_KEY = process.env.NEXT_PUBLIC_CREW_FIREBASE_API_KEY

export class CrewSignInError extends Error {}

const MESSAGES: Record<string, string> = {
  INVALID_LOGIN_CREDENTIALS: '크루 이메일 또는 비밀번호가 올바르지 않습니다.',
  EMAIL_NOT_FOUND: '크루 이메일 또는 비밀번호가 올바르지 않습니다.',
  INVALID_PASSWORD: '크루 이메일 또는 비밀번호가 올바르지 않습니다.',
  INVALID_EMAIL: '이메일 형식을 확인해 주세요.',
  USER_DISABLED: '크루에서 사용이 중지된 계정입니다.',
  TOO_MANY_ATTEMPTS_TRY_LATER: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',
}

export async function crewSignIn(email: string, password: string): Promise<{ idToken: string; email: string }> {
  if (!API_KEY) throw new CrewSignInError('크루 로그인 설정이 없습니다. 운영자에게 문의해 주세요.')
  let res: Response
  try {
    res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, returnSecureToken: true }),
    })
  } catch {
    throw new CrewSignInError('크루 로그인 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요.')
  }
  const body = (await res.json().catch(() => ({}))) as { idToken?: string; email?: string; error?: { message?: string } }
  if (!res.ok || !body.idToken) {
    const code = (body.error?.message ?? '').split(' ')[0]
    throw new CrewSignInError(MESSAGES[code] ?? '크루 로그인에 실패했습니다.')
  }
  return { idToken: body.idToken, email: body.email ?? email.trim() }
}
