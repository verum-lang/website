---
sidebar_position: 6
title: "오류 모델 — IntoResponse, WeftError, ExtractRejection"
description: "항상 IntoResponse를 통해 렌더링되는 타입 지정 오류와, 재시도·서킷 브레이커·부하 차단 미들웨어를 구동하는 5축 WeftErrorCategory 분류 체계입니다."
status: partial
status_detail: "core-tests/net/weft/error 및 엄브렐러 core-tests/net/weft가 인터프리터에서 통과하며 WeftError, WeftErrorCategory, ExtractRejection 및 IntoResponse를 포괄합니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/ko/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Weft의 오류 모델은 "모든 오류는 HTTP 응답으로 렌더링된다"는 원칙을 `IntoResponse`를 통해 컴파일 타임에 강제되는 타입 지정 계약으로 만들고, 회복 탄력성 계층이 장애를 일관되게 분류할 수 있도록 `WeftErrorCategory`와 짝을 이룹니다.

## 빠른 시작 {#quick-start}

정책 분류, HTTP 상태, 재시도 가능 여부 및 민감 정보가 제거된 공개 메시지별로 `WeftError` 배리언트를 분류합니다:

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — 모든 오류의 렌더링 {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

모든 `Handler.Error` 연관 타입은 `IntoResponse`를 구현해야 합니다. 라우터 경계에서 기본 `into_route_result`는 애플리케이션 오류를 `Result.Ok(response)`로 변환합니다. `WeftError`는 외부 미들웨어(`TimeoutLayer`, `RetryLayer`, `CircuitBreakerLayer` 등)가 프레임워크 타임아웃이나 과부하를 애플리케이션 수준의 `409` 또는 `422` 응답과 구별할 수 있도록 `into_route_result`를 재정의하여 자기 자신을 `Result.Err(self)`로 보존합니다.

내장 `IntoResponse` 구현은 일반적인 반환 타입을 다룹니다:

| 타입 | 렌더링된 응답 |
| --- | --- |
| `Response` | 변경 없이 통과 |
| `StatusCode` | 해당 상태 코드를 가진 빈 응답 (`resp_status(code)`) |
| `Text` | `200 OK` UTF-8 텍스트 응답 (`resp_text(text)`) |
| `()` | `200 OK` 빈 응답 (`resp_ok()`) |
| `WeftError` | `self.status()` + `self.public_message()` (라우트 경계 전반에서 `Result.Err`로 보존) |
| `ExtractRejection` | `PayloadTooLarge`는 `413`, 그 외 배리언트는 `400` + `self.public_message()` |

## `WeftErrorCategory` — 5축 정책 분류 체계 {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| 배리언트 | `Display` | `Debug` | 기본 상태 | 재시도 가능 | 발생 시점 |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | 예 | 용량 고갈, 타임아웃, 일시적 네트워크 장애 |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | 아니오 | 내부 불변식 위반, 미처리 상태 |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | 아니오 | 인증 또는 인가 실패 — 내부 세부 정보를 절대 반향하지 않음 |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | 아니오 | 잘못된 클라이언트 입력 또는 검증 실패 |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | 예 | 하위 서비스 오류 또는 업스트림 전송 실패 |

`WeftErrorCategory`는 `Display`, `Debug`, `PartialEq`, `Eq`, `Copy` 및 `Clone`을 구현하므로, 로그/메트릭에서 포맷하고 `==` / `!=`로 직접 비교할 수 있습니다.

`core.net.proxy.{retry, circuit_breaker}`의 미들웨어 계층은 `category()`를 직접 검사합니다:

- `RetryLayer`(`core.net.proxy.retry`)는 `category().is_retryable()`이 `true`인 오류(`ErrTransient`, `ErrUpstream`)뿐만 아니라 멱등 요청 또는 멱등성 키가 지정된 요청의 HTTP `502`/`503`/`504` 응답도 재시도하므로 `400` 클라이언트 오류에 대한 불필요한 재시도를 피합니다.
- `CircuitBreakerLayer`(`core.net.proxy.circuit_breaker`)는 재시도 가능한 오류(`ErrTransient`, `ErrUpstream`)와 HTTP `502`/`503`/`504` 응답만 차단기 트립 계산에 포함합니다.

## `WeftError` — 프레임워크 오류 {#wefterror-framework-errors}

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

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout`은 `ErrTransient` / HTTP `504`로 매핑됩니다.
- `Overloaded`는 `ErrTransient` / HTTP `503`으로 매핑됩니다.
- `Internal(detail)`은 `ErrPermanent` / HTTP `500`으로 매핑되며 내부 진단 정보가 클라이언트로 유출되지 않도록 `public_message()`에서 `detail`을 의도적으로 생략합니다.
- `WeftError`는 `Display`, `Debug`, `PartialEq`, `Eq` 및 `IntoResponse`를 구현합니다.

## `ExtractRejection` — 타입 지정 추출기 실패 {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection`은 `IntoResponse`와 `Debug`를 구현합니다. `status()`는 `PayloadTooLarge`를 HTTP `413`으로, 다른 모든 배리언트를 HTTP `400`으로 매핑하고 `public_message()`를 통해 구조화된 세부 정보를 포매팅합니다. `InvalidParam`의 명명된 필드(`name`, `value`, `expected`)는 `core.net.weft` 외부에서 비공개이므로, 외부 호출자는 `InvalidParam { .. }`로 매칭하고 `public_message()`를 통해 진단 정보를 확인합니다.

## 애플리케이션 오류 패턴 {#application-error-pattern}

`core.net.weft.response_ext` 빌더(`resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_status`, `resp_with_body_text`)를 사용하여 `IntoResponse`를 구현하는 도메인 오류를 정의하십시오:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // `_detail`은 내부적으로 로깅하고 클라이언트에는 일반 본문을 반환합니다.
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

`TimeoutLayer`가 사용자 정의 `IntoResponse` 오류를 렌더링하면서 `WeftError` 배리언트를 보존하는 방식은 [요청 마감 시간](./service#set-a-request-deadline)을 참조하십시오.

## 오류 경로 정리를 위한 `errdefer` {#errdefer-for-error-path-cleanup}

함수가 `Result.Err(...)`로 종료될 때만 리소스 정리를 실행하려면 Verum의 `errdefer`를 사용하십시오:

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## 함께 보기 {#see-also}

- [Service / Layer / ServiceBuilder](./service) — 계층 간 오류 전파 및 `TimeoutLayer`.
- [Handler 및 FromRequest 추출기](./handler) — `ExtractRejection` 및 `JsonExtractError`.
- [역압 및 부하 차단](./backpressure) — `WeftError.Overloaded` 및 `category().is_retryable()`.
