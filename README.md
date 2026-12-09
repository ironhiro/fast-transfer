# subway-transfer

지하철 빠른 환승 안내 (GitHub Pages + Cloudflare Worker)

- `web/` — Vite + React + TS. Worker 의 `/transfers` 만 호출
- `worker/` — 공공데이터포털 `국토교통부_철도역 빠른 환승 정보`(15151816) 프록시. 인증키 은닉 + 전체 데이터 정규화 + 24h 캐시

## 로컬 실행

```sh
# 1) Worker
cd worker
echo SERVICE_KEY=<Decoding 인증키> > .dev.vars
npm run dev            # http://localhost:8787/transfers

# 2) Web
cd web
npm run dev            # http://localhost:5173
```

## 배포

1. Worker: `npx wrangler secret put SERVICE_KEY` → `npm run deploy`
2. `worker/wrangler.toml` 의 `ALLOWED_ORIGINS` 에 `https://<계정>.github.io` 추가 후 재배포
3. GitHub repo → Settings → Pages: Source = GitHub Actions
4. Settings → Variables → `VITE_API_BASE` = Worker 주소

## 노선도 데이터 (역 순서)

`web/src/data/lines.json` 은 `국토교통부_도시철도 노선별 경유역 정보`(15142034)를 가공한 정적 파일이다.
같은 공공데이터포털 인증키로 15142034 활용신청이 되어 있어야 한다.

```sh
node scripts/build-lines.mjs --date 20261101   # worker/.dev.vars 의 SERVICE_KEY 사용
```

- 원본은 노선이 여러 구간으로 쪼개져 있고 지선·옛 역명이 섞여 있어, 스크립트의 `OVERRIDES`(갈래 순서)와 `RENAMES`(역명)로 바로잡는다
- 실행하면 빠른 환승 데이터의 "환승 후 다음 역"이 노선도에서 이웃인지 노선별 일치율을 출력한다. 남은 불일치는 대부분 빠른 환승 데이터 쪽 오류(개통 전 정보 등)

## 데이터 갱신

새 스냅샷이 올라오면 [Swagger](https://infuser.odcloud.kr/oas/docs?namespace=15151816/v1)에서 uddi 확인 후
`wrangler.toml` 의 `DATASET_UDDI` 교체. 필드명이 바뀌면 `worker/src/index.ts` 의 `normalize()` 에 키 추가.
