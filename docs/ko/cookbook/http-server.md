---
title: HTTP 서버
description: "Weft 라우팅, 컨텍스트 DI, JSON 추출, 우아한 종료, 역압, 미들웨어, TLS를 갖춘 타입 안전 HTTP 서버를 구축합니다."
locale: "ko"
canonicalId: "cookbook/http-server"
canonicalSha256: "ddc87f8dd81d3ebf"
slug: "/ko/docs/cookbook/http-server"
---

# HTTP 서버 {#http-server}

Weft(`core.net.weft`)로 타입 안전 HTTP 서버를 구축합니다: 기수 트리(radix-tree) 라우팅, 컨텍스트로 주입되는 의존성, JSON 요청 추출 및 응답, 우아한 종료(graceful shutdown), 역압(backpressure), 합성 가능한 미들웨어 계층, 그리고 TLS 종단을 지원합니다. [`stdlib/net`](/ko/docs/stdlib/net) 및 [`core.net.weft`](/ko/docs/stdlib/net/weft/overview)를 참고하십시오.

:::caution{title="백엔드 지원 범위"}

공유 원자적 드레인(drain) 플래그는 인터프리터 및 네이티브 수신기 검사에서 다루어집니다. 이것이 서버 생명주기 전체를 보장하지는 않습니다. 요청 처리, 타임아웃, 취소 및 리소스 정리는 선택한 백엔드를 통해 확인해야 하며, 네이티브 가드 정리는 아직 완전하지 않습니다. [Listener](/ko/docs/stdlib/net/weft/listener) 및 [비동기 백엔드 지원 범위](/ko/docs/stdlib/async)를 참고하십시오.

:::

## 빠른 시작 {#quick-start}

실제 TCP 포트를 바인딩하지 않고 `core.net.http.{Request, Response, StatusCode}` 위에서 순수 HTTP 핸들러 함수를 직접 테스트합니다:

```verum
mount core.net.http.{Method, Request, Response, StatusCode};

fn health_handler(req: Request) -> Response {
    let (_, url, _, _, _) = req.into_parts();
    if url == "/health" {
        Response.new(StatusCode.ok())
    } else {
        Response.new(StatusCode.not_found())
    }
}

fn main() {
    let ok_resp = health_handler(Request.new(Method.Get, "/health"));
    assert_eq(ok_resp.status_code(), StatusCode.ok());
    assert(ok_resp.status_code().is_success());

    let miss_resp = health_handler(Request.new(Method.Get, "/missing"));
    assert_eq(miss_resp.status_code(), StatusCode.not_found());
    assert(miss_resp.status_code().is_client_error());
    print(f"http-server ok: {ok_resp.status_code().code()} / {miss_resp.status_code().code()}");
}
```

## 최소 동작 예제 {#minimum-working-example}

Weft의 `Router`와 `WeftApp`은 HTTP/1.1 연결 루프, 요청 파싱, 헤더/본문 마감 시간, 동시성 상한을 담당합니다. 핸들러는 `Handler`를 구현하거나(`ClosureHandler.new`로 클로저를 감쌀 수 있음), `WeftRequest`를 받아 `Result<Response, WeftError>`를 반환합니다:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.router.{Router};

type PingHandler is {};

implement Handler for PingHandler {
    async fn handle(&self, _req: WeftRequest) -> Result<Response, WeftError> {
        Result.Ok(resp_text("pong\n"))
    }
}

async fn serve() -> Result<(), Text> {
    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("OK\n"))))
        .get("/ping", PingHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let server = WeftApp.new(router)
        .with_max_connections(1_000)
        .bind("0.0.0.0:8080")?;

    server.serve().await
}
```

`WeftApp` 대신 사용자 정의 원시 TCP 수락 루프가 필요할 때는 `TcpListener.bind`가 **동기식**(`public fn bind<A: ToSocketAddrs>(addr: A) -> Result<TcpListener, IoError>`)인 반면, `listener.accept_async().await`는 비동기식이라는 점에 유의하십시오:

```verum
mount core.context.standard.{Logger};
mount core.io.{IoError};
mount core.net.addr.{SocketAddr};
mount core.net.tcp.{TcpListener, TcpStream};

