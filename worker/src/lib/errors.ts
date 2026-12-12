/**
 * 응답으로 바꿀 수 있는 오류. 메시지는 브라우저에 그대로 보이므로 주소·인증키를 넣지 않는다.
 * 어디서 던지든 router.ts 한곳에서 { error: message } 응답이 된다
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** 요청 값이 잘못됨 */
export class BadRequest extends HttpError {
  constructor(message: string) {
    super(400, message);
  }
}

/** 원본 API 실패. 자세한 내용은 로그에만 남긴다 */
export class UpstreamError extends HttpError {
  constructor(message = 'upstream fetch failed') {
    super(502, message);
  }
}
