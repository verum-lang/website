---
title: "HTTP/3 서버"
description: "UDP 엔드포인트를 바인딩하고, Weft 라우터와 미들웨어를 합성하며, 응답을 스트리밍하고, 서버 푸시를 관리하며, HTTP/3 메트릭을 내보냅니다."
locale: "ko"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/ko/docs/cookbook/h3-server"
---

# HTTP/3 서버 {#http-3-server}

Verum은 세 가지 추상화 수준에서 HTTP/3 서버 계층을 제공합니다:

- **`core.net.h3.server.H3Server`** — 동기식 콜백(`run`) 또는 비동기식 `H3Handler`(`run_with`)를 받는 직접 UDP + TLS 1.3 HTTP/3 리스너.
- **`core.net.weft.h3.WeftH3Server`** (및 **`core.net.weft.http3.Http3WeftServer`**) — HTTP/3를 Weft의 `Router`, `Handler`, `ServiceBuilder` 미들웨어 스택과 통합.
- **`core.net.http3.server.Http3Server`** — `QuicListener` 위에서 헤더, `DATA` 프레임, 트레일러를 점진적으로 스트리밍하기 위한 요청 핸들 API(`Http3RequestHandle`).

와이어 프레임 상수와 `SETTINGS` 식별자는 `core.net.h3.frame`에 있으며, `core.net.http3.error.Http3ErrorCode`는 `core.net.h3.error.H3ErrorCode`의 직접 재내보내기입니다.

## 빠른 시작 {#quick-start}

RFC 9218 `H3Priority` 힌트와 `H3Response`를 생성하고, 헤더 필드를 직렬화한 뒤 `parse_response_from_fields`로 왕복 변환합니다:

```verum
mount core.net.h3.priority.{H3Priority};
mount core.net.h3.request.{H3Response, parse_response_from_fields};

fn main() {
    let prio = H3Priority.new(3_u8, true);
    assert_eq(prio.urgency(), 3_u8);
    assert(prio.is_incremental());

    let resp = H3Response.status(200_u16)
        .with_header("content-type", "application/json");
    let fields = resp.to_field_list();
    let parsed = parse_response_from_fields(&fields, List.new()).unwrap();
    assert_eq(parsed.status, 200_u16);
    print(f"h3-server ok: status={parsed.status}, urgency={prio.urgency()}");
}
```

## HTTP/3 서버 선택하기 {#choosing-an-http3-server}

| 서버 API | 모듈 | 핸들러 형태 | 미들웨어 및 라우팅 | 스트리밍 제어 | 적합한 용도 |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | 동기 `fn(H3Request) -> H3Response` (`run`) 또는 비동기 `Heap<dyn H3Handler>` (`run_with`) | 직접 핸들러 (라우터 없음) | 전체 요청/응답 버퍼 | 최소 UDP + TLS 1.3 HTTP/3 엔드포인트 및 벤치마크 |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | 비동기 Weft `Router` + `Handler` | 전체 `ServiceBuilder` 레이어 (속도 제한, 타임아웃, 추적, 메트릭, SPIFFE) | Weft 응답을 통한 위임 | HTTP/1.1, HTTP/2, HTTP/3 전반에 걸쳐 라우터와 미들웨어를 공유하는 프로덕션 서비스 |
| `Http3Server` | `core.net.http3.server` | `QuicListener` 위의 명시적 `Http3RequestHandle` | 수동 | 증분 헤더, DATA 청크 및 트레일러 | 스트리밍 업로드/다운로드, 프록시 및 사용자 정의 프레임 수준 프로토콜 |

## UDP 엔드포인트 바인딩하기 {#bind-a-udp-endpoint}

리프 우선(leaf-first) DER 인증서 체인(`List<List<Byte>>`)과 소유권을 가진 `Heap<dyn CertSigner>`를 `ServerOptions.from_cert`에 전달하십시오. 선택적 빌더로 `.with_alpn(alpn)`, `.with_settings(settings)`, `.with_idle_timeout(duration)`이 있습니다. 바인딩하면 UDP 소켓이 열리며, 포트 `0`을 전달하면 운영체제에 임시 포트를 요청합니다.

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## `H3Server`로 직접 요청 처리하기 {#serve-requests-directly-with-h3server}