async fn raw_accept_loop() -> Result<(), IoError> using [Logger] {
    let listener = TcpListener.bind("0.0.0.0:8080")?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle_raw_connection(stream, peer);
        }
    }
    Result.Ok(())
}
```

`nursery`가 수락 루프를 감싸므로 생성된 모든 연결 태스크가 완료된 뒤에야 `raw_accept_loop`가 반환됩니다. [cookbook/nursery](/ko/docs/cookbook/nursery)를 참고하십시오.

## 라우팅 {#routing}

정적 경로, 타입 지정 경로 매개변수(`:id`), 후행 와일드카드(`*rest`), 중첩 하위 라우터(`.nest`), 폴백(`.fallback`)에는 `core.net.weft.router.Router`를 사용하십시오. `WeftRequest`는 공개 필드(`method`, `path`, `raw_query`, `headers`, `body`, `path_params`, `peer_addr`)와 접근자(`path_param`, `path_param_int`, `query_param`, `header`, `body_bytes`, `body_text`)를 제공합니다:

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Method, Response, StatusCode};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_json, resp_text};

async fn route(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    match (req.method, req.path.as_str()) {
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        (Method.Get, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with(&"/users/") => {
            let raw_id = path.strip_prefix(&"/users/")
                .ok_or(WeftError.BadRequest("missing user id"))?;
            let id: Int = raw_id.parse_int()
                .map_err(|_| WeftError.BadRequest("user id must be an integer"))?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`Router.get("/users/:id", handler)`를 사용하면 라우터가 `req.path_params`를 자동으로 채우므로, 핸들러는 `req.path_param_int(&"id")` 또는 `core.net.weft.handler.path_int(&mut req, &"id")`를 통해 파싱된 정수를 직접 읽을 수 있습니다.

## 태그 리터럴을 사용한 JSON 응답 {#json-responses-with-tagged-literals}

표준 `Database` 컨텍스트는 최소 SQL 표면(`query`, `execute`, `begin`, `commit`, `rollback`, `is_connected`)을 노출합니다. `Database.query`는 `Result<QueryResult, Text>`를 반환하며, 행은 `result.rows`에 들어 있습니다:

```verum
mount core.context.standard.{Database, QueryResult, QueryRow};

fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let result: QueryResult = Database.query(
        "SELECT id, name, email FROM users WHERE id = $1",
        [f"{id}"],
    )?;
    Result.Ok(result.rows.first().map(User.from_row))
}
```

```verum
mount core.context.standard.{Database};
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{WeftError};

