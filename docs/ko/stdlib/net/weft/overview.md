---
sidebar_position: 1
title: "Weft — 검증 가능한 서버 프레임워크"
description: "Service / Layer / Handler / Router, 전송 계층, 정제 타입 라우트, 슈퍼바이저 통합, 결정적 시뮬레이션, WASM 필터, SPIFFE 신원. Verum 서버 프레임워크."
locale: "ko"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/ko/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft(직조 시 날실(warp)을 엮어 직물을 만드는 씨실(*weft*)에서 유래)는 Verum 서버 프레임워크입니다. 조합 가능한 서비스 레이어 및 라우팅을 정제 타입 라우트, 미들웨어에 대한 계산 속성 검사, 의존 타입 프로토콜 상태 머신, OTP 스타일 슈퍼비전, 구조적 동시성 연결 너서리(nursery)와 결합합니다.

:::caution{title="리스너 및 종료(shutdown) 지원 범위"}

집중 검증된 인터프리터 및 네이티브 제어 항목은 `Shared<AtomicBool>`과 `Shared<AtomicInt>`를 통해 저장된 값을 보존합니다. 이러한 원자적 검사가 완전한 리스너, 취소 또는 종료 수명 주기를 보장하는 것은 아닙니다.

인터프리터 HTTP 제어 항목은 바이너리 응답, 헤더 마감 시간 및 읽기 전 취소를 다룹니다. 뮤텍스 가드 수명은 아직 불완전하며, 네이티브 취소 전파와 종단 간(end-to-end) 서빙에는 별도의 검증이 필요합니다. 아래 API들은 이러한 한계가 적용되는 계약으로 간주하시기 바랍니다. 자세한 내용은 [비동기 백엔드 지원 범위](/ko/docs/stdlib/async#backend-coverage)와 [가드 수명](/ko/docs/language/async-concurrency#mutex-rwlock)을 참고하십시오.
:::

이 페이지는 프레임워크의 탐색용 레퍼런스입니다. 각 섹션은 기능 영역을 이를 구현하는 `core/net/weft/*.vr` 모듈에 매핑합니다.

## 아키텍처 피라미드 {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       user code: handlers, DI, business     |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + extractors|
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        nursery wrapping Transport + FSM      |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       supervisor-tree wraps L0..L5          |
+-------------------------------------------------------------+
```

계층 `S`는 또 하나의 수직 계층이 아니라 직교 축입니다. L0(리액터)부터 L6(비즈니스)까지의 모든 노드는 OTP 트리의 슈퍼비전 대상 자식(supervised child)이 될 수 있습니다. 이 트리는 루트 `fn main()`에서 선언적으로 기술되며 컴파일 타임에 타입으로 검증됩니다.

## 모듈 맵 {#module-map}

| 모듈 | 파일 | 용도 |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + `Identity` 레이어. |
| `error` | `core/net/weft/error.vr` | `IntoResponse` 프로토콜, `WeftError` 분류 체계, `WeftErrorCategory`, `ExtractRejection`. |
| `response_ext` | `core/net/weft/response_ext.vr` | 자유 함수 응답 빌더: `resp_status`, `resp_ok`, `resp_text`, `resp_json`, `resp_not_found`, `resp_bad_request`, `resp_internal_error`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`. |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`, `Handler` 프로토콜, 추출기(`PathParam<T>`, `QueryParam<T>`, `BodyBytes`, `BodyText`), `ClosureHandler`. |
| `json_extractor` | `core/net/weft/json_extractor.vr` | 5단계 게이트(content-type / 크기 상한 / UTF-8 / 파싱 / 구체화)를 갖춘 `Json<T>` 추출기 및 `JsonDeserialize<T>` 프로토콜. |
| `router` | `core/net/weft/router.vr` | 기수 트리(radix-tree) 라우터: `route()`, `get()`, `post()`, `put()`, `delete()`, `patch()`, `nest()`, `fallback()`. |
| `transport` | `core/net/weft/transport.vr` | `WeftTransport` 바이트 양방향 프로토콜, `WeftReadError`, `WeftReadFuture<T>`, `read_until`, 그리고 `TcpStream` 일괄 구현. |
| `connection` | `core/net/weft/connection.vr` | 연결별 HTTP/1.1 파이프라인(keep-alive, 청크 입력, 마감 시간, 드레인, `serve_http1`). |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` 및 accept 루프, `ConnectionRunner` 프로토콜, `PlainHttp1Runner`, `SO_REUSEPORT`, 2단계 종료. |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`, `IoUringAcceptStrategy`, `BlockingAcceptStrategy`, `MultiShotAcceptStrategy`, `select_accept_strategy`. |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)` 및 슈퍼바이저 통합을 위한 `child_spec()`. |
| `tls` | `core/net/weft/tls.vr` | `core.net.tls`를 재사용하는 `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`. |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits`(Rapid-Reset 엄격한 기본값), `Http2cRunner`, `Server.serve_h2c()`. |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`, `Http3WeftServer<H>`, `emit_streaming_response`, 양자 내성 하이브리드 TLS 기본값. |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`, `WarpH3Server<H>`, `WarpRequestHandler<H>` — `core.net.h3.server` 위의 HTTP/3 서버 어댑터. |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | 전송 계층 독립적 HTTP/3 변환 헬퍼(`h3_to_weft_request`, `weft_to_h3_response`, `error_to_h3_response`). |
| `h3_priority` | `core/net/weft/h3_priority.vr` | RFC 9218 확장 가능 우선순위(Extensible Priorities) — 긴급도 0..7 + 증분 플래그(`PrioritySlot`, `extract`, `header_is_valid`). |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer`는 초기 데이터(early data)로 표시된 요청에 정책을 적용합니다. 거부된 요청은 기본적으로 HTTP 425를 받습니다. 전달된 요청은 내부 핸들러의 오류 타입을 유지합니다. |
| `websocket` | `core/net/weft/websocket.vr` | RFC 6455 전체 핸드셰이크, CONT 재조립, 자동 PONG, Close-echo, `WsServer<H>`. |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC(gRPC와 와이어 호환) — 17개 상태 코드, HTTP 매핑 및 `rpc_unary()`. |
| `arena_pool` | `core/net/weft/arena_pool.vr` | 드롭 시 RAII 리셋을 수행하는 요청별 아레나 임대(lease); CBGR(권한 기반 세대 참조) 기반 O(1) 세대 무효화. |
| `bufpool` | `core/net/weft/bufpool.vr` | Linux의 `register_with_iouring` / `unregister_iouring` 지원 및 기타 대상의 일반 풀 슬롯을 제공하는 고정 슬롯 바이트 버퍼 풀(`BufferPool`, 아핀 `BufferHandle`). |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`, `RateLimitLayer`, `LoadShedLayer`, `CoDelLayer`(체류 시간 기반 수락 제어), 테넌트 공정 `WfqLayer`. |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` — Vegas 알고리즘 포팅. |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` 요청별 마감 시간 전파. |
| `tracing` | `core/net/weft/tracing.vr` | W3C Trace Context 전파, `TracingLayer`. |
| `metrics` | `core/net/weft/metrics.vr` | Prometheus 텍스트 레지스트리, 표준 RPS / 지연 시간 히스토그램 / 연결 수 메트릭. |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | OTLP/gRPC + OTLP/HTTP+JSON 푸시 내보내기, 테일 기반 샘플링 훅, exemplar 첨부. |
| `health` | `core/net/weft/health.vr` | 활성 상태(liveness), 등록된 준비 상태(readiness) 검사 및 종료 토큰. |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>`, 팩토리(`int_between`, `text_one_of`, `slug`) 및 추출기(`refined_path_int`, `refined_path_text`). |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`, `SpiffeAuthLayer<P>`(JWT / mTLS), `TrustBundleProvider`. |
| `dst` | `core/net/weft/dst.vr` | 결정적 시뮬레이션 테스트(DST) 기본 요소 — `TestClock`, `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`. |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes`는 최소 헤더 길이와 Wasm 매직 넘버를 검사합니다. 이 레이어는 호출 횟수를 세고 오류 타입을 유지한 채 각 요청을 내부 핸들러로 전달합니다. 모듈 실행 및 리소스 제한 강제는 제공되지 않습니다. |

**합계:** `core/net/weft/mod.vr`가 다시 내보내는 33개 weft 하위 모듈과 L7 리버스 프록시 키트인 `core/net/proxy/`(아래 참조).

## 활성 상태(liveness) 및 준비 상태(readiness) {#liveness-and-readiness}

`health_handlers(readiness)`는 활성 상태 핸들러와 준비 상태 핸들러를 생성합니다. 활성 상태는 `ok`와 함께 HTTP 200을 반환합니다. 준비 상태는 등록된 모든 검사가 성공하고 바인딩된 모든 취소 토큰이 활성 상태일 때 200을 반환합니다. 검사가 실패하거나 종료가 시작되면 503을 반환합니다.

`readiness.add(check)`로 의존성을 등록합니다. 검사 항목은 `ReadinessCheck`를 구현하며, 현재 상태를 반환하는 `is_ready()`와 진단용 `name()`을 제공합니다. 준비 상태 응답은 각 검사를 한 번씩 샘플링합니다. 텍스트 본문에는 등록 순서대로 각 검사의 이름과 결과가 나열됩니다. 프로브 도중에 추가된 검사는 다음 프로브부터 참여합니다. 레지스트리는 검사를 호출하기 전에 뮤텍스를 해제하므로, 일시 중단된 애플리케이션 검사와 새 등록이 공존할 수 있습니다.

`clone_handle()`은 등록 항목과 종료 상태를 공유합니다. `bind_to_shutdown(&token)`은 해당 토큰이 이미 취소된 경우를 포함하여 즉시 관찰을 시작합니다. 드레이닝(draining) 응답은 `draining=true`로 시작합니다. 등록된 구현체는 등록 함수가 반환된 후에도 필요한 데이터를 직접 소유해야 합니다.

## `core.net.proxy` — L7 리버스 프록시 키트 {#core-net-proxy-l7-reverse-proxy-kit}

| 파일 | 용도 |
|---|---|
| `core/net/proxy/upstream_pool.vr` | 회수(retire) 정책이 있는 연결 재사용 풀. |
| `core/net/proxy/health_check.vr` | `HEAD /healthz`를 통한 능동 및 수동 프로빙. |
| `core/net/proxy/loadbalancer.vr` | 라운드 로빈 / 랜덤 / 가중치 최소 연결(Weighted Least-Conn). |
| `core/net/proxy/circuit_breaker.vr` | 3상태 Hystrix 스타일 서킷 브레이커. |
| `core/net/proxy/retry.vr` | 예산(budget) 기반 제한 재시도. |
| `core/net/proxy/rate_limit.vr` | 테넌트 인식 토큰 버킷. |

## 20줄로 작성하는 Hello world {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()`와 `resp_text(...)`는 `core.net.weft.response_ext`에 있으며
    // `Response.new(StatusCode.ok())`를 감쌉니다.
    resp_ok()
}

