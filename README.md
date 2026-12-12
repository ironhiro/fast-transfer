# subway-transfer

지하철 빠른 환승 안내 (GitHub Pages + Cloudflare Worker)

- `web/` — Vite + React + TS. Worker 의 `/transfers`, `/schedule`, `/fastexit`, `/reports` 를 호출
- `worker/` — 공공데이터포털 프록시. 인증키 은닉 + 원본 정리 + 24h 캐시, 제보 접수
- `shared/` — Worker·웹·스크립트가 함께 쓰는 규칙과 데이터
- `scripts/` — 데이터 만들기·제보 반영 (Node 22.18 이상: `shared/station.ts` 를 그대로 읽는다)

## 폴더 구조

```
shared/                     함께 쓰는 규칙·데이터 (여기만 고치면 세 곳에 같이 반영)
  report-rules.json         제보 칸·문·분 범위, 글자 수, 출구 형식
  seoul.json                시간표·빠른하차 노선, 역 이름 대응, 운행일 시작 시각
  api.ts, report.ts         Worker 응답·제보의 모양 (Worker 와 웹이 같은 타입을 씀)
  station.ts                역명 대조 규칙 (괄호·'역'·공백 빼기)
  regions.json              권역(영어 키) 이름·순서, 운영기관·노선 → 권역
  data/lines.json           노선도 (scripts/build-lines.mjs 가 만듦)
  data/walks.json           환승 시간 (scripts/build-walks.mjs 가 만듦)
  data/fixes.json           승인된 제보 (scripts/apply-report.mjs 가 고침)

web/src/
  App.tsx                   화면 뼈대 (머리말, 노선 칸들, 노선 고르기)
  constants/                값 모음: ui(애니메이션·시간표 표시), time, lines(이름·권역), colors, report, seoul, api, hangul
  api/                      Worker 호출 (client: 제한 시간·오류 문구 공통)
  lib/                      화면과 무관한 계산: run(갈래 안 순서·방향), diagram(노선도 데이터), lineColumn(노선도 칸에 그릴 내용), spotGroups, branchTransfers, fixes, walks, lines …
  hooks/                    useTransfers, useData(불러오기 상태), useNow(운행일 시각), useTurnstile(사람 확인)
  components/               화면 조각: Picker, Spots, TrainTimes, ExitPanel …
    line/                   노선도 칸 (LineColumn)과 역 한 줄 (stations)
    report/                 제보 창. forms/ 에 종류마다 양식 하나
  styles/app.css

worker/src/
  index.ts                  주소 → 처리기 표
  router.ts                 CORS·사전 요청·오류 응답
  constants.ts              값 모음 (캐시 시간, 원본 주소, 쪽 수 상한, 제보 제한 …)
  env.ts                    wrangler 변수·secret 타입 (기능별로 나눔)
  routes/                   주소마다 처리기: transfers, schedule, fastexit, reports
  reports/                  제보 규칙: kinds(종류별), validate, issue, ports(바깥에 기대하는 것)
  services/                 바깥 호출: transfersApi·seoulApi(공통은 dataPortal), turnstile, issueTrackers(GitHub·시험 모드)
  lib/                      http(응답·캐시·CORS), errors, serviceKey(키 디코딩·가리기), seoulStations, kst

scripts/
  build-lines.mjs, build-walks.mjs, apply-report.mjs
  constants.mjs             값 모음
  config/                   원본 바로잡기 설정 (line-overrides: 갈래 순서·역명, walk-aliases)
  lib/                      paths, regions, report-reader·report-kinds(제보 종류별 반영)
    lines/                  build-lines 의 단계: sources(받기) → segments(갈래) → match(노선) → check(대조)
```

`@shared/…` 는 `shared/` 를 가리킨다 (web: `vite.config.ts`·`tsconfig.app.json`, worker: `tsconfig.json`). 웹 개발 서버는 `web/` 밖에서 `shared/` 만 읽을 수 있다.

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

`shared/data/lines.json` 은 `국토교통부_도시철도 노선별 경유역 정보`(15142034)를 가공한 정적 파일이다.
같은 공공데이터포털 인증키로 15142034 활용신청이 되어 있어야 한다.