async fn handle_get_user(id: Int) -> Result<Response, WeftError>
    using [Database]
{
    let maybe_user = find_user(id).map_err(|msg| WeftError.Internal(msg))?;
    match maybe_user {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""`는 인젝션에 안전한 스플라이싱으로 `${...}`를 보간합니다 — JSON 검증기는 값 위치와 키 위치를 구별합니다. [language/tagged-literals](/ko/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals)를 참고하십시오.

## 요청 파싱 {#request-parsing}

### 쿼리 매개변수 {#query-parameters}

`WeftRequest.query_param(&name)`은 퍼센트 디코딩이 적용된 `Maybe<Text>`를 반환합니다. `Text.parse_int()`는 `Result<Int, ParseError>`를 반환하므로 `.and_then(...)` 내부에서 `.ok()`로 `Maybe<Int>`로 변환하십시오:

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int().ok())
    .unwrap_or(100);
```

### JSON 본문 {#json-body}

`WeftRequest`는 버퍼링된 본문을 직접 보유합니다(`req.body_bytes()` / `req.body_text()`). 크기 상한을 강제한 뒤 `core.encoding.json.decode_bytes`로 원시 바이트를 `JsonValue`로 파싱하거나, `Content-Type` (`415`), 본문 크기(`413`), UTF-8 유효성(`400`), JSON 구문(`400`), `JsonDeserialize<T>` / 정제 조건(`422`)을 순서대로 검사하는 Weft의 5단계 `Json<T>` 추출기(`core.net.weft.json_extractor.extract_json`)를 사용할 수 있습니다:

```verum
mount core.context.standard.{Database};
mount core.encoding.json;
mount core.net.http.{Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_bad_request, resp_json};

async fn handle_create_user(req: WeftRequest) -> Result<Response, WeftError>
    using [Database]
{
    let body = req.body_bytes();
    if body.len() > 64 * 1024 {
        return Result.Ok(resp_bad_request());
    }
    let doc = json.decode_bytes(body)
        .map_err(|e| WeftError.BadRequest(f"{e}"))?;
    let payload = CreateUserRequest.from_json(&doc)
        .map_err(|msg| WeftError.BadRequest(msg))?;
    let user = create_user(&payload)
        .map_err(|msg| WeftError.Internal(msg))?;
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
```

Weft의 타입 지정 추출기를 사용할 때는 페이로드 타입에 대해 `JsonDeserialize<T>`를 구현하고 `extract_json<CreateUserRequest>(&req, JsonExtractorConfig.default().with_max_body_bytes(64 * 1024))`를 호출하십시오 — 모든 `JsonExtractError`는 `.into_response()`를 통해 HTTP 응답으로 바로 변환됩니다.

:::note{title="응답 빌더 및 헤더 헬퍼"}

`core.net.http.Response`는 접근자(`status_code()`, `http_version()`, `headers()`, `body_bytes()`, `body_text()`, `into_body()`) 뒤에 비공개 필드를 감추고 체이닝 가능한 빌더(`Response.new(StatusCode.ok())`, `.status(code)`, `.header(name, value)`, `.with_headers(headers)`, `.body(bytes)`)를 제공합니다.

이름 있는 `StatusCode` 생성자는 `ok()`, `created()`, `no_content()`, `bad_request()`, `unauthorized()`, `forbidden()`, `not_found()`, `internal_server_error()`이며, 임의의 코드는 `StatusCode.new(code)`를 사용합니다.

간결한 응답을 위해 `core.net.weft.response_ext`는 자유 함수 `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`를 내보냅니다. `resp_json(body: Text)`는 이미 직렬화된 JSON 문자열(예: `json.stringify(&value)` 또는 `json#"""..."""` 리터럴)에 대해 `content-type: application/json` 및 `content-length`를 설정합니다.

:::

### 헤더 읽기 {#header-reading}

`Headers.get(&self, name: &Text)`는 대소문자를 구분하지 않고 조회하며 `&Text`를 인자로 받습니다. `req.header(&name)` 또는 `req.headers.get(&name)`을 사용하십시오:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.handler.{WeftRequest};

fn extract_bearer_token(req: &WeftRequest) -> Result<Text, Response> {
    let _ua = req.headers.get(&"user-agent").unwrap_or(&"unknown");
    let raw = match req.headers.get(&"authorization") {
        Maybe.Some(h) => h,
        Maybe.None => return Result.Err(Response.new(StatusCode.unauthorized())),
    };
    match raw.strip_prefix(&"Bearer ") {
        Maybe.Some(token) => Result.Ok(token),
        Maybe.None => Result.Err(Response.new(StatusCode.unauthorized())),
    }
}
```

## 우아한 종료 {#graceful-shutdown}

Linux 및 macOS에서는 수락 루프가 실행되는 동안 서버가 `SIGINT` 또는 `SIGTERM`을 대기할 수 있습니다. `SIGHUP`이 계속 "설정 다시 로드" 의미를 유지해야 한다면 이 두 시그널만 명시적으로 선택하십시오:

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

수락 루프와 함께 `server_stop_signal()`을 실행하십시오. Weft의 `Server<H>`에서는 `server.begin_drain()`을 호출하여 수락을 중단하고 keep-alive 연결에 `Connection: close`를 표시하거나, `server.shutdown()`을 호출하여 연결을 비우고 공유 `CancellationToken`을 취소할 수 있습니다. 사용자 정의 TCP 루프에서는 `core.net.shutdown.GracefulShutdown`(`shutdown.initiate()`, 연결별 `shutdown.track()` 가드, `shutdown.wait_drained(timeout).await`)을 시그널 퓨처와 짝지어 사용하십시오. [시그널 구독 레퍼런스](../stdlib/signal.md)를 참고하십시오.

## 역압 {#backpressure}

Weft에서 `ListenerConfig`는 전역 동시성 제한(`with_max_connections`, 기본값 `10_000`)과 피어 IP별 상한(`with_per_ip_max`, 기본값 `100`)을 모두 강제하며, `ConcurrencyLimitLayer`(`core.net.weft.backpressure`)는 빠른 실패 `503 Service Unavailable` 부하 차단으로 인플라이트 핸들러 호출 수를 제한합니다.

사용자 정의 비동기 수락 루프에서는 `core.async.semaphore.AsyncSemaphore`(스레드 블로킹 방식인 `core.sync.semaphore.Semaphore`의 비동기 대응 타입)를 사용하십시오. `AsyncSemaphore.acquire().await`는 `Result<SemaphorePermit, SemaphoreError>`를 반환합니다:

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.net.tcp.{TcpListener};

async fn bounded_accept(listener: &TcpListener) -> Result<(), Text> {
    let sem = AsyncSemaphore.new(1_000);

    nursery {
        loop {
            let (stream, peer) = listener.accept_async().await.map_err(|e| f"{e}")?;
            let permit = sem.acquire().await.map_err(|e| f"{e}")?;
            spawn {
                let _permit = permit;
                let _ = handle_raw_connection(stream, peer).await;
            };
        }
    }
    Result.Ok(())
}
```

허가(permit)가 1,000개이면 1,001번째 연결은 활성 태스크가 완료되어 `SemaphorePermit`을 드롭할 때까지 TCP 리슨 백로그에서 대기합니다.

## 미들웨어 {#middleware}

Weft는 `ServiceBuilder`(`core.net.weft.service`)로 연결되는 합성 가능한 `Layer<Inner>` 변환기로 미들웨어를 표현합니다. 각 `Layer`는 내부 `Handler`를 감싸 새 `Handler`를 반환합니다:

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};

type BearerAuthLayer is {};

public type BearerAuthHandler<H> is {
    inner: H,
};

implement<H: Handler<Error = WeftError>> Layer<H> for BearerAuthLayer {
    type Wrapped = BearerAuthHandler<H>;

    fn wrap(&self, inner: H) -> BearerAuthHandler<H> {
        BearerAuthHandler { inner: inner }
    }
}

implement<H: Handler<Error = WeftError>> Handler for BearerAuthHandler<H> {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        match req.headers.get(&"authorization") {
            Maybe.Some(h) if validate_token(h) => self.inner.handle(req).await,
            _ => Result.Ok(Response.new(StatusCode.unauthorized())),
        }
    }
}