// 경로 매개변수는 `WeftRequest`(`path_param`, `path_param_int`, `query_param`)에서
// 읽거나 `core.net.weft.handler`의 헬퍼 추출기(`path_text`, `path_int`)로 읽습니다.
async fn echo_name(req: WeftRequest) -> Response {
    match req.path_param(&"name") {
        Maybe.Some(name) => resp_text(f"Hello, {name}!"),
        Maybe.None       => resp_text("no name"),
    }
}

async fn main() {
    let app = Router.new()
        .route("/", Method.Get, hello)
        .route("/hello/:name", Method.Get, echo_name);

    // `bind`는 `Result<Server<H>, Text>`를 반환하므로 `serve` 호출 전에 언래핑해야 합니다.
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="weft 핸들러가 반환하는 `Response` 타입"}

`core/net/weft/mod.vr`은 `core.net.http`를 다시 내보냅니다:

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

응답은 `core.net.http.Response` 빌더 메서드(`Response.new(status)`, `.status(code)`, `.body(bytes)`, `StatusCode.ok()`와 함께 사용하는 `.header(name, value)`) 또는 `core.net.weft.response_ext`의 자유 함수(`resp_ok()`, `resp_text(body)`, `resp_json(body)`, `resp_status(status)`, `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`)로 생성합니다. `Response` 자체에는 `Response.ok(...)`나 `Response.text(...)` 같은 정적 생성자가 없습니다. `core.net.h3.request`의 `H3Response.ok(body)`는 `List<Byte>`를 받는 별도의 HTTP/3 응답 타입이므로 혼동하지 마십시오.
:::

