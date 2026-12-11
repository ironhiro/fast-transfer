import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/*
 * VITE_ 로 시작하는 변수는 빌드할 때 JS 번들에 문자열 그대로 박혀 누구나 볼 수 있다.
 * 그래서 웹에는 공개해도 되는 값만 허용하고, 인증키는 Worker secret(SERVICE_KEY)에만 둔다.
 */

// 웹이 읽어도 되는 변수와 검사. 여기에 없는 VITE_ 변수가 있으면 빌드를 멈춘다.
const PUBLIC_ENV: Record<string, (v: string) => string | null> = {
  // Worker 주소. 쿼리스트링을 막아 ?serviceKey=... 같은 값이 섞여 들어오지 않게 한다
  VITE_API_BASE: (v) => {
    try {
      const u = new URL(v);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'http(s) 주소여야 합니다';
      if (u.search || u.hash || u.username || u.password) return '쿼리스트링·해시·계정 정보 없이 주소만 넣어야 합니다';
      return null;
    } catch {
      return '올바른 URL 이 아닙니다';
    }
  },
  // Turnstile 사이트 키는 원래 공개 값. 사이트 키는 24자 안팎, 비밀 키(secret)는 35자 안팎이라
  // 길이로 비밀 키를 잘못 넣는 일을 막는다
  VITE_TURNSTILE_SITE_KEY: (v) =>
    /^[0-9A-Za-z_-]{10,30}$/.test(v) ? null : '사이트 키 형식이 아닙니다 (비밀 키는 Worker secret TURNSTILE_SECRET 에)',
};

function checkPublicEnv(env: Record<string, string>) {
  const errors: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    const check = PUBLIC_ENV[name];
    if (!check) {
      errors.push(`${name}: 허용 목록(vite.config.ts 의 PUBLIC_ENV)에 없는 변수입니다. VITE_ 변수는 번들에 공개됩니다`);
      continue;
    }
    if (value === '') continue; // 비어 있으면 src/constants/api.ts 의 기본값을 쓴다
    const err = check(value);
    if (err) errors.push(`${name}: ${err}`);
  }
  if (errors.length) throw new Error(`공개 환경변수 검사 실패\n- ${errors.join('\n- ')}`);
}

/** 로컬에 worker/.dev.vars 가 있으면, 그 인증키가 빌드 결과물에 들어가지 않았는지 확인 */
function noServiceKeyInBundle(): Plugin {
  const file = new URL('../worker/.dev.vars', import.meta.url);
  return {
    name: 'no-service-key-in-bundle',
    apply: 'build',
    generateBundle(_, bundle) {
      if (!existsSync(file)) return; // CI 에는 키 파일이 없다
      const line = readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .find((l) => l.startsWith('SERVICE_KEY='));
      const raw = line?.slice('SERVICE_KEY='.length).trim() ?? '';
      if (raw.length < 16) return;
      const needles = new Set([raw]);
      try {
        needles.add(decodeURIComponent(raw));
      } catch {
        /* Decoding 키 */
      }
      needles.add(encodeURIComponent([...needles].pop()!));
      for (const out of Object.values(bundle)) {
        const text = out.type === 'chunk' ? out.code : typeof out.source === 'string' ? out.source : Buffer.from(out.source).toString('utf8');
        for (const n of needles) {
          if (text.includes(n)) this.error(`${out.fileName} 에 SERVICE_KEY 값이 들어 있습니다. 빌드를 중단합니다`);
        }
      }
    },
  };
}

/** Worker·웹·스크립트가 함께 쓰는 규칙·데이터 (저장소 루트 shared/). tsconfig.app.json 의 paths 와 같게 */
const SHARED = fileURLToPath(new URL('../shared', import.meta.url));

export default defineConfig(({ mode }) => {
  checkPublicEnv(loadEnv(mode, process.cwd(), 'VITE_'));
  return {
    // GitHub Pages serves the site under /<repo>/
    base: process.env.BASE_PATH ?? '/',
    plugins: [react(), noServiceKeyInBundle()],
    resolve: { alias: { '@shared': SHARED } },
    // 개발 서버가 web/ 밖에서 읽어도 되는 곳은 shared/ 뿐 (worker/.dev.vars 등은 열지 않는다)
    server: { fs: { allow: ['.', SHARED] } },
  };
});