async fn serve_with_middleware(router: Router) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let app = ServiceBuilder.new(router)
        .layer(&BearerAuthLayer {})
        .layer(&TimeoutLayer.secs(30))
        .layer(&ConcurrencyLimitLayer.new(1_000))
        .layer(&RateLimitLayer.new(5_000, 500))
        .layer(&TracingLayer.named("users-api"))
        .layer(&metrics_layer)
        .build();

    WeftApp.new(app).bind("0.0.0.0:8080")?.serve().await
}
```

컨티뉴에이션(continuation) 스타일 미들웨어 체인을 위해 `core.net.weft.handler`는 `Middleware` 프로토콜(`async fn call(&self, req: WeftRequest, next: Next) -> Response`)과 아핀 `Next` 컨티뉴에이션(`Next.new(...)`, `Next.from_handler(handler)`, `next.call(req).await`)도 정의합니다. 사용자 정의 미들웨어 내부에서 응답을 로깅할 때는 `resp.status_code().code()`로 상태 코드를 읽으십시오.

## TLS {#tls}

`TlsConfig.server()`(`core.net.tls`)로 서버 TLS를 구성하고, `core.io.file.read_to_string_async`(또는 동기 `core.io.file.read_to_string` / `core.io.fs.read_to_string`)로 PEM 자격 증명을 로드한 뒤 `Certificate.from_pem` 및 `PrivateKey.from_pem`으로 파싱합니다:

```verum
mount core.io.file.{read_to_string_async};
mount core.net.tls.{TlsAcceptor, TlsConfig, TlsVersion};
mount core.security.x509.credential.{Certificate, PrivateKey};