## DI, 검증, 오류 처리를 갖춘 REST API {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig`는 `SupervisorHandle.root`의 매개변수 타입입니다.
// `core.runtime.supervisor`에서 마운트하십시오.
mount core.runtime.supervisor.{SupervisorConfig};
mount core.database.postgres.{PgAdapter, PgConfig};

type UserId is Int where |n| { n >= 1 };

context Database {
    async fn find(id: UserId) -> Maybe<User>;
    async fn save(user: User) -> Result<UserId, DbError>;
}

type ApiError is
    | NotFound | Validation(Text) | Internal(Text) | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound      => resp_not_found(),
            // `resp_bad_request()`는 인수를 받지 않으므로 `resp_with_body_text`로
            // 본문을 첨부하십시오.
            ApiError.Validation(m) => resp_with_body_text(resp_bad_request(), m),
            _                      => resp_internal_error(),
        }
    }
}

async fn get_user(req: WeftRequest)
    -> Result<Json<User>, ApiError>
    using [Database]
{
    let raw_id = match req.path_param_int(&"id") {
        Maybe.Some(n) if n >= 1 => n,
        _ => return Result.Err(ApiError.Validation("id must be >= 1")),
    };
    let id: UserId = raw_id;
    let user = find_user(id)
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    match user {
        Maybe.Some(u) => Result.Ok(Json { inner: u }),
        Maybe.None    => Result.Err(ApiError.NotFound),
    }
}