I/O를 await하지 않고 응답할 수 있는 경우, 동기식 콜백 `fn(H3Request) -> H3Response`를 `server.run(...)`에 전달하십시오. 각 응답은 해당 요청 스트림으로 반환됩니다. `H3Response`는 `H3Response.ok(body)`, `H3Response.status(code)`, `.with_header(name, value)`, `.to_field_list()`를 제공합니다.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

바인딩 후 가변 `H3Server`에서 `server.run(echo).await?`를 호출하십시오. 동시 요청은 독립적인 양방향 스트림에서 실행됩니다.

비동기 작업의 경우 `H3Handler`를 구현하고 박싱된 `Heap<dyn H3Handler>`를 `server.run_with(...)`에 전달하십시오. 서버는 요청별 너서리(nursery) 태스크 간에 핸들러를 공유하며, 반환된 각 `H3Response`를 원래 스트림으로 전송합니다:

```verum
mount core.net.h3.{H3Request, H3Response};
mount core.net.h3.server.{H3Handler, H3Server, H3ServerError, ServerOptions};

type HealthHandler is {};

implement H3Handler for HealthHandler {
    async fn serve(&self, request: H3Request) -> H3Response {
        let (_, _, _, path, _, _) = request.into_parts();
        if path == "/health" {
            H3Response.ok("ok\n".into_bytes())
                .with_header("content-type", "text/plain; charset=utf-8")
        } else {
            H3Response.status(404_u16)
        }
    }
}

async fn run_async_h3(options: ServerOptions) -> Result<(), H3ServerError> {
    let addr: Text = "0.0.0.0:4433";
    let mut server = H3Server.bind(&addr, options).await?;
    let handler: Heap<dyn H3Handler> = Heap.new(HealthHandler {}) as Heap<dyn H3Handler>;
    server.run_with(handler).await
}
```

## Weft를 사용한 라우터 및 미들웨어 {#router-and-middleware-with-weft}

`H3Server.run`은 동기식 `fn(H3Request) -> H3Response`를 기대하는 반면, Weft의 `Router`는 비동기 `Handler` 프로토콜(`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`)을 구현합니다. HTTP/3 위에서 Weft `Router`와 미들웨어 스택을 제공하려면 `core.net.weft.h3`의 `WeftH3Config` 및 `WeftH3Server`를 사용하십시오.

`ServiceBuilder`와 `Layer`(`core.net.weft.service`)로 `Router` 주변에 미들웨어를 합성하십시오. 표준 라이브러리는 다음과 같은 프로덕션용 레이어를 제공합니다:

- **배압(Backpressure) (`core.net.weft.backpressure`)**: `RateLimitLayer`, `ConcurrencyLimitLayer`, `LoadShedLayer`, `CoDelLayer`, `WfqLayer`
- **적응형 동시성 (`core.net.weft.adaptive`)**: `AdaptiveConcurrencyLayer`
- **타임아웃 (`core.net.weft.timeout`)**: `TimeoutLayer`
- **관측 가능성 (`core.net.weft.tracing`, `core.net.weft.metrics`)**: `TracingLayer`, `MetricsLayer`
- **보안 및 게이트웨이 (`core.net.weft.spiffe`, `core.net.weft.wasm_filter`, `core.net.weft.zero_rtt_gate`)**: `SpiffeAuthLayer`, `WasmFilterLayer`, `ZeroRttGateLayer`
- **프록시 복원력 (`core.net.proxy.circuit_breaker`, `core.net.proxy.retry`)**: `CircuitBreakerLayer`, `RetryLayer`