async fn build_tls_acceptor() -> Result<(TlsConfig, TlsAcceptor), Text> {
    let cert_pem = read_to_string_async(&"/etc/tls/cert.pem").await.map_err(|e| f"{e}")?;
    let key_pem  = read_to_string_async(&"/etc/tls/key.pem").await.map_err(|e| f"{e}")?;

    let cert = Certificate.from_pem(&cert_pem).map_err(|e| f"{e}")?;
    let key  = PrivateKey.from_pem(&key_pem).map_err(|e| f"{e}")?;

    let tls_config = TlsConfig.server()
        .with_identity(cert, key)
        .with_min_version(TlsVersion.Tls12)
        .with_alpn(["h2", "http/1.1"]);

    let acceptor = TlsAcceptor.from_config(tls_config.clone());
    Result.Ok((tls_config, acceptor))
}
```

표준 Weft 리스너 위에서 HTTPS를 제공하려면 `tls_config`를 Weft의 `server.serve_tls(tls_config).await?`에 직접 전달하고, 사용자 정의 수락 루프에서 `TlsStream`을 얻으려면 `acceptor.accept(stream).await?`를 호출하십시오.

## 테스트 {#tests}

테스트에서는 `WeftRequest` 값을 직접 생성하고, `provide`로 모의 컨텍스트를 주입한 뒤, 공개 접근자(`status_code().code()` 및 `body_bytes()`)를 통해 응답을 검사하십시오:

```verum
mount core.collections.list.{List};
mount core.context.standard.{Database, Logger};
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = WeftRequest.new(Method.Get, "/health", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 200);
        assert_eq(resp.body_bytes(), "OK\n".as_bytes());
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = WeftRequest.new(Method.Get, "/users/999", Maybe.None, Headers.new(), List.new());
        let resp = route(req).await.unwrap();
        assert_eq(resp.status_code().code(), 404);
    }
}
```

## 프로덕션 체크리스트 {#production-checklist}

| 관심사 | 수행할 작업 |
| --- | --- |
| **역압** | `WeftApp.with_max_connections(...)` + `ListenerConfig.with_per_ip_max(...)` + `ConcurrencyLimitLayer`, 또는 사용자 정의 루프에서 `AsyncSemaphore.new(max)`. |
| **읽기 제한** | `ConnectionConfig.max_request_size`, `JsonExtractorConfig.with_max_body_bytes(...)`, 또는 명시적인 `req.body_bytes().len()` 검사. |
| **타임아웃** | `ConnectionConfig` (`header_deadline_ms`, `body_deadline_ms`, `idle_deadline_ms`), `TimeoutLayer`, 그리고 업스트림 I/O 주변의 `core.async.timeout(...)`. |
| **우아한 종료** | `Signal.Int` / `Signal.Term` 수신 → `server.shutdown()` (또는 `GracefulShutdown.shutdown(timeout)`). |
| **TLS** | `server.serve_tls(TlsConfig.server()...)` 또는 `TlsAcceptor.from_config(...)`. |
| **메트릭** | `MetricsLayer` (`WeftMetricsRegistry.render_prometheus()`)로 라우터를 감싸거나 사용자 정의 `Metrics.histogram(...)` / `Metrics.increment(...)` 기록. |
| **트레이싱 및 로깅** | W3C `traceparent` 전파용 `TracingLayer.named("...")` 및 구조화 로그용 `Logger.info(f"...")`. |
| **인증** | 라우팅 앞에 사용자 정의 `Layer<H>` 또는 `SpiffeAuthLayer` 배치. |
| **속도 제한** | `RateLimitLayer` (`core.net.weft.backpressure`) 또는 [cookbook/resilience](/ko/docs/cookbook/resilience)의 `KeyedRateLimiter`. |

## 함께 보기 {#see-also}

- **[`stdlib/net`](/ko/docs/stdlib/net)** — `Request`, `Response`, `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[`core.net.weft`](/ko/docs/stdlib/net/weft/overview)** — `Router`, `WeftApp`, `ServiceBuilder` 및 내장 계층.
- **[HTTP/3 서버](/ko/docs/cookbook/h3-server)** — QUIC 및 HTTP/3 위에서 Weft 애플리케이션 제공.
- **[Nursery](/ko/docs/cookbook/nursery)** — 구조적 종료.
- **[복원력](/ko/docs/cookbook/resilience)** — 재시도, 서킷 브레이커, 키 기반 속도 제한기.
- **[TCP](/ko/docs/cookbook/tcp)** — 기반 소켓 계층.
- **[태그 리터럴](/ko/docs/language/tagged-literals)** — `json#`, `url#`, `d#`.
- **[HTTP 클라이언트](/ko/docs/cookbook/http-client)** — 클라이언트 측 대응 가이드.
- **[tutorials/http-service](/ko/docs/tutorials/http-service)** — 실제 서비스를 단계별로 구축하는 튜토리얼.
