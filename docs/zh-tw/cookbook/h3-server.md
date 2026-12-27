---
title: HTTP/3 伺服器
description: 繫結 UDP 端點、組合 Weft 路由器與中介軟體、串流回應、管理伺服器推送，以及透過 HTTP/3 匯出指標。
locale: "zh-tw"
canonicalId: "cookbook/h3-server"
canonicalSha256: "ff6038617e2bbde5"
slug: "/zh-tw/docs/cookbook/h3-server"
---

# HTTP/3 伺服器 {#http-3-server}

Verum 在三個抽象層級公開 HTTP/3 伺服器介面：

- **`core.net.h3.server.H3Server`** — 直接的 UDP + TLS 1.3 HTTP/3 接聽器，可接受同步回呼（`run`）或非同步 `H3Handler`（`run_with`）。
- **`core.net.weft.h3.WeftH3Server`**（以及 **`core.net.weft.http3.Http3WeftServer`**）— 將 HTTP/3 與 Weft 的 `Router`、`Handler` 及 `ServiceBuilder` 中介軟體堆疊整合。
- **`core.net.http3.server.Http3Server`** — 請求控制代碼 API（`Http3RequestHandle`），用於在 `QuicListener` 之上增量串流傳送標頭、DATA 訊框與尾部標頭（trailers）。

線路訊框常數與 `SETTINGS` 識別碼位於 `core.net.h3.frame`，而 `core.net.http3.error.Http3ErrorCode` 則是 `core.net.h3.error.H3ErrorCode` 的直接重新匯出。

## 快速入門 {#quick-start}

建構符合 RFC 9218 的 `H3Priority` 提示與 `H3Response`、序列化其標頭欄位，並使用 `parse_response_from_fields` 進行往返剖析：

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

## 選擇 HTTP/3 伺服器 {#choosing-an-http3-server}

| 伺服器 API | 模組 | 處理常式形式 | 中介軟體與路由 | 串流控制 | 最適用於 |
|---|---|---|---|---|---|
| `H3Server` | `core.net.h3.server` | 同步 `fn(H3Request) -> H3Response`（`run`）或非同步 `Heap<dyn H3Handler>`（`run_with`） | 直接處理常式（無路由器） | 完整請求／回應緩衝區 | 極簡 UDP + TLS 1.3 HTTP/3 端點與效能基準測試 |
| `WeftH3Server` / `Http3WeftServer` | `core.net.weft.h3` / `core.net.weft.http3` | 非同步 Weft `Router` + `Handler` | 完整 `ServiceBuilder` 層（速率限制、逾時、追蹤、指標、SPIFFE） | 透過 Weft 回應委派處理 | 在 HTTP/1.1、HTTP/2 與 HTTP/3 之間共用路由器／中介軟體的正式環境服務 |
| `Http3Server` | `core.net.http3.server` | 基於 `QuicListener` 的明確 `Http3RequestHandle` | 手動控制 | 增量標頭、DATA 區塊與尾部標頭（trailers） | 串流上傳／下載、代理伺服器與自訂訊框層級協定 |

## 繫結 UDP 端點 {#bind-a-udp-endpoint}

請將葉節點優先的 DER 憑證鏈（`List<List<Byte>>`）與擁有所有權的 `Heap<dyn CertSigner>` 提供給 `ServerOptions.from_cert`。選用的建構器方法包括 `.with_alpn(alpn)`、`.with_settings(settings)` 與 `.with_idle_timeout(duration)`。繫結操作會開啟 UDP socket；傳入連接埠 `0` 會向作業系統請求一個臨時連接埠。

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

## 直接使用 `H3Server` 提供請求服務 {#serve-requests-directly-with-h3server}