```verum
mount core.collections.list.{List};
mount core.time.duration.{Duration};
mount core.net.http.{Response};
mount core.net.tls13.handshake.server_sm.{CertSigner};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{ClosureHandler, Handler, WeftRequest};
mount core.net.weft.router.{Router};
mount core.net.weft.response_ext.{resp_not_found, resp_text};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{ConcurrencyLimitLayer, RateLimitLayer};
mount core.net.weft.timeout.{TimeoutLayer};
mount core.net.weft.tracing.{TracingLayer};
mount core.net.weft.metrics.{MetricsLayer};
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};

type UserGetHandler is {};

implement Handler for UserGetHandler {
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let id = req.path_param(&"id")
            .ok_or(WeftError.BadRequest("missing id"))?;
        Result.Ok(resp_text(f"user {id}\n"))
    }
}

async fn serve_weft_h3(
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();

    let router = Router.new()
        .get("/health", ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_text("ok\n"))))
        .get("/users/:id", UserGetHandler {})
        .fallback(ClosureHandler.new(|_req: WeftRequest| Result.Ok(resp_not_found())));

    let app = ServiceBuilder.new(router)
        .layer(&TimeoutLayer.secs(10))
        .layer(&ConcurrencyLimitLayer.new(512))
        .layer(&RateLimitLayer.new(2_000, 200))
        .layer(&TracingLayer.named("orders-h3"))
        .layer(&metrics_layer)
        .build();

    let config = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(4_096)
        .with_idle_timeout(Duration.from_secs(30));

    let addr: Text = "0.0.0.0:4433";
    let server = WeftH3Server.bind(&addr, app, config).await?;
    server.serve().await
}
```

커스텀 `CertSigner` 대신 파싱된 `Certificate`와 `PrivateKey`(`core.security.x509.credential`)를 이미 보유하고 있다면, 동등하게 `WeftQuicConfig.server(cert, key)`로 `core.net.weft.http3.Http3WeftServer`를 바인딩할 수 있습니다. `H3Server.run_with`를 직접 구동하는 경우에는 `WeftH3RequestHandler.new(app, max_concurrent, token)`이 임의의 Weft `Handler`를 `H3Handler`에 맞게 어댑트합니다.

## 응답 스트리밍하기 {#streaming-responses}

버퍼링된 `H3Response`는 전체 페이로드를 `List<Byte>`로 보관합니다. Server-Sent Events, 대용량 다운로드 또는 전체 본문을 미리 구체화하지 않는 청크 인코더를 위해 Verum은 서로 보완적인 두 가지 스트리밍 API를 제공합니다.

### 흐름 제어되는 `H3StreamWriter` 및 `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

`core.net.h3.streaming.H3StreamWriter`(`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`)를 구현하고, 라이터(writer)를 `H3StreamingResponse.ok(...)` 또는 `H3StreamingResponse.status(code, ...)`로 감싼 뒤 `Http3RequestHandle`과 함께 `core.net.weft.http3.emit_streaming_response`에 전달하십시오.

`H3DataSink`는 스트림 흐름 제어 크레딧을 준수하며 `write(&[Byte])`, `write_chunk(List<Byte>)`, `write_text(&Text)`, `finish()`를 노출합니다. 피어가 `STOP_SENDING`을 보내거나 취소 토큰이 발동하면 `write` / `write_text`는 `Result.Err(H3Error.StreamCancelled)`를 반환합니다. 내장 어댑터인 `BytesWriter.new(bytes)`와 `CallbackWriter`는 단발성 버퍼와 제너레이터 스타일 콜백을 처리합니다.