```sh
node scripts/build-lines.mjs --date 20261101   # worker/.dev.vars 의 SERVICE_KEY 사용
node scripts/build-lines.mjs --dump 신분당선    # 그 노선의 원본 구간·순번만 출력 (설정 작성용)
```

- 원본은 노선이 여러 구간으로 쪼개져 있고 지선·옛 역명이 섞여 있어, `scripts/config/line-overrides.mjs` 의 `OVERRIDES`(갈래 순서)와 `RENAMES`(역명)로 바로잡는다
- 빠른 환승 데이터에 없는 노선(GTX-A, 서해선, 김포골드라인, 신림선, 대경선, 광주·대전 1호선)도 노선도에 싣는다(`spots: false`). 웹은 다른 노선과 이름이 같은 역을 환승역으로 보여 주고 "빠른 환승 정보 추후 제공 예정"으로 안내한다
- 원본은 계획 노선 기준이라 미개통 역·구간도 들어 있다. `OVERRIDES` 의 `closed`(미개통 역), `cut`(다음 역까지 열차가 안 다니는 역), `note`(사유)로 표시하면 웹이 점선과 '미개통'으로 보여 주고 환승역으로 잇지 않는다. 개통하면 해당 항목만 지우고 다시 실행 (예: GTX-A 삼성역)
- 지선은 분기역에서 시작(또는 끝)하는 갈래로 적으면, 웹이 분기역에 "갈라짐" 표시와 오가는 버튼, 본선 양방향 ↔ 지선 갈아타기 자리(데이터가 없으면 '추후 제공 예정')를 자동으로 붙인다
- 순환선은 `dirs`(예: 2호선 `['외선순환', '내선순환']`, 갈래 순서대로 가는 방향이 앞)로 방향 이름을 붙인다
- 실행하면 빠른 환승 데이터의 "환승 후 다음 역"이 노선도에서 이웃인지 노선별 일치율을 출력한다. 남은 불일치는 대부분 빠른 환승 데이터 쪽 오류(개통 전 정보 등)

## 환승 시간 데이터