async fn main() using [Config] {
    // `layer`는 `Router`가 아니라 `ServiceBuilder`에 속합니다. 라우터가
    // 가장 안쪽 서비스이며 빌더가 이를 감쌉니다.
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle`은 구체 슈퍼바이저 핸들입니다(`root`는 트리 최상단,
    // `new`는 하위 트리용).
    let root = SupervisorHandle.root(SupervisorConfig.one_for_one("api"));

    root.supervise(
        || PgAdapter.connect(&PgConfig.new(
               Config.get_or("db.host", "localhost"),
               5432,
               Config.get_or("db.user", "app"),
               Config.get_or("db.password", ""),
               Config.get_or("db.name", "app"),
           )),
        ChildSpec.permanent("db"),
    ).await?;
    root.supervise(
        || {
            let server = WeftApp.new(app).bind("0.0.0.0:8080")?;
            server.serve()
        },
        ChildSpec.permanent("http"),
    ).await?;

    root.shutdown().await
}
```

## 다섯 가지 핵심 차별화 역량 {#five-distinguishing-capabilities}

다음 다섯 가지 아키텍처 기둥이 하나의 서버 프레임워크 안에 결합되어 있습니다:

### 1. 정제 타입 라우트 {#1-refinement-typed-routes}

`core.net.weft.refined_routes`는 `PathRefinement<T>`, 팩토리 생성자(`int_between`, `text_one_of`, `slug`), 그리고 검사된 추출기(`refined_path_int`, `refined_path_text`)를 통해 URL 캡처 추출을 Verum의 정제 타입과 연결합니다:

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
    // 한 번 추출되고 나면 `ValidApiVersion`과 `UserId`에 의존하는 하위 코드는
    // 정제 술어를 정적으로 충족합니다.
    serve_user(version, id).await
}
```

### 2. 이펙트 타입 미들웨어 {#2-effect-typed-middleware}

계산 속성(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Spawns`, `FFI`)은 컴파일러가 추론합니다. `TracingLayer`는 합성 로직에서 반드시 `Pure`여야 합니다. `wrap` 내부에서 몰래 DB 호출을 수행하면 계산 속성 집합으로 누출되어 컴파일 타임에 거부됩니다.

### 3. 요청 아레나 임대 {#3-request-arena-leases}

`ArenaPool.acquire()`는 `ArenaLease`를 반환합니다. 풀의 복제본(clone)은 동일한 프리 리스트와 카운터를 공유합니다. 임대 객체는 해당 아레나를 소유하며, `arena_mut()`는 해당 임대의 수명 동안 이를 대여합니다.

임대 객체를 드롭하면 사용된 공간이 초기화되고 세대(generation)가 증가합니다. 프리 리스트에 여유가 있으면 다음 요청이 해당 아레나를 재사용할 수 있습니다. 리스트가 비어 있을 때 획득을 시도하면 새 아레나가 생성되고 `bursts_total()`이 증가합니다. 풀은 임대 객체가 반환될 때 초과 아레나를 파괴합니다.

#### 고정 버퍼 임대 {#fixed-buffer-leases}

`BufferPool`은 0으로 초기화된 단일 고정 바이트 할당을 소유합니다. 구성된 슬롯 수는 양수여야 하고, 각 슬롯은 최소 4096바이트를 보유해야 하며, 전체 크기는 `Int` 범위 안에 들어가야 합니다. 모든 슬롯이 임대되면 `acquire()`는 `Maybe.None`을 반환합니다. 핸들을 드롭하면 해당 슬롯이 다시 사용 가능해집니다.

풀은 획득된 각 슬롯마다 하나의 아핀(affine) `BufferHandle`을 발급합니다. 핸들을 다른 바인딩에 할당하면 임대권이 이전됩니다. 슬롯을 검사하거나 쓰려면 핸들을 대여하십시오. 소유자가 스코프를 벗어나면 슬롯이 다시 사용 가능해집니다.

