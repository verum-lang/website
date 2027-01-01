---
sidebar_position: 1
title: "Weft — 검증 가능한 서버 프레임워크"
description: "Service / Layer / Handler / Router, 전송 계층, 정제 타입 라우트, 슈퍼바이저 통합, 결정론적 시뮬레이션, WASM 필터 및 SPIFFE 신원."
status: partial
status_detail: "엄브렐러 core-tests/net/weft와 전용 하위 모듈 스위트(adaptive, arena_pool, backpressure, bufpool, connection, dst, error, h3_conversion, h3_priority, handler, health, http3, listener, refined_routes, router, service, spiffe, transport)가 인터프리터에서 통과합니다. 종단 간 네이티브 리스너/종료 서빙과 AOT 동등성은 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/ko/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Weft 서버 프레임워크 {#core-net-weft-weft-server-framework}

Weft(`core/rings.toml`의 **Ring 5 — domain**)는 Verum의 타입 안전 HTTP 서버 및
미들웨어 프레임워크입니다. 조합 가능한 `Service`/`Layer` 파이프라인과 기수 트리(radix-tree)
라우팅을 술어 검사 기반 경로 검증(`refined_routes`), 순수 Verum SPIFFE JWT-SVID 및
X.509-SVID 인증(`spiffe`), 미들웨어에 대한 컴파일러 추론 계산 속성, OTP 스타일
슈퍼비전(`core.runtime.supervisor`), 그리고 너서리 스코프 요청 타임아웃(`core.net.weft.timeout`)을
갖춘 취소 인식 연결별 파이프라인과 결합합니다.

:::caution{title="리스너 및 종료(shutdown) 지원 범위"}
집중 검증된 인터프리터 및 네이티브 대조 항목은 `Shared<AtomicBool>`과
`Shared<AtomicInt>`를 통해 저장된 상태를 보존합니다. 이러한 원자적 검사가
완전한 리스너, 취소 또는 종료 수명 주기를 입증하는 것은 아닙니다.

