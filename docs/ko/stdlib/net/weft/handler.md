---
sidebar_position: 3
title: "핸들러 및 FromRequest 추출기"
description: "WeftRequest, Handler, Middleware, Next, catch_panic, FromRequest 및 PathParam<T>, QueryParam<T>, BodyBytes, BodyText, Json<T>를 포함한 내장 추출기."
locale: "ko"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/ko/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "WeftRequest, Handler, Middleware, affine Next, catch_panic, FromRequest 및 Json<T> 추출기는 core.net.weft.{handler, json_extractor}에 구현되어 있으며, INVENTORY.md에는 하위 모듈별 전용 적합성 항목이 없습니다."
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

핸들러 계층은 서버 측 요청 레코드, `Handler` 및 `Middleware` 프로토콜,
그리고 타입이 지정된 요청 추출기(extractor)를 정의합니다.

소스 파일: `core/net/weft/handler.vr`,
`core/net/weft/json_extractor.vr`.

## 빠른 시작 {#quick-start}

메모리에서 `WeftRequest`를 생성하고 퍼센트 디코딩된 쿼리 매개변수와 UTF-8 본문 도우미를 확인합니다:

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — 서버 측 보강 요청 {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // 매칭 시 라우터가 채움
    public peer_addr: Maybe<SocketAddr>,
};
```

일곱 개의 필드는 모두 어댑터와 미들웨어를 위한 공개 애플리케이션 데이터입니다.
호출자는 요청을 구성하고 해당 필드를 업데이트할 수 있습니다. 전달된 `peer_addr`을 포함한
요청 구성은 어떠한 인증 보장도 확립하지 않습니다. 라우터는 매칭 성공 후 `path_params`를
채우며, 리스너는 핸들러를 호출하기 전에 `peer_addr`을 채웁니다.

### 편의 접근자 {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // 퍼센트 디코딩됨
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // 손실 허용(lossy) UTF-8
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // 프록시용
}
```

핸들러가 필요로 하는 입력에 따라 접근자를 선택하십시오:

- `header`는 대소문자를 구분하지 않고 첫 번째 일치 항목을 반환합니다. 유효성 검사에서
  헤더의 모든 항목이 필요한 경우 `headers.get_all`을 사용하십시오.
- `query_param`은 `+`를 공백으로 변환하고 퍼센트 디코딩된 첫 번째 일치 값을 반환합니다.
  `raw_query`는 인코딩된 쿼리와 존재하지 않는 쿼리 및 빈 쿼리 간의 구분을 보존합니다.
- `body_text`는 유효하지 않은 UTF-8을 대체 문자로 치환합니다. `body` 필드와
  `body_bytes`는 바이너리 데이터를 포함한 원시 바이트를 유지합니다.

`to_http_request(url)`은 전달된 대상 URL을 사용하며 메서드, 삽입 순서대로의 모든 헤더,
그리고 비어 있지 않은 바이너리 본문을 복사합니다. 비어 있는 Weft 본문은 본문이 없는
HTTP 요청을 생성합니다.

## `Handler` 및 미들웨어 {#handler-and-middleware}

핸들러는 요청을 값으로 전달받습니다. 연관 오류 타입은 반드시 `IntoResponse`를
구현해야 하며 기본값은 `WeftError`입니다.

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

`core.net.weft.handler`에서 `Next`, `Middleware` 및 `catch_panic`을 마운트하십시오.
`Next`는 `public type affine Next`로 선언되어 있으므로 미들웨어는 즉시 응답을 반환하거나
`next.call(req).await`로 요청을 전달할 수 있습니다. `next.call(req).await`를 호출하면
컨티뉴에이션(continuation)이 소비되며, 같은 값에 대해 두 번째 호출을 하면 타입 오류가 발생합니다.

- `Next.new`는 `WeftRequest`를 받아 `Response`를 반환하는 비동기 함수를 받습니다.
  캡처된 값들은 컨티뉴에이션과 함께 이동합니다.
- `Next.from_handler(handler)`는 성공적인 응답을 보존하고 핸들러 오류를
  `into_response()`로 변환합니다.
