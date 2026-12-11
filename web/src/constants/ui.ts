/** 화면 동작에 쓰는 값 */

/**
 * 목록이 차례로 나타나는 애니메이션의 순번(--i) 상한. 순번 × 지연(styles/app.css)이 길어지지 않도록
 * 노선 고르기는 30번째(약 0.5초), 역 목록은 40번째(약 0.7초)부터 같이 나온다
 */
export const OPTION_STAGGER_MAX = 30;
export const STATION_STAGGER_MAX = 40;

/** 역으로 스크롤할 때 칸 위쪽에 남기는 여백 */
export const SCROLL_MARGIN_PX = 12;
/** 환승역으로 자동 스크롤할 때 그 역을 칸 높이의 이 비율 지점에 둔다 */
export const SCROLL_TARGET_RATIO = 1 / 3;

/** 시간표에서 보여 주는 다음 열차 수 */
export const NEXT_TRAINS = 2;
/** 막차까지 이만큼(분) 안 남았으면 '곧 끊겨요' */
export const LAST_TRAIN_WARN_MIN = 30;
/** 다음 열차·남은 시간을 다시 계산하는 주기 */
export const REFRESH_MS = 30_000;
/** 갈래가 나뉘는 역에서 방향 이름에 함께 적는 갈래: 가장 많은 쪽 열차 수의 이 비율 이상 */
export const BRANCH_MIN_SHARE = 0.2;