인터프리터 HTTP 대조 항목은 바이너리 응답, 헤더 마감 시한 및 읽기 전 취소를
다룹니다. 뮤텍스 가드 수명은 아직 불완전하며, 네이티브 취소 전파와 종단 간
서빙에는 별도의 검증이 필요합니다. 아래 API들은 이러한 제한 사항이 적용되는
계약으로 취급하십시오. 자세한 내용은 [비동기 백엔드 지원 범위](/ko/docs/stdlib/async#backend-coverage)와
[가드 수명](/ko/docs/language/async-concurrency#mutex-rwlock)을 참고하십시오.
:::

## Weft 컴포넌트 선택하기 {#choosing-a-weft-component}

| 필요한 기능 | 하위 모듈 | 주요 API |
| --- | --- | --- |
| HTTP 메서드, 경로 매개변수, 중첩 접두사 및 폴백 라우팅 | `core.net.weft.router` | `Router`, `.route()`, `.get()`/`.post()`, `.nest()`, `.fallback()` |
| 컴파일 타임/런타임 정제 규칙에 따른 경로 매개변수 검증 | `core.net.weft.refined_routes` | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int` |
| 타입 지정 핸들러, 추출기 및 응답 페이로드 구성 | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`, `WeftRequest`, `resp_ok`, `resp_text`, `resp_json`, `Json<T>` |
| 미들웨어 계층, 타임아웃 및 부하 차단 합성 | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`, `ServiceBuilder`, `TimeoutLayer`, `LoadShedLayer`, `ConcurrencyLimitLayer`, `AdaptiveConcurrencyLayer` |
| SPIFFE JWT-SVID / X.509-SVID로 워크로드 인증 | `core.net.weft.spiffe` | `SpiffeAuthLayer`, `TrustBundleProvider`, `validate_jwt_svid`, `validate_x509_svid` |
| 활성/준비 프로브 및 원격 측정 노출 | `core.net.weft.{health, tracing, metrics}` | `Readiness`, `health_handlers`, `TracingLayer` |
| 실제 소켓이나 벽시계(wall clock) 없이 결정론적으로 서버 테스트 | `core.net.weft.dst` | `TestClock`, `SeededRng`, `WeftSimulator` |

## 아키텍처 피라미드 {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        Transport + FSM + CancellationToken     |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

슈퍼비전(`S`)은 직교적(orthogonal)입니다. L0(리액터)부터 L6(애플리케이션)까지의
모든 노드는 `fn main()`에 선언된 OTP 트리의 감독 대상 자식(supervised child)이
될 수 있습니다.

## 모듈 맵 {#module-map}

아래의 모든 하위 모듈은(`core.net.http.{Response, StatusCode, Method, Headers, Version}`과
함께) `core.net.weft` 엄브렐러에서 다시 내보내집니다:

### 핵심 요청, 라우팅 및 파이프라인 모듈 {#core-request-routing-pipeline-modules}

| 하위 모듈 | 전용 문서 | 주요 타입 및 함수 |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`, 아핀 `Permit`, `ready()`, `Layer<Inner>`, `ServiceBuilder<S>`, `Identity` |
| `core.net.weft.error` | [오류 모델](./error) | `IntoResponse`, `WeftError`, `WeftErrorCategory`, `ExtractRejection` |
| `core.net.weft.handler` | [핸들러 및 추출기](./handler) | `WeftRequest`, `Handler`, `Middleware`, 아핀 `Next`, `catch_panic`, `FromRequest`, `PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`, `ClosureHandler` |
| `core.net.weft.router` | [라우터](./router) | 기수 트리 `Router`: `route()`, `get()`/`post()`/`put()`/`delete()`/`patch()`, `nest()`, `fallback()`, `match_request()` |
| `core.net.weft.refined_routes` | [정제 라우트](./refined_routes) | `PathRefinement<T>`, `int_between`, `text_one_of`, `slug`, `refined_path_int`, `refined_path_text` |
| `core.net.weft.transport` | [전송 계층](./transport) | `WeftTransport`, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, 구체 `TcpStream` 구현 |
| `core.net.weft.connection` | [연결](./connection) | `ConnectionConfig`, `ConnError`, HTTP/1.1 keep-alive / 청크 파이프라인 (`serve_http1`) |
| `core.net.weft.listener` | [리스너](./listener) | `ListenerConfig`, `ConnectionRunner`, `PlainHttp1Runner`, `accept_loop`, `Server<H>` |
| `core.net.weft.backpressure` | [역압력 제어](./backpressure) | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer` |
| `core.net.weft.adaptive` | [역압력 제어](./backpressure) | `AdaptiveConcurrencyLayer` (Vegas 알고리즘) |
| `core.net.weft.spiffe` | [SPIFFE 신원](./spiffe) | `Principal`, `SpiffeAuthLayer<P>`, `TrustBundleProvider`, `AuthMode`, `AuthRejection`, `validate_jwt_svid`, `validate_jwt_svid_at`, `validate_x509_svid`, `validate_x509_svid_at` |
| `core.net.weft.dst` | [시뮬레이션 테스팅](./dst) | `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `SimConfig`, `WeftSimulator` |

### 애플리케이션, 프로토콜, 원격 측정 및 리소스 모듈 {#application-protocol-telemetry-resource-modules}

| 하위 모듈 | 역할 | 주요 공개 API |
| --- | --- | --- |
| `core.net.weft.app` | 감독 대상 앱 빌더 | `WeftApp.new(handler)`, `with_max_connections`, `with_connection_config`, `bind(addr)`, `child_spec(name)` |
| `core.net.weft.response_ext` | 응답 빌더 | `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes` |
| `core.net.weft.json_extractor` | 타입 지정 JSON 추출 | `Json<T>`, `JsonExtractorConfig`, `JsonDeserialize<T>`, `JsonExtractError`, `extract_json` |
| `core.net.weft.timeout` | 요청 마감 시한 | `TimeoutLayer.{ms, secs, new}`, `TimeoutHandler<H>` |
| `core.net.weft.tls` | TLS 1.3 서빙 | `core.net.tls` 기반 `TlsTransport`, `TlsHttp1Runner`, `Server<H>.serve_tls(cfg)` |
| `core.net.weft.http2` | HTTP/2 평문 / 프레이밍 | `Http2Limits` (Rapid-Reset 상한), `Http2cRunner<H>`, `Server<H>.serve_h2c(limits)` (prior-knowledge h2c 스캐폴드; 현재 `501` 응답) |
| `core.net.weft.http3` / `h3` | HTTP/3 및 QUIC 서빙 | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, `WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`, `h3_conversion`, `h3_priority` (`PrioritySlot`) |
| `core.net.weft.zero_rtt_gate` | 0-RTT 재전송 방어 | `ZeroRttGateLayer` (기본값 `ZeroRttPolicy.SafeMethodsOnly`: 안전한 메서드는 허용하고 비안전 조기 데이터 요청은 HTTP 425로 거부; `RejectAll`은 모두 거부) |
| `core.net.weft.websocket` | WebSocket 서버 | RFC 6455 핸드셰이크, 연속 프레임 재조립, 자동 PONG, Close 에코, `WsServer<H>`, `WsHandler`, `WsSession` |
| `core.net.weft.rpc` | Connect / gRPC 호환 RPC | HTTP 매핑을 갖춘 17개 상태 코드, `Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | 활성(Liveness) 및 준비(Readiness) 프로브 | `Readiness`, `ReadinessCheck`, `ReadinessFlag`, `LivenessHandler`, `ReadinessHandler`, `health_handlers(readiness)` |
| `core.net.weft.tracing` | 분산 추적 | W3C Trace Context 전파, `TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | 메트릭 및 OTLP 내보내기 | Prometheus 텍스트 레지스트리, 표준 RPS / 지연 시간 / 연결 메트릭, OTLP/HTTP+JSON 푸시 내보내기 |
| `core.net.weft.arena_pool` | 요청별 아레나 임대 | 드롭 시 초기화되고 CBGR 세대를 전진시키는 RAII `ArenaLease`를 반환하는 `ArenaPool.acquire()` |
| `core.net.weft.bufpool` | 고정 슬롯 바이트 슬랩 | `BufferPool`, 아핀 `BufferHandle`, `build_iovecs()`, 선택적 Linux `io_uring` 고정 버퍼 등록 |
| `core.net.weft.io_uring_accept` | 수락 전략 선택 | `IoUringAcceptConfig`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy` |
| `core.net.weft.wasm_filter` | WebAssembly 필터 훅 | `WasmFilter.load_from_bytes`는 헤더 길이와 Wasm 매직 넘버를 검증하고 요청을 전달합니다. 모듈 실행 및 리소스 제한은 아직 사용할 수 없습니다 |

역방향 프록시 복원력 프리미티브(`UpstreamPool`, `ActiveHealthChecker`, `LbPool`,
`CircuitBreakerLayer`, `RetryLayer`, `RateLimiter`)는 [`core.net.proxy`](/ko/docs/stdlib/proxy)를
참고하십시오.

## 활성 및 준비 상태 프로브 (`core.net.weft.health`) {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)`는 활성(liveness) 핸들러와 준비(readiness) 핸들러를
반환합니다. 활성 프로브는 본문 `ok`와 함께 HTTP 200을 반환합니다. 준비 프로브는
등록된 모든 `ReadinessCheck`(`is_ready()`, `name()`)가 통과하고 바인딩된 모든
종료 토큰이 활성 상태일 때 HTTP 200을 반환하며, 그렇지 않으면 등록 순서대로 각
검사의 이름과 상태를 담아 HTTP 503을 반환합니다(종료 중에는 `draining=true` 접두사 포함).

`readiness.add(check)`는 의존성을 등록합니다(일시 중단된 프로브가 등록을 차단하지
않도록 검사를 폴링하기 전에 뮤텍스를 해제합니다). `clone_handle()`은 상태를 공유하며,
`bind_to_shutdown(&token)`은 즉시 `token` 관찰을 시작합니다.

## 빠른 시작 {#quick-start}

실제 포트를 바인딩하지 않고 프로세스 내에서 타입 지정 응답, 정제 경로 검증기 및 미들웨어 계층을 구성합니다:

```verum
mount core.net.weft.{
    StatusCode, resp_ok, resp_text, resp_json,
    TimeoutLayer, LoadShedLayer,
    int_between, text_one_of,
};

fn main() {
    let ok = resp_ok();
    let txt = resp_text("hello weft".clone());
    let json = resp_json("{\"status\":\"ready\"}".clone());
    assert(ok.is_success());
    assert_eq(txt.status_code(), StatusCode.ok());
    assert_eq(json.status_code().code(), 200);

    let ver_rule = text_one_of("version", ["v1", "v2"]);
    let id_rule = int_between("id", 1, 1_000_000);
    let _timeout = TimeoutLayer.ms(5_000);
    let _shed = LoadShedLayer.with_retry_after(5);
    let _ = (ver_rule, id_rule);
}
```

## Hello world {#hello-world}

```verum
// verum.toml에서 `[runtime] async_scheduler = "work_stealing"`을 설정하십시오.
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, Handler, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

type HelloHandler is ();
implement Handler for HelloHandler {
    type Error = StatusCode;
    async fn handle(&self, _req: WeftRequest) -> Result<Response, StatusCode> {
        Result.Ok(resp_ok())
    }
}

type EchoNameHandler is ();
implement Handler for EchoNameHandler {
    type Error = StatusCode;
    async fn handle(&self, req: WeftRequest) -> Result<Response, StatusCode> {
        match req.path_param(&"name") {
            Maybe.Some(name) => Result.Ok(resp_text(f"Hello, {name}!")),
            Maybe.None       => Result.Ok(resp_text("no name")),
        }
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, HelloHandler)
        .route("/hello/:name", Method.Get, EchoNameHandler);

    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        print(f"server stopped: {e}");
    }
}
```

:::note{title="Weft에서 HTTP 응답 구성하기"}
`core.net.weft`는 `core.net.http.{Response, StatusCode, Method, Headers, Version}`을 다시 내보냅니다. `Response.new(status)`에 `.status(...)` / `.body(...)` / `.header(...)`를 조합하거나, `core.net.weft.response_ext`의 자유 함수(`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`)로 응답을 생성하십시오. `Response` 자체에는 `Response.ok(...)`나 `Response.text(...)` 같은 정적 생성자가 없습니다(`core.net.h3.request.H3Response`와 혼동하지 마십시오).
:::

## DI, 검증 및 미들웨어를 갖춘 REST API {#rest-api-with-di-validation-and-middleware}

`.wrap(...)`으로 `Router`를 감싸 `Layer` 구현을 합성하십시오(또는 `.layer`가 `&L`을 참조로 받는 `ServiceBuilder.new(router).layer(&layer).build()`를 사용하십시오):

```verum
// verum.toml에서 `[runtime] async_scheduler = "work_stealing"`을 설정하십시오.
mount core.net.weft.*;
mount core.context.standard.Config;
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

type ApiError is
    | NotFound
    | Validation(Text)
    | Internal(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

type GetUserHandler is ();

implement Handler for GetUserHandler {
    type Error = ApiError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, ApiError> {
        let raw_id = match req.path_param_int(&"id") {
            Maybe.Some(n) if n >= 1 => n,
            _ => return Result.Err(ApiError.Validation("id must be >= 1")),
        };
        let id: UserId = raw_id;
        // 응답 JSON은 `resp_json(...)`으로 직렬화합니다(`Json<T>`는
        // 응답 래퍼가 아니라 `FromRequest` 입력 추출기입니다).
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// `serve_api().await`를 호출하기 전에 애플리케이션 루트에서
// `Config`를 제공하십시오(예: `provide Config = ...;`).
async fn serve_api() -> Result<(), Text> using [Config] {
    let pg_cfg = PgConfig.new(
        Config.get_or("db.host", "localhost"),
        5432,
        Config.get_or("db.user", "app"),
        Config.get_or("db.password", ""),
        Config.get_or("db.name", "app"),
    );
    let _db = match PgAdapter.connect(&pg_cfg) {
        Result.Ok(conn) => conn,
        Result.Err(e)   => return Result.Err(f"postgres connect failed: {e}"),
    };

    let router = Router.new()
        .route("/users/:id", Method.Get, GetUserHandler);

    let tracing = TracingLayer.new();
    let timeout = TimeoutLayer.ms(5_000);
    let shed = LoadShedLayer.with_retry_after(5);
    let app = shed.wrap(timeout.wrap(tracing.wrap(router)));

    match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    }
}
```

## 다섯 가지 핵심 차별화 기능 {#five-distinguishing-capabilities}

### 1. 정제 타입 경로 검증 {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes`는 `PathRefinement<T>` 규칙(`int_between`,
`text_one_of`, `slug` 또는 사용자 정의 술어)을 `refined_path_int` 및
`refined_path_text`와 짝지어 사용합니다:

```verum
mount core.net.weft.{
    WeftRequest, Response, ExtractRejection,
    text_one_of, int_between, refined_path_text, refined_path_int,
};

type ValidApiVersion is Text where |s| { s == "v1" || s == "v2" || s == "v3" };
type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(req: WeftRequest) -> Result<Response, ExtractRejection> {
    let ver_rule = text_one_of("version", ["v1", "v2", "v3"]);
    let id_rule  = int_between("id", 1, 1_000_000_000);
    let version: ValidApiVersion = refined_path_text(&req, &ver_rule)?;
    let id: UserId               = refined_path_int(&req, &id_rule)?;
    serve_user(version, id).await
}
```

### 2. 계산 속성 검사 미들웨어 {#2-property-checked-middleware}

계산 속성(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`)은
컴파일러가 추론합니다. `TracingLayer.wrap`과 같은 미들웨어 합성 로직은 `Pure`로
유지됩니다 — `wrap` 내부에서 숨겨진 I/O를 수행하면 계산 속성 집합이 확장되어
컴파일 타임에 포착됩니다.

### 3. 요청 아레나 임대 및 고정 버퍼 풀 {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**: `ArenaPool.acquire()`는 임대 수명 동안 `arena_mut()`로
  아레나를 대여하는 `ArenaLease`를 반환합니다. 임대를 드롭하면 사용된 바이트가
  초기화되고, CBGR 세대가 전진하며, 가용 목록으로 반환됩니다(또는 용량을
  초과한 버스트 아레나는 해제됩니다).
- **`BufferPool`**: 0으로 초기화된 고정 바이트 슬랩(양의 슬롯 개수, 각 슬롯
  ≥ 4096바이트)을 소유하며 아핀 `BufferHandle` 임대를 제공합니다(고갈 시
  `acquire()`는 `Maybe.None`을 반환하고, 드롭 시 슬롯을 반환). `handle.slot()`은
  바이트 오프셋과 길이를 보고하고, `handle.write_at(data)`는 슬롯에 복사하며,
  `build_iovecs()`는 고정 버퍼 I/O를 위해 오름차순 오프셋 순서로 디스크립터를 반환합니다.

### 4. 루트 아키텍처로서의 슈퍼비전 트리 {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor`는 타입이 지정된 `ChildSpec` 정의와 함께 OTP 전략
(`OneForOne`, `OneForAll`, `RestForOne`)을 제공하여, 워커 루프 주변의
임시방편적 패닉 복구(`JoinError.Panicked`)를 피할 수 있게 합니다.

### 5. 취소 범위가 지정된 연결 및 너서리 스코프 타임아웃 {#5-nursery-scoped-connections}

수락된 연결은 모든 읽기 마감 시한에 걸쳐 리스너의 `CancellationToken`과 드레인
플래그를 공유하는 생성된 연결별 태스크에서 실행되며, 요청별
`TimeoutLayer`(`core.net.weft.timeout`)는 요청 마감 시한이 자식 태스크를
깔끔하게 중단할 수 있도록 `core.async.nursery` 스코프 내부에서 핸들러를
실행합니다.

## 성능 목표 {#performance-targets}

| 워크로드 | 목표 |
| --- | --- |
| 평문 RPS (1코어, 1연결) | >= 180k RPS |
| 평문 RPS (56코어, 5000연결) | >= 20 M RPS |
| 에코 TCP 지연 시간 p50 / p99 | <= 20 µs / <= 80 µs |
| TLS 1.3 핸드셰이크 (콜드) | <= 2.5 ms |
| TLS 1.3 재개 (0-RTT) | <= 500 µs |
| HTTP/2 멀티플렉스 (1000 스트림) | >= 1.5 M req/s |
| WebSocket 팬아웃 (10만 구독자, 초당 1메시지) | <= 50 ms p99 종단 간 |
| 유휴 연결당 메모리 | <= 8 KB |
| 초당 100만 요청 하에서의 우아한 재시작 | 드롭 0건 |

## 적합성 상태 {#conformance-status}

Weft 엄브렐러 스위트와 11개 하위 모듈별 스위트는 [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)
하위에서 추적됩니다(**partial** — 인터프리터 적합성 테스트가 엄브렐러 및 하위 모듈별 스위트 전반에서 통과하며, 종단 간 네이티브 서빙과 AOT 동등성은 별도의 검증이 필요합니다). 백엔드별 및 프로토콜별 제한 사항은
[네트워킹 검증 가이드](/ko/docs/verification/networking)를 참고하십시오.

## Tier-0 인터프리터 네트워킹 참고 사항 {#tier-0-interpreter-networking-note}

인터프리터는 단순한 Tier-0 스크립트를 위해 가상 fd 레지스트리 내 OS 소켓으로
뒷받침되는 `__tcp_*_raw` 및 `__udp_*_raw` 인트린직을 노출합니다. `core.net.tcp`와
비동기 I/O 엔진을 거치는 전체 Weft 스택은 AOT 컴파일을 대상으로 하며,
`syscall_raw`를 통한 Tier-0 시스템 콜 에뮬레이션(`accept4`/`read`/`write`)은
사용할 수 없습니다.

## 함께 보기 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [핸들러 및 FromRequest 추출기](./handler)
- [라우터](./router)
- [경로 매개변수 검증](./refined_routes)
- [역압력 제어 및 부하 차단](./backpressure)
- [`core.net.proxy`](/ko/docs/stdlib/proxy)
- [`core.net.quic`](/ko/docs/stdlib/net/quic/), [`core.net.tls13`](/ko/docs/stdlib/net/tls/), [`core.net.http2`](/ko/docs/stdlib/http2), [`core.net.http3`](/ko/docs/stdlib/net/http3/)
