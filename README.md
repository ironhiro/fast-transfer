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
node scripts/build-lines.mjs --dump 신분당선    # 그 노선의 원본 구간·순번만 출력 (OVERRIDES 작성용)
```

- 원본은 노선이 여러 구간으로 쪼개져 있고 지선·옛 역명이 섞여 있어, 스크립트의 `OVERRIDES`(갈래 순서)와 `RENAMES`(역명)로 바로잡는다
- 빠른 환승 데이터에 없는 노선(GTX-A, 서해선, 김포골드라인, 신림선, 대경선, 광주·대전 1호선)도 노선도에 싣는다(`spots: false`). 웹은 다른 노선과 이름이 같은 역을 환승역으로 보여 주고 "빠른 환승 정보 추후 제공 예정"으로 안내한다
- 원본은 계획 노선 기준이라 미개통 역·구간도 들어 있다. `OVERRIDES` 의 `closed`(미개통 역), `cut`(다음 역까지 열차가 안 다니는 역), `note`(사유)로 표시하면 웹이 점선과 '미개통'으로 보여 주고 환승역으로 잇지 않는다. 개통하면 해당 항목만 지우고 다시 실행 (예: GTX-A 삼성역)
- 지선은 분기역에서 시작(또는 끝)하는 갈래로 적으면, 웹이 분기역에 "갈라짐" 표시와 오가는 버튼, 본선 양방향 ↔ 지선 갈아타기 자리(데이터가 없으면 '추후 제공 예정')를 자동으로 붙인다
- 순환선은 `dirs`(예: 2호선 `['외선순환', '내선순환']`, 갈래 순서대로 가는 방향이 앞)로 방향 이름을 붙인다
- 실행하면 빠른 환승 데이터의 "환승 후 다음 역"이 노선도에서 이웃인지 노선별 일치율을 출력한다. 남은 불일치는 대부분 빠른 환승 데이터 쪽 오류(개통 전 정보 등)

## 데이터 갱신

새 스냅샷이 올라오면 [Swagger](https://infuser.odcloud.kr/oas/docs?namespace=15151816/v1)에서 uddi 확인 후
`wrangler.toml` 의 `DATASET_UDDI` 교체. 필드명이 바뀌면 `worker/src/index.ts` 의 `normalize()` 에 키 추가.