`BufferHandle.slot()`은 할당 내의 바이트 오프셋과 길이를 반환합니다. `handle.write_at(data)`는 입력 슬라이스에서 슬롯의 시작 부분으로 복사하고 슬롯 길이 한도 내에서 복사된 바이트 수를 반환합니다. 이 메서드는 핸들에 대한 공유 참조를 받습니다. 호출자는 복사 이후 입력을 재사용하거나 변경할 수 있습니다. `build_iovecs()`는 오프셋 오름차순으로 슬롯당 하나의 디스크립터를 반환합니다. 해당 디스크립터를 사용하는 I/O가 활성 상태인 동안에는 풀을 유지하십시오. Linux에서는 풀을 해제하기 전에 동일한 드라이버에서 고정 버퍼 등록을 해제하십시오.

### 4. 루트 아키텍처로서의 슈퍼비전 트리 {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor`는 타입 안전한 `ChildSpec` API와 함께 완전한 OTP 전략(OneForOne / OneForAll / RestForOne)을 제공합니다. BEAM 생태계 밖에서는 대부분의 서버 프레임워크가 수동 패닉 복구(예: Rust의 Tokio `JoinError::Panic`; Verum 자체 배리언트는 `JoinError.Panicked`)에 의존합니다.

### 5. 너서리 스코프 연결 {#5-nursery-scoped-connections}

하나의 연결은 하나의 `core.async.nursery`입니다. 관련된 모든 태스크(리더, 라이터, 하트비트, 스트림별 멀티플렉스)는 그 자식입니다. 취소 트리는 분리된(detached) 태스크가 연결보다 오래 살아남는 것을 구조적으로 방지합니다.

## 성능 목표 {#performance-targets}

| 워크로드 | 목표 |
|---|---|
| 평문 RPS (1코어, 1연결) | >= 180k RPS |
| 평문 RPS (56코어, 5000연결) | >= 20 M RPS |
| Echo TCP 지연 시간 p50 / p99 | <= 20 us / <= 80 us |
| TLS 1.3 핸드셰이크 (콜드) | <= 2.5 ms |
| TLS 1.3 재개 (0-RTT) | <= 500 us |
| HTTP/2 멀티플렉스 (1000 스트림) | >= 1.5 M req/s |
| WebSocket 팬아웃 (100k 구독자, 초당 1메시지) | <= 50 ms p99 종단 간 |
| 유휴 연결당 메모리 | <= 8 KB |
| 1M req/s 부하 중 우아한 재시작 | 드롭 0건 |

## 적합성 현황 {#conformance-status}

지원 범위는 API 및 백엔드별로 [네트워킹 검증 가이드](/ko/docs/verification/networking)와 [적합성 인벤토리](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md)에 기록되어 있습니다. Weft, QUIC, TLS 및 HTTP 프로토콜 스위트는 서로 다른 미해결 경로를 가지고 있으므로, 단일 프레임워크 통과율은 그러한 차이를 가릴 수 있습니다. 이 페이지의 예제를 평가할 때는 위의 리스너 및 종료 제한 사항을 함께 고려하십시오.

## Tier-0 인터프리터 네트워킹 {#tier-0-interpreter-networking}

인터프리터는 스레드 로컬 가상 fd 레지스트리에 저장된 OS 소켓을 사용하여 `__tcp_*_raw`와 `__udp_*_raw`를 구현합니다. 스크립트는 이러한 내장 함수(intrinsic)를 통해 포트를 바인딩하고 트래픽을 처리할 수 있습니다:

```verum
mount core.intrinsics.runtime.os.{
    __tcp_listen_raw, __tcp_accept_raw,
    __tcp_recv_raw, __tcp_send_raw, __tcp_close_raw,
};

fn main() {
    let listen_fd = __tcp_listen_raw(7878);
    let conn_fd   = __tcp_accept_raw(listen_fd);
    let req       = __tcp_recv_raw(conn_fd, 4096);
    let _         = __tcp_send_raw(conn_fd, "HTTP/1.0 200 OK\r\n\r\nhello");
    __tcp_close_raw(conn_fd);
    __tcp_close_raw(listen_fd);
}
```

`core/net/tcp.vr`과 io-engine 비동기 레이어를 거치는 전체 Weft 스택은 AOT 컴파일을 통해 실행됩니다. Tier-0 시스템 콜 에뮬레이션(`syscall_raw`를 통한 `accept4`, `read`, `write`)은 제공되지 않습니다.

## 관련 문서 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [핸들러 및 FromRequest 추출기](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/ko/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/ko/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/ko/docs/stdlib/http2)
- [`stdlib/net/http3/`](/ko/docs/stdlib/net/http3/)