當請求無需等待 I/O 即可回應時，請將同步回呼 `fn(H3Request) -> H3Response` 傳入 `server.run(...)`。每個回應都會透過其對應的請求串流傳回。`H3Response` 提供 `H3Response.ok(body)`、`H3Response.status(code)`、`.with_header(name, value)` 與 `.to_field_list()`。

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
        .with_header("content-type", "application/octet-stream")
}
```

繫結完成後，在可變的 `H3Server` 上呼叫 `server.run(echo).await?`。並行請求會在獨立的雙向串流上執行。

若需執行非同步作業，請實作 `H3Handler` 並將裝箱後的 `Heap<dyn H3Handler>` 傳入 `server.run_with(...)`。伺服器會在逐個請求的 nursery 任務之間共享該處理常式，並將每個回傳的 `H3Response` 傳送至其原始串流：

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

## 搭配 Weft 使用路由器與中介軟體 {#router-and-middleware-with-weft}

`H3Server.run` 預期同步的 `fn(H3Request) -> H3Response`，而 Weft 的 `Router` 實作了非同步的 `Handler` 協定（`async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError>`）。若要透過 HTTP/3 提供 Weft `Router` 與中介軟體堆疊服務，請使用來自 `core.net.weft.h3` 的 `WeftH3Config` 與 `WeftH3Server`。

使用 `ServiceBuilder` 與 `Layer`（`core.net.weft.service`）圍繞 `Router` 組合中介軟體。標準程式庫內建多種正式環境層（layers），包括：

- **背壓控制（`core.net.weft.backpressure`）**：`RateLimitLayer`、`ConcurrencyLimitLayer`、`LoadShedLayer`、`CoDelLayer`、`WfqLayer`
- **自適應並行度（`core.net.weft.adaptive`）**：`AdaptiveConcurrencyLayer`
- **逾時（`core.net.weft.timeout`）**：`TimeoutLayer`
- **可觀測性（`core.net.weft.tracing`、`core.net.weft.metrics`）**：`TracingLayer`、`MetricsLayer`
- **安全性與閘道（`core.net.weft.spiffe`、`core.net.weft.wasm_filter`、`core.net.weft.zero_rtt_gate`）**：`SpiffeAuthLayer`、`WasmFilterLayer`、`ZeroRttGateLayer`
- **代理韌性（`core.net.proxy.circuit_breaker`、`core.net.proxy.retry`）**：`CircuitBreakerLayer`、`RetryLayer`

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

如果您已經持有已解析的 `Certificate` 與 `PrivateKey`（`core.security.x509.credential`），而非自訂 `CertSigner`，也可以改以 `WeftQuicConfig.server(cert, key)` 繫結 `core.net.weft.http3.Http3WeftServer`。如果您直接驅動 `H3Server.run_with`，`WeftH3RequestHandler.new(app, max_concurrent, token)` 可將任何 Weft `Handler` 轉接為 `H3Handler`。

## 串流回應 {#streaming-responses}

經緩衝的 `H3Response` 會以 `List<Byte>` 攜帶完整酬載。對於 Server-Sent Events、大型檔案下載或未預先具現化完整主體的分塊編碼器，Verum 提供兩套互補的串流 API。

### 具流量控制的 `H3StreamWriter` 與 `H3StreamingResponse` {#flow-controlled-h3streamwriter-and-h3streamingresponse}

實作 `core.net.h3.streaming.H3StreamWriter`（`async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error>`），將寫入器包裝於 `H3StreamingResponse.ok(...)` 或 `H3StreamingResponse.status(code, ...)` 之中，並連同 `Http3RequestHandle` 一起交給 `core.net.weft.http3.emit_streaming_response`。

`H3DataSink` 會遵守串流流量控制額度，並公開 `write(&[Byte])`、`write_chunk(List<Byte>)`、`write_text(&Text)` 與 `finish()`。當對等端傳送 `STOP_SENDING` 或取消權杖觸發時，`write` / `write_text` 會回傳 `Result.Err(H3Error.StreamCancelled)`。內建配接器 `BytesWriter.new(bytes)` 與 `CallbackWriter` 涵蓋單次緩衝區與產生器風格的回呼。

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

### 使用 `Http3Server` 與 `Http3RequestHandle` 直接傳送增量訊框 {#direct-incremental-frames-with-http3server-and-http3requesthandle}

當您需要直接控制標頭、`DATA` 分塊與尾部 `HEADERS` 訊框（RFC 9114 §4.4）時，請從 `core.net.http3.server.Http3Server` 接受請求並寫入至 `Http3RequestHandle`：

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

呼叫 `handle.reset(Http3ErrorCode.H3_REQUEST_CANCELLED).await` 會以 RFC 9114 錯誤碼中止請求串流的雙向傳輸。

## 伺服器推送（RFC 9114 §4.6） {#server-push-rfc-9114-4-6}

伺服器推送預算是由 `core.net.h3.push.PushEmitter` 按連線追蹤。發送器會強制執行用戶端的累積 `MAX_PUSH_ID` 授權、記錄用戶端的 `CANCEL_PUSH` 訊框，並遵守用戶端的 `GOAWAY` 上限：

- `PushEmitter.new()` 初始時**沒有授權**（`limit_inclusive: Maybe.None`）。依據 RFC 9114 §7.2.7，當用戶端尚未傳送 `MAX_PUSH_ID` 時推送功能處於停用狀態；呼叫 `reserve(...)` 會回傳 `Result.Err(PushError.BudgetExhausted { requested: 0, limit: 0 })`。
- 從用戶端收到 `MAX_PUSH_ID = 0` 時，**允許推送 ID `0`**（此上限為包含端點）。每當控制串流上抵達 `MAX_PUSH_ID` 訊框時，請呼叫 `emitter.grant(limit)`。
- 使用 `core.net.h3.qpack.encode_field_section` 編碼承諾的請求標頭，接著呼叫 `emitter.reserve(encoded_headers)` 來配置下一個 `push_id` 並建構 `H3Frame.PushPromiseFrame`（`reservation.id()` 與 `reservation.into_frame()`）。
- 使用 `emitter.mark_cancelled(push_id)` 記錄用戶端取消（可透過 `emitter.is_cancelled(push_id)` 查詢），並使用 `emitter.mark_client_goneaway(max_push_id)` 記錄用戶端的 `GOAWAY` 邊界。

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

    // 1. 原始請求串流上 PUSH_PROMISE 訊框的線路位元組。
    let mut promise_wire: List<Byte> = [];
    let frame = reservation.into_frame();
    encode_frame(&frame, &mut promise_wire);

    // 2. 單向推送串流的串流型別前綴（0x01 + push_id varint）。
    let mut push_stream_prefix: List<Byte> = [];
    let stream_ty = UniStreamType.PushStream(push_id);
    encode_stream_type(&stream_ty, &mut push_stream_prefix);

    Result.Ok((push_id, promise_wire, push_stream_prefix))
}
```

