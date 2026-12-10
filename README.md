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

## 환승 시간 데이터

`web/src/data/walks.json` 은 `서울교통공사_환승역거리 소요시간 정보`([15044419](https://www.data.go.kr/data/15044419/fileData.do), CSV)를 가공한 정적 파일이다. CSV 는 로그인 없이 받을 수 있다.

```sh
node scripts/build-walks.mjs <내려받은 CSV> --date 20260831
```

- 1~8호선이 낀 환승역의 최단 거리와 소요시간(초속 1.2m). 화면에는 분으로 올림해 보여 준다
- 그 방향 값이 없으면 반대 방향 값을 쓰고, 둘 다 없으면 시간 제보를 받는다

## 데이터 갱신

새 스냅샷이 올라오면 [Swagger](https://infuser.odcloud.kr/oas/docs?namespace=15151816/v1)에서 uddi 확인 후
`wrangler.toml` 의 `DATASET_UDDI` 교체. 필드명이 바뀌면 `worker/src/index.ts` 의 `normalize()` 에 키 추가.

## 제보 → 검토 → 반영

1. 사이트 상단 "제보하기"나 환승 자리·환승 시간·빠른하차·미개통 역의 제보 버튼으로 보낸다. GitHub 계정이 필요 없다
2. Worker `POST /reports` 가 허용 사이트·Turnstile·IP당 분당 5회 제한을 확인하고 `제보` 라벨 이슈를 연다. 본문 끝에 반영용 JSON 블록이 붙는다
3. 검토자가 이슈를 확인하고 필요하면 JSON 블록을 고친 뒤 `승인` 라벨을 붙인다
4. `.github/workflows/apply-report.yml` 이 `scripts/apply-report.mjs` 로 `web/src/data/fixes.json` 을 고치고 빌드를 확인한 뒤 PR 을 연다. 실패하면 이유를 이슈 댓글로 남기고 `승인` 라벨을 뗀다
5. PR 을 직접 병합하면 Pages 가 다시 배포되고 이슈가 닫힌다

`fixes.json` 은 웹이 불러올 때 원본 데이터 위에 덮어쓴다(`spot`: 같은 역·방면·다음 역 자리를 교체 또는 추가, `status`: 미개통 표시 해제, `exit`: 빠른하차 자리, `walk`: 환승 시간). 같은 대상을 다시 제보하면 이전 보정을 바꾼다.

준비물 (한 번만):

- Worker secret `GITHUB_TOKEN`: fine-grained token, 이 저장소만, Issues 읽기·쓰기
- Worker secret `TURNSTILE_SECRET` + 저장소 변수 `VITE_TURNSTILE_SITE_KEY` (Cloudflare Turnstile 위젯, 도메인 `<계정>.github.io`). 사이트 키는 공개용이라 `VITE_` 로 둬도 되지만 비밀 키는 절대 `VITE_` 로 두지 않는다
- Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests"
- 로컬 시험: `npx wrangler dev --var TURNSTILE_SECRET:1x0000000000000000000000000000000AA --var REPORT_DRY_RUN:1` (이슈를 만들지 않고 본문만 돌려줌. 웹 dev 서버는 Turnstile 시험 키를 자동으로 씀)