`shared/data/walks.json` 은 `서울교통공사_환승역거리 소요시간 정보`([15044419](https://www.data.go.kr/data/15044419/fileData.do), CSV)를 가공한 정적 파일이다. CSV 는 로그인 없이 받을 수 있다.

```sh
node scripts/build-walks.mjs <내려받은 CSV> --date 20260831
```

- 1~8호선이 낀 환승역의 최단 거리와 소요시간(초속 1.2m). 화면에는 분으로 올림해 보여 준다
- 그 방향 값이 없으면 반대 방향 값을 쓰고, 둘 다 없으면 시간 제보를 받는다

## 열차 시간표 · 공식 빠른하차 (Worker 프록시)

같은 `SERVICE_KEY` 로 `서울교통공사_열차시간표`([15143847](https://www.data.go.kr/data/15143847/openapi.do))와 `서울교통공사_빠른하차정보`([15143840](https://www.data.go.kr/data/15143840/openapi.do)) 활용신청이 되어 있어야 한다.

- `GET /schedule?line=2호선&station=강남&day=평일|주말` — 그 역의 양방향(상행/하행, 2호선은 내선/외선) 열차. 원본이 지난 개정판까지 함께 주므로 지금 유효한 판(`vldBgngDt`~`vldEndDt`)만 남기고 열차번호로 중복을 지운다. 날짜별로 하루 캐시
- `GET /fastexit?line=2호선&station=강남` — 1~8호선 역의 엘리베이터·에스컬레이터·계단과 가까운 칸-문. 전체(약 2,400행)를 한 번 받아 하루 캐시
- 노선·역은 노선도에 있는 것만 받는다. 원본은 7호선 `이수`, 노선도는 `총신대입구(이수)` 라 `shared/seoul.json` 의 `stationAliases` 로 서로 바꾼다
- 시간표가 없는 노선: 경의중앙선·우이신설선·김포골드라인 등 (원본에 없음). 웹은 그 노선이면 시간표를 그리지 않는다
- 웹(`web/src/components/TrainTimes.tsx`)은 환승 카드 아래에 갈아탈 노선의 다음 열차 두 대(지금 + 걷는 시간 이후)와 막차를 보여 준다. 새벽 3시 전은 전날 운행으로 보고, 토·일은 주말 시간표. **공휴일은 따로 가리지 않아 평일 시간표가 나온다**. 지연도 반영되지 않는다
- 역 이름을 누르면 공식 빠른하차(방향 × 시설)와 제보로 받은 출구별 자리를 함께 보여 준다. 공식 데이터에는 출구 번호가 없다

## 값을 바꿀 때

- 여러 곳이 함께 쓰는 값은 `shared/*.json` 에만 있다. 예: 칸 범위를 바꾸면 Worker 검사·웹 양식·반영 스크립트가 같이 바뀐다
- 한 곳만 쓰는 값은 그 쪽의 상수 파일에 모아 둔다: `web/src/constants/`, `worker/src/constants.ts`, `scripts/constants.mjs`
- 원본 데이터를 바로잡는 목록은 `scripts/config/` 에 있다

## 기능을 더할 때

- **제보 종류**: `shared/report.ts` 에 모양을 더하면 타입 검사가 빠진 곳(웹 `components/report/forms/`, Worker `reports/kinds.ts`)을 알려 준다. `scripts/lib/report-kinds.mjs` 는 타입 검사가 없으니 직접 더한다. 제보 창·검사·이슈·반영 코드는 고치지 않는다
- **Worker 주소**: `routes/` 에 처리기를 만들고 `index.ts` 의 표에 한 줄 넣는다. 실패는 `lib/errors.ts` 의 `HttpError` 를 던지면 `router.ts` 가 응답으로 바꾼다
- **제보 접수처**: `reports/ports.ts` 의 `IssueTracker` 를 구현해 `services/reportServices.ts` 에서 고른다

## 데이터 갱신

새 스냅샷이 올라오면 [Swagger](https://infuser.odcloud.kr/oas/docs?namespace=15151816/v1)에서 uddi 확인 후
`wrangler.toml` 의 `DATASET_UDDI` 교체. 필드명이 바뀌면 `worker/src/services/transfersApi.ts` 의 `normalize()` 에 키 추가. 스크립트용 `scripts/constants.mjs` 의 `TRANSFER_UDDI` 도 같이 바꾼다.

## 제보 → 검토 → 반영

1. 사이트 상단 "제보하기"나 환승 자리·환승 시간·빠른하차·미개통 역의 제보 버튼으로 보낸다. GitHub 계정이 필요 없다
2. Worker `POST /reports` 가 허용 사이트·Turnstile·IP당 분당 5회 제한을 확인하고 `제보` 라벨 이슈를 연다. 본문 끝에 반영용 JSON 블록이 붙는다
3. 검토자가 이슈를 확인하고 필요하면 JSON 블록을 고친 뒤 `승인` 라벨을 붙인다
4. `.github/workflows/apply-report.yml` 이 `scripts/apply-report.mjs` 로 `shared/data/fixes.json` 을 고치고 빌드를 확인한 뒤 PR 을 연다. 실패하면 이유를 이슈 댓글로 남기고 `승인` 라벨을 뗀다
5. PR 을 직접 병합하면 Pages 가 다시 배포되고 이슈가 닫힌다

`fixes.json` 은 웹이 불러올 때 원본 데이터 위에 덮어쓴다(`spot`: 같은 역·방면·다음 역 자리를 교체 또는 추가, `status`: 미개통 표시 해제, `exit`: 빠른하차 자리, `walk`: 환승 시간). 같은 대상을 다시 제보하면 이전 보정을 바꾼다.

준비물 (한 번만):

- Worker secret `GITHUB_TOKEN`: fine-grained token, 이 저장소만, Issues 읽기·쓰기
- Worker secret `TURNSTILE_SECRET` + 저장소 변수 `VITE_TURNSTILE_SITE_KEY` (Cloudflare Turnstile 위젯, 도메인 `<계정>.github.io`). 사이트 키는 공개용이라 `VITE_` 로 둬도 되지만 비밀 키는 절대 `VITE_` 로 두지 않는다
- Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests"
- 로컬 시험: `npx wrangler dev --var TURNSTILE_SECRET:1x0000000000000000000000000000000AA --var REPORT_DRY_RUN:1` (이슈를 만들지 않고 본문만 돌려줌. 웹 dev 서버는 Turnstile 시험 키를 자동으로 씀)