```verum
mount core.async.cancellation.{CancellationToken};
mount core.async.timer.{sleep_ms};
mount core.net.h3.error.{H3Error};
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount core.net.http3.error.{Http3Error};
mount core.net.http3.server.{Http3RequestHandle};
mount core.net.weft.http3.{emit_streaming_response};

type SseTickWriter is {
    ticks: Int,
};

implement H3StreamWriter for SseTickWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        let mut i: Int = 0;
        while i < self.ticks {
            let event = f"data: tick {i}\n\n";
            sink.write_text(&event).await?;
            sleep_ms(1_000).await;
            i = i + 1;
        }
        Result.Ok(())
    }
}

async fn stream_sse(
    handle: Http3RequestHandle,
    cancel: CancellationToken,
) -> Result<(), Http3Error> {
    let writer: Heap<dyn H3StreamWriter> =
        Heap.new(SseTickWriter { ticks: 100 }) as Heap<dyn H3StreamWriter>;
    let response = H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache");
    emit_streaming_response(handle, response, cancel).await
}
```

### `Http3Server` 및 `Http3RequestHandle`을 통한 직접 증분 프레임 전송 {#direct-incremental-frames-with-http3server-and-http3requesthandle}

헤더, `DATA` 청크, 후행 `HEADERS` 프레임(RFC 9114 §4.4)을 직접 제어하고 싶다면 `core.net.http3.server.Http3Server`로부터 요청을 수락하고 `Http3RequestHandle`에 기록하십시오:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.http.{StatusCode};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.error.{Http3Error, Http3ErrorCode};
mount core.net.http3.server.{Http3Request, Http3RequestHandle, Http3Server};
mount core.net.quic.{QuicConfig};

