/// <reference types="vite/client" />

// VITE_ 변수는 번들에 그대로 공개된다. 새 변수는 vite.config.ts 의 PUBLIC_ENV 에도 추가해야 빌드된다
interface ImportMetaEnv {
  /** Worker 주소 (공개 값). 인증키는 절대 넣지 않는다 */
  readonly VITE_API_BASE?: string;
}
