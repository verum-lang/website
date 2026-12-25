---
sidebar_position: 6
title: "오류 모델 — IntoResponse, WeftError, ExtractRejection"
description: "항상 렌더링되는 타입이 지정된 오류. 5축 분류(Transient / Permanent / Security / Client / Upstream)가 재시도, 서킷 브레이커 및 부하 차단 정책을 자동으로 구동합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/ko/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Verum의 오류 모델은 "모든 오류는 반드시 응답으로 렌더링되어야 한다"는 원칙을
런타임의 기대가 아닌 타입이 지정된 계약으로 만듭니다.

소스 파일: `core/net/weft/error.vr`.

## `IntoResponse` — 모든 오류의 렌더링 {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

각 핸들러의 연관 오류 타입은 `IntoResponse`를 구현합니다. 라우트 경계에서
기본 `into_route_result`는 렌더링된 응답을 반환합니다. `WeftError`는 원래의
분류된 오류를 반환하도록 해당 메서드를 재정의합니다. 따라서 호출자는 핸들러 타임아웃과
상태 409 또는 422를 반환하는 애플리케이션 응답을 구분할 수 있습니다.

내장 구현이 일반적인 사례들을 다룹니다:

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

따라서 핸들러에서 `Ok("hello")`를 반환하는 것만으로 충분합니다 — `Text`가
`IntoResponse`를 구현하기 때문입니다. `Ok(())`를 반환하면 본문이 비어 있는 200을
반환합니다. `Err(StatusCode.new(404))`를 반환하면 본문이 비어 있는 404를 반환합니다.

## `WeftErrorCategory` — 정책을 구동하는 분류 체계 {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

각각 기본 HTTP 상태와 재시도 가능 여부 비트를 가지는 5개의 축입니다:

| 배리언트 | 기본 상태 | 재시도 가능 | 발생 시점 |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | 예 | 용량 고갈, 속도 조절, 일시적 네트워크 끊김. |
| `ErrPermanent` | 500 Internal Server Error | 아니오 | 내부 불변식 위반, 처리되지 않은 상태. |
| `ErrSecurity` | 403 Forbidden | 아니오 | 인증 실패, 권한 불일치 — 클라이언트에 절대 노출하지 않음. |
| `ErrClient` | 400 Bad Request | 아니오 | 잘못된 입력, 유효성 검사 실패. |
| `ErrUpstream` | 502 Bad Gateway | 예 | 다운스트림 서비스 오류, 업스트림 타임아웃. |

접근자:

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

이 분류 체계는 미들웨어 동작을 직접 구동합니다:

- `RetryLayer`는 내부 서비스의 오류에서 `category()`를 읽습니다.
  `Transient`와 `Upstream`만 재시도됩니다 — `Client` 오류(400)를
  재시도하는 것은 무의미한 용량 낭비입니다.
- `CircuitBreakerLayer`는 `Transient`와 `Upstream`만을 브레이커의 실패율에
  산입합니다. 연속으로 1,000번 `Client` 오류를 발생시키는 핸들러도 브레이커를
  트립(trip)시키지 않습니다.
- `TracingLayer`와 `MetricsLayer`는 `Client` 오류(예상된 오류)의 로그 상세도를
  줄이고 `Permanent` 오류(항상 주목해야 함)를 강조할 수 있습니다.

## `WeftError` — 프레임워크 내부 실패를 위한 기본 오류 {#wefterror-base-error-for-framework-internal-failures}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);
```

각 배리언트는 다음을 가집니다:

- 다섯 가지 `WeftErrorCategory` 값 중 하나로 매핑되는 `category()`
  (예: `Timeout`은 `ErrTransient`, `Internal`은 `ErrPermanent`).
- 특정 `StatusCode`를 반환하는 `status()`
  (예: `Timeout`은 504, `Overloaded`는 503).
- 응답 본문으로 안전하게 내보낼 수 있는 메시지인 `public_message()`.
  내부 오류는 공개 메시지에 개발자 측 원인을 의도적으로 포함하지 **않습니다**.
- `status()`와 `public_message()`를 클라이언트에 전달하는 `IntoResponse` 구현.

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — 타입이 지정된 추출기 오류 {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

모든 추출기(extractor)의 `Rejection`은 `ExtractRejection` 직접 타입이거나
`IntoResponse`를 구현하는 다른 타입입니다. 기본 매핑:

- `PayloadTooLarge` -> 413
- 그 외 모든 경우 -> 400

`public_message()`는 구조화된 세부 정보를 사람이 읽을 수 있는 메시지로 포맷합니다:
`` parameter `id` = `abc` is not a valid integer ``.

## 애플리케이션 오류 패턴 {#application-error-pattern}

전형적인 애플리케이션은 프레임워크 오류 위에 자체 분류 체계를 정의합니다:

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // 로그에는 전체 상세 정보를 기록.
                Logger.error(f"internal: {msg}");
                // 클라이언트에는 최소 정보만 반환.
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

핸들러는 `Result<T, ApiError>`를 반환합니다. 컴파일러는 모든 경로가
`Ok(T)`(`T`를 통해 `IntoResponse` 구현) 또는 `Err(ApiError)`(위 구현을 통해 `IntoResponse` 구현)를
반환하는지 검사합니다. 렌더링되지 않는 경로는 존재할 수 없습니다.

## 오류 체인과 원인 {#error-chains-and-source}

향후 개선 사항으로 `Error`가 일급(first-class) 프로토콜로 추가될 예정입니다:

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
}
```

`source()`는 `HandlerError -> RepositoryError -> DbError -> IoError`와 같은 체인을 제공합니다.
로깅 미들웨어는 전체 체인을 구조화된 JSON 레코드로 풀어내며,
클라이언트는 최상위 `public_message()`만 보게 됩니다.

요청 마감 시한 계층은 핸들러의 `WeftError` 배리언트와 페이로드를 보존합니다.
사용자 정의 오류의 경우 `IntoResponse.into_route_result`를 호출합니다. 기본 구현은
HTTP 상태를 포함하여 `into_response`가 생성한 응답을 반환합니다. 만료된 요청은
`WeftError.Timeout`을 생성합니다. [요청 마감 시한](./service#set-a-request-deadline)

## `errdefer` — 오류 경로 정리 {#errdefer-error-path-cleanup}

Verum의 `errdefer`는 함수가 `Err`를 반환할 때만 실행되는 블록을 등록합니다:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // 오류 시에만 정리
    let data = conn.query().await?;
    pool.release(conn);                   // 정상 경로
    Ok(data)
}
```

Weft는 핫 패스(버퍼 획득 -> `errdefer` 해제 -> 사용 -> 성공 시 해제)에서 이를 사용합니다.
`try-finally` 상용구(boilerplate)가 필요하지 않습니다.

## 상태 {#status}

- **구현**: `WeftError`에 대해서는 완료되었으며, `source()`와 `backtrace()`를 갖춘
  일급 `Error` 프로토콜은 아직 구현되지 않았습니다.
- **적합성**: `error_shape` 테스트가 통과하고 있습니다.

## 관련 문서 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — 계층 조합을 통해 흐르는 오류.
- [핸들러 및 추출기](./handler) — `ExtractRejection`은 타입이 지정된 추출기 오류입니다.
- [백프레셔](./backpressure) — `category().is_retryable()`을 사용합니다.