async fn serve_streaming_chunks(local: &SocketAddr, config: QuicConfig) -> Result<(), Http3Error> {
    let server = Http3Server.bind(local, config).await?;
    loop {
        let (req, handle) = server.accept().await?;
        if req.path == "/stream" {
            let headers: List<HeaderField> = [
                HeaderField.new("content-type", "text/plain; charset=utf-8"),
            ];
            handle.send_response_headers(StatusCode.ok(), &headers).await?;
            handle.write_body("chunk 1\n".as_bytes()).await?;
            handle.write_body("chunk 2\n".as_bytes()).await?;
            let trailers: List<HeaderField> = [
                HeaderField.new("x-checksum", "ok"),
            ];
            handle.write_trailers(&trailers).await?;
            handle.finish().await?;
        } else {
            let empty: List<HeaderField> = [];
            handle.send_response_headers(StatusCode.not_found(), &empty).await?;
            handle.finish().await?;
        }
    }
}
```

`handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await`를 호출하면 RFC 9114 에러 코드와 함께 요청 스트림의 양방향을 모두 중단합니다.

## 서버 푸시 (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

서버 푸시 예산은 `core.net.h3.push.PushEmitter`가 연결별로 추적합니다. 이미터(emitter)는 클라이언트의 누적 `MAX_PUSH_ID` 허가를 강제하고, 클라이언트의 `CANCEL_PUSH` 프레임을 기록하며, 클라이언트의 `GOAWAY` 한계를 준수합니다:

- `PushEmitter.new()`는 **허가 없음**(`limit_inclusive: Maybe.None`) 상태로 시작합니다. RFC 9114 §7.2.7에 따라 클라이언트가 `MAX_PUSH_ID`를 보내지 않았을 때는 푸시가 비활성화되며, `reserve(...)`를 호출하면 `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`를 반환합니다.
- 클라이언트로부터 `MAX_PUSH_ID = 0`을 수신하면 **푸시 ID `0`이 허용됩니다**(한계는 포함적(inclusive)입니다). 제어 스트림에 `MAX_PUSH_ID` 프레임이 도착할 때마다 `emitter.grant(limit)`를 호출하십시오.
- `core.net.h3.qpack.encode_field_section`으로 약속된(promised) 요청 헤더를 인코딩한 다음, `emitter.reserve(encoded_headers)`를 호출해 다음 `push_id`를 할당하고 `H3Frame.PushPromiseFrame`을 구성하십시오(`reservation.id()` 및 `reservation.into_frame()`).
- 클라이언트 취소는 `emitter.mark_cancelled(push_id)`(`emitter.is_cancelled(push_id)`로 조회 가능)로 기록하고, 클라이언트의 `GOAWAY` 경계는 `emitter.mark_client_goneaway(max_push_id)`로 기록하십시오.

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{encode_frame, encode_stream_type, UniStreamType};
mount core.net.h3.push.{PushEmitter, PushError, PushReservation};
mount core.net.h3.qpack.{QpackHeaderField, encode_field_section};

fn reserve_stylesheet_push(
    emitter: &mut PushEmitter,
    authority: Text,
) -> Result<(UInt64, List<Byte>, List<Byte>), PushError> {
    let promised_fields: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method",    value: "GET" },
        QpackHeaderField { name: ":scheme",    value: "https" },
        QpackHeaderField { name: ":authority", value: authority },
        QpackHeaderField { name: ":path",      value: "/style.css" },
    ];
    let encoded_headers = encode_field_section(&promised_fields);
    let reservation: PushReservation = emitter.reserve(encoded_headers)?;
    let push_id = reservation.id();

    // 1. 원래 요청 스트림에서 PUSH_PROMISE 프레임을 위한 와이어 바이트.
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. 단방향 푸시 스트림을 위한 스트림 타입 접두사 (0x01 + push_id 가변 길이 정수).
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

단방향 푸시 스트림에서 푸시된 응답 본문을 전송하기 전에 `!emitter.is_cancelled(push_id)`를 확인하고, 푸시된 리소스를 참조하는 응답 `DATA` 프레임보다 앞서 원래 요청 스트림에 `PUSH_PROMISE` 프레임을 전송하십시오.

## 리스너 중지하기 {#stop-the-listener}

- **직접 `H3Server` 사용 시**: 태스크가 서버를 소유하고 `run` 또는 `run_with`를 await할 수 있습니다. 이를 감싸는 너서리를 취소하면 태스크와 리스너가 드롭되어 다른 바인딩을 위해 UDP 포트가 해제됩니다. 유휴 상태의 소유된 `H3Server`는 `server.close().await`로 명시적으로 닫을 수 있습니다.
- **`WeftH3Server` 사용 시**: `server.shutdown()`을 호출하거나 `server.shutdown_token()`이 반환한 토큰을 취소하십시오. 이후의 요청은 HTTP `503 Service Unavailable`을 받게 되며, `serve()`는 이미 수락된 요청이 처리 완료(drain)될 때까지 최대 30초간 대기합니다.

## 관측 가능성 {#observability}

HTTP 계층 메트릭과 QUIC 전송 계층 메트릭은 별도로 내보내집니다:

- **HTTP 요청 카운터 및 지연 시간 히스토그램**은 `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}`에서 제공됩니다 — `Router`를 `MetricsLayer`로 감싸고 `/metrics` 라우트에서 `registry.render_prometheus()`를 제공하십시오.
- **QUIC 전송 카운터 및 게이지**는 `core.net.quic.stats.{EndpointStats, QuicStats}`에 있으며 `core.net.quic.stats_prometheus.{render_endpoint, render_connection}`을 통해 Prometheus 텍스트 형식으로 렌더링됩니다.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};
mount core.net.weft.metrics.{WeftMetricsRegistry};

fn render_all_metrics(http_reg: &WeftMetricsRegistry, quic: &EndpointStats) -> Text {
    let http_prom = http_reg.render_prometheus();
    let quic_prom = render_endpoint(quic);
    f"{http_prom}\n{quic_prom}"
}
```

## 관련 문서 {#see-also}

- [HTTP/3 프레임](/ko/docs/stdlib/net/http3/frames) — 와이어 프레이밍 및 `SETTINGS` 상수.
- [서버 푸시](/ko/docs/stdlib/net/http3/server-push) — `push_id` 생명주기 및 RFC 9114 규칙.
- [HTTP/3 클라이언트](/ko/docs/cookbook/h3-client) — QUIC 위에서 HTTP/3 요청 전송하기.
- [QUIC 서버](/ko/docs/cookbook/quic-server) — 하위 전송 계층.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — 라우터, 핸들러 및 미들웨어 스택.