- `catch_panic`은 `Response`를 반환하는 인자 없는 비동기 함수를 await합니다.
  결과는 `Result<Response, Text>`입니다. 포착된 패닉은 패닉 메시지를 담고 있습니다.
  호출자가 HTTP 상태와 응답 본문을 선택합니다.

## `FromRequest` — 타입이 지정된 추출기 프로토콜 {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

본문 추출기(`BodyBytes`, `BodyText`, `Json<T>`)는 `FromRequest`를 구현합니다.
추출기가 비동기 본문 처리나 서비스 조회를 await할 수 있도록 이 프로토콜은 비동기입니다.

내장 거부(rejection) 타입은 HTTP 응답으로 직접 렌더링됩니다.
`ExtractRejection`은 `IntoResponse`를 구현하고, `JsonExtractError`는
`into_response(self) -> Response`를 제공합니다. 핸들러는 요청에 대해 `from_request`
(또는 명명된 헬퍼 함수)를 호출하고 `Result.Err(rej)`를 `rej.into_response()`로 변환합니다.

## 내장 추출기 {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

타입이 지정된 헬퍼 함수 `path_text`와 `path_int`를 사용하여 명명된 경로 캡처를 추출하십시오.
술어 검사가 적용되는 경로 캡처에 대해서는 [정제 타입 라우트](./refined_routes)를 참조하십시오.

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