在單向推送串流上傳送已推送的回應主體之前，請先檢查 `!emitter.is_cancelled(push_id)`，並在原始請求串流上將 `PUSH_PROMISE` 訊框傳送於參考該推送資源的回應 `DATA` 訊框之前。

## 停止接聽器 {#stop-the-listener}

- **直接使用 `H3Server`**：可由一個任務擁有伺服器並等待 `run` 或 `run_with`。取消外層 nursery 會卸除該任務及其接聽器，釋放 UDP 連接埠以供下次繫結。處於閒置且擁有所有權的 `H3Server` 可透過 `server.close().await` 明確關閉。
- **`WeftH3Server`**：呼叫 `server.shutdown()`（或取消由 `server.shutdown_token()` 回傳的權杖）。後續請求會收到 HTTP `503 Service Unavailable`，而 `serve()` 會等待最多 30 秒讓已准入的請求排空完成。

## 可觀測性 {#observability}

HTTP 層與 QUIC 傳輸層的指標是分開匯出的：

- **HTTP 請求計數器與延遲直方圖**來自 `core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry}` — 以 `MetricsLayer` 包裝您的 `Router`，並從 `/metrics` 路由提供 `registry.render_prometheus()`。
- **QUIC 傳輸計數器與量表（gauges）**位於 `core.net.quic.stats.{EndpointStats, QuicStats}`，並透過 `core.net.quic.stats_prometheus.{render_endpoint, render_connection}` 呈現為 Prometheus 文字格式輸出。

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

## 延伸閱讀 {#see-also}

- [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames) — 線路訊框封裝與 `SETTINGS` 常數。
- [伺服器推送](/zh-tw/docs/stdlib/net/http3/server-push) — `push_id` 生命週期與 RFC 9114 規則。
- [HTTP/3 用戶端](/zh-tw/docs/cookbook/h3-client) — 透過 QUIC 發出 HTTP/3 請求。
- [QUIC 伺服器](/zh-tw/docs/cookbook/quic-server) — 底層的傳輸層。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 路由器、處理常式與中介軟體堆疊。
