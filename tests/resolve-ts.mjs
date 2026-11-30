// 테스트 전용: src/lib/omni 의 확장자 없는 상대 import('./pricing')를 '.ts' 로 해석한다.
// (Next·Nest 빌드는 확장자 없는 import 를 쓰므로 소스는 그대로 두고 Node 타입 제거 실행만 보정)
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, next) {
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]s$|\.json$/.test(specifier)) {
      try { return next(specifier + '.ts', context) } catch { /* fall through */ }
    }
    return next(specifier, context)
  },
})