쿼리 문자열 매개변수는 `QueryParam<T>`(`new` 및 `into_inner` 포함)와
해당 헬퍼 함수를 사용합니다:

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — 원시 본문 {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

UTF-8 유효성 검사 없이 원시 요청 본문을 복제합니다. 추출된 바이트를 검사하려면
`into_inner`, `as_slice` 또는 `len`을 사용하십시오.

### `BodyText` — UTF-8 본문 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

추출 경계에서 UTF-8 유효성을 검사합니다. 핸들러는 `into_inner()` 또는 `as_str()`로
접근할 수 있는 유효한 `Text`를 받습니다.

### `Json<T>` — 타입이 지정된 JSON 본문 {#json-typed-json-body}

Weft는 각 요청을 다음 순서대로 검사합니다.

1. **Content-Type 검사** — 기본값은 `charset` 매개변수가 있는 미디어 타입을 포함하여
   `application/json` 및 `application/*+json`을 허용합니다. 헤더가 누락되면
   `MissingContentType`을, 다른 미디어 타입이면 `WrongContentType`을 반환합니다.
2. **본문 크기 상한** — 호출자가 설정합니다(기본값 1 MiB). 크기를 초과하면
   `Result.Err(PayloadTooLarge { len, cap })`를 반환합니다.
3. **UTF-8 유효성 검사** — 유효하지 않은 시퀀스는
   `Result.Err(InvalidUtf8 { offset })`을 반환합니다.
4. **구문 파싱** — `core.encoding.json.parse`. 오류 시
   `Result.Err(ParseError { json_err })`를 반환합니다.
5. **타입 기반 구체화(materialisation)** — `JsonDeserialize<T>` 프로토콜을 통한
   `T.from_json(value, path)`. 정제 타입 위반은
   `Result.Err(RefinementViolation { reason, path })`로 전달됩니다.

`application/json` 헤더와 본문 `73`을 가진 요청에 대해 `Json<Int>.from_request`를
await하면 `into_inner()`가 `73`을 반환하는 값이 나옵니다. `text/plain` 헤더를 가진
동일한 본문은 `WrongContentType`을 반환합니다.

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

기본값은 `application/json` 및 `application/*+json`을 허용하고, content-type 헤더를
요구하며, 본문을 1 MiB로 제한합니다. 다른 제한을 설정하려면 `with_max_body_bytes`를 사용하십시오.
누락된 헤더도 허용해야 하는 경우 `relaxed_content_type()`을 사용하십시오. 설정은 값으로
`extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`에 전달합니다.
`JsonExtractorConfig`는 `Clone`과 `Copy`를 파생하므로 요청 간에 설정을 재사용할 수 있습니다.

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### `JsonDeserialize<T>` 구현 {#implementing-jsondeserialize}

Weft는 `Int`, `Float`, `Bool`, `Text`, `List<T>` 및 `Maybe<T>`에 대한 구현을 제공합니다.
애플리케이션 타입의 JSON 표현을 기술하려면 해당 타입에 대해 이 프로토콜을 구현하십시오.
구현은 입력 트리와 오류 보고에 사용되는 경로를 소유합니다. 배열 요소는 `$[2]`와 같은
경로를 부여받습니다.

이 타입은 내장 텍스트 디코더를 사용합니다. JSON 문자열은 그 텍스트를 레이블로 전달합니다.
다른 JSON 형태는 호출자의 경로에서 오류를 반환합니다.

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — 타입이 지정된 거부 {#jsonextracterror-typed-rejection}

`JsonExtractError` 배리언트의 모든 페이로드 필드는 `public`이므로 외부 호출자가
직접 패턴 매칭하여 진단 정보를 검사할 수 있습니다. `JsonExtractError`는
`Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다:

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response`는 각 배리언트를 기본 HTTP 상태가 적용된
`text/plain; charset=utf-8` 응답으로 렌더링합니다:

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity** (요청이 구조적으로는 파싱되었으나 정제 술어를 충족하지 않음)

400과 422의 구분은 중요합니다. 클라이언트는 구조를 수정하여 400을 재시도해야 하지만,
동일한 데이터로 422를 재시도해서는 **안 됩니다**.

## 핸들러 작성 — 전형적인 형태 {#handler-authoring-typical-shape}

핸들러 타입에 `Handler`를 구현하고, `handle` 내부에서 추출기를 실행하며,
모든 거부를 HTTP `Response`로 변환하십시오:

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

`Handler.Error`에 `IntoResponse` 바운드가 있으므로 핸들러는 기본 `WeftError`를 사용하거나
`IntoResponse`를 구현하는 도메인 오류 타입을 정의할 수 있습니다. 라우터와 `Next.from_handler`는
HTTP 경계에서 `into_response()`를 통해 반환된 오류를 변환합니다.

## `ClosureHandler<F>` — 핸들러로서의 임시 클로저 {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

핸들러 본문이 동기식일 때 테스트 및 빠른 프로토타입 작성에 유용합니다.
프로덕션 핸들러는 비동기 본문, 사용자 정의 오류 타입 및 추적 가능성을 위해
명명된 타입에 직접 `Handler`를 구현해야 합니다.

## 주요 프레임워크와의 비교 {#comparison-with-mainstream-frameworks}

| 측면 | 기존 axum 스타일 | Weft |
|---|---|---|
| 추출기 메커니즘 | 튜플 핸들러 구현을 사용하는 `FromRequest` 트레이트 | `FromRequest` 프로토콜(`BodyBytes`, `BodyText`, `Json<T>`) 및 명명된 헬퍼(`path_text`, `path_int`, `query_*`, `extract_json`) |
| 정제 타입 매개변수 | 사용자 정의 뉴타입(newtype) 래퍼 | `PathRefinement<T>`(`refined_path_int`, `refined_path_text`) 및 `JsonExtractError.RefinementViolation` |
| `Json<T>` 타입 지정 오류 | 단일 거부 열거형 | 400 / 413 / 415 / 422 상태 매핑이 구별되는 7개 배리언트 |
| 정제 위반에 대한 422 | 수동 상태 매핑 | `JsonExtractError.into_response()`에 내장됨 |
| 미들웨어 컨티뉴에이션 | 함수 래퍼 / `Next` 구조체 | 단일 소비를 강제하는 아핀(affine) `Next` 타입 |
| 의존성 주입 | 추출기 래퍼(`State<T>`, `Extension<T>`) | Verum 함수의 명시적 `using [...]` 컨텍스트 절 |

## 관련 문서 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [라우터](./router)
- [정제 타입 라우트](./refined_routes)
- [오류 모델](./error)
