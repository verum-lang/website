---
sidebar_position: 1
title: "Weft — 可驗證的伺服器框架"
description: "Service / Layer / Handler / Router、傳輸層、精化型別路由、監督者整合、確定性模擬、WASM 過濾器與 SPIFFE 身分驗證。"
status: partial
status_detail: "core-tests/net/weft 總覽套件與專屬子模組測試套件（adaptive、arena_pool、backpressure、bufpool、connection、dst、error、h3_conversion、h3_priority、handler、health、http3、listener、refined_routes、router、service、spiffe、transport）已於直譯器下通過；端對端原生監聽器／關閉服務與 AOT 一致性仍需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "9991f14f5a8b119d"
slug: "/zh-tw/docs/stdlib/net/weft/overview"
---

# `core.net.weft` — Weft 伺服器框架 {#core-net-weft-weft-server-framework}

Weft（位於 `core/rings.toml` 中的 **Ring 5 — domain**）是 Verum 的型別化 HTTP 伺服器與中介軟體框架。它將可組合的 `Service`/`Layer` 管線及基數樹（radix-tree）路由，結合由述詞檢查的路徑驗證（`refined_routes`）、純 Verum 的 SPIFFE JWT-SVID 與 X.509-SVID 身分驗證（`spiffe`）、編譯器推斷的中介軟體計算屬性、OTP 風格監督機制（`core.runtime.supervisor`），以及具取消感知的逐連線管線與 nursery 作用域請求逾時（`core.net.weft.timeout`）。

:::caution{title="監聽器與關閉流程覆蓋範圍"}
聚焦於直譯器與原生執行環境的控制項目，會透過 `Shared<AtomicBool>` 與 `Shared<AtomicInt>` 保存已儲存的狀態。這些原子檢查並未建立完整的監聽器、取消或關閉生命週期。

直譯器 HTTP 控制涵蓋二進位回應、標頭期限與讀取前的取消操作。互斥鎖守衛（mutex guard）的生命週期仍未完整，而原生執行環境的取消傳播與端對端服務仍需額外驗證。請將下列 API 視為受限於上述條件的契約；詳見[非同步後端覆蓋範圍](/zh-tw/docs/stdlib/async#backend-coverage)與[守衛生命週期](/zh-tw/docs/language/async-concurrency#mutex-rwlock)。
:::

## 選擇 Weft 元件 {#choosing-a-weft-component}

| 需求 | 子模組 | 主要 API |
| --- | --- | --- |
| 路由 HTTP 方法、路徑參數、巢狀前綴與後備處理 | `core.net.weft.router` | `Router`、`.route()`、`.get()`/`.post()`、`.nest()`、`.fallback()` |
| 依據編譯期／執行期精化規則驗證路徑參數 | `core.net.weft.refined_routes` | `PathRefinement<T>`、`int_between`、`text_one_of`、`slug`、`refined_path_int` |
| 建構型別化處理器、提取器與回應酬載 | `core.net.weft.{handler, response_ext, json_extractor}` | `Handler`、`WeftRequest`、`resp_ok`、`resp_text`、`resp_json`、`Json<T>` |
| 組合中介軟體層、逾時與負載卸載 | `core.net.weft.{service, timeout, backpressure, adaptive}` | `Layer`、`ServiceBuilder`、`TimeoutLayer`、`LoadShedLayer`、`ConcurrencyLimitLayer`、`AdaptiveConcurrencyLayer` |
| 使用 SPIFFE JWT-SVID / X.509-SVID 驗證工作負載身分 | `core.net.weft.spiffe` | `SpiffeAuthLayer`、`TrustBundleProvider`、`validate_jwt_svid`、`validate_x509_svid` |
| 公開存活／就緒探測與遙測 | `core.net.weft.{health, tracing, metrics}` | `Readiness`、`health_handlers`、`TracingLayer` |
| 不需真實 Socket 或牆上時鐘即可進行確定性伺服器測試 | `core.net.weft.dst` | `TestClock`、`SeededRng`、`WeftSimulator` |

## 架構金字塔 {#architectural-pyramid}

```text
+-------------------------------------------------------------+
| L6  APPLICATION       使用者程式碼：處理器、DI、商業邏輯    |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + 提取器    |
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
| S   SUPERVISION       監督者樹包裹 L0..L5                   |
+-------------------------------------------------------------+
```

監督機制（`S`）是正交的：從 L0（reactor）到 L6（application）的任何節點，皆可作為宣告於 `fn main()` 中之 OTP 樹的受監督子節點。

## 模組對照表 {#module-map}

以下所有子模組（連同 `core.net.http.{Response, StatusCode, Method, Headers, Version}`）皆由 `core.net.weft` 總覽模組重新匯出：

### 核心請求、路由與管線模組 {#core-request-routing-pipeline-modules}

| 子模組 | 專屬頁面 | 關鍵型別與函式 |
| --- | --- | --- |
| `core.net.weft.service` | [Service & Layer](./service) | `Service<Req, Resp>`、仿射 `Permit`、`ready()`、`Layer<Inner>`、`ServiceBuilder<S>`、`Identity` |
| `core.net.weft.error` | [錯誤模型](./error) | `IntoResponse`、`WeftError`、`WeftErrorCategory`、`ExtractRejection` |
| `core.net.weft.handler` | [Handler 與提取器](./handler) | `WeftRequest`、`Handler`、`Middleware`、仿射 `Next`、`catch_panic`、`FromRequest`、`PathParam<T>`、`QueryParam<T>`、`BodyBytes`、`BodyText`、`ClosureHandler` |
| `core.net.weft.router` | [Router](./router) | 基數樹 `Router`：`route()`、`get()`/`post()`/`put()`/`delete()`/`patch()`、`nest()`、`fallback()`、`match_request()` |
| `core.net.weft.refined_routes` | [精化路由](./refined_routes) | `PathRefinement<T>`、`int_between`、`text_one_of`、`slug`、`refined_path_int`、`refined_path_text` |
| `core.net.weft.transport` | [傳輸層](./transport) | `WeftTransport`、`WeftReadError`、`WeftReadFuture<T>`、`read_until`、具體 `TcpStream` 實作 |
| `core.net.weft.connection` | [連線](./connection) | `ConnectionConfig`、`ConnError`、HTTP/1.1 keep-alive / 分塊管線（`serve_http1`） |
| `core.net.weft.listener` | [監聽器](./listener) | `ListenerConfig`、`ConnectionRunner`、`PlainHttp1Runner`、`accept_loop`、`Server<H>` |
| `core.net.weft.backpressure` | [背壓控制](./backpressure) | `ConcurrencyLimitLayer`、`RateLimitLayer`、`LoadShedLayer`、`CoDelLayer`、`WfqLayer` |
| `core.net.weft.adaptive` | [背壓控制](./backpressure) | `AdaptiveConcurrencyLayer`（Vegas 演算法） |
| `core.net.weft.spiffe` | [SPIFFE 身分識別](./spiffe) | `Principal`、`SpiffeAuthLayer<P>`、`TrustBundleProvider`、`AuthMode`、`AuthRejection`、`validate_jwt_svid`、`validate_jwt_svid_at`、`validate_x509_svid`、`validate_x509_svid_at` |
| `core.net.weft.dst` | [模擬測試](./dst) | `TestClock`、`SeededRng`、`SimNetworkConfig`、`TaskSchedule`、`SimConfig`、`WeftSimulator` |

### 應用程式、協定、遙測與資源模組 {#application-protocol-telemetry-resource-modules}

| 子模組 | 角色 | 關鍵公開 API |
| --- | --- | --- |
| `core.net.weft.app` | 受監督應用程式建構器 | `WeftApp.new(handler)`、`with_max_connections`、`with_connection_config`、`bind(addr)`、`child_spec(name)` |
| `core.net.weft.response_ext` | 回應建構器 | `resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes` |
| `core.net.weft.json_extractor` | 型別化 JSON 提取 | `Json<T>`、`JsonExtractorConfig`、`JsonDeserialize<T>`、`JsonExtractError`、`extract_json` |
| `core.net.weft.timeout` | 請求期限 | `TimeoutLayer.{ms, secs, new}`、`TimeoutHandler<H>` |
| `core.net.weft.tls` | TLS 1.3 服務 | 基於 `core.net.tls` 的 `TlsTransport`、`TlsHttp1Runner`、`Server<H>.serve_tls(cfg)` |
| `core.net.weft.http2` | HTTP/2 明文／分幀 | `Http2Limits`（Rapid-Reset 上限）、`Http2cRunner<H>`、`Server<H>.serve_h2c(limits)`（prior-knowledge h2c 鷹架；目前回應 `501`） |
| `core.net.weft.http3` / `h3` | HTTP/3 與 QUIC 服務 | `WeftQuicConfig`、`Http3WeftServer<H>`、`emit_streaming_response`、`WeftH3Config`、`WeftH3Server<H>`、`WeftH3RequestHandler<H>`、`h3_conversion`、`h3_priority`（`PrioritySlot`） |
| `core.net.weft.zero_rtt_gate` | 0-RTT 重放防禦 | `ZeroRttGateLayer`（預設為 `ZeroRttPolicy.SafeMethodsOnly`：允許安全方法，並以 HTTP 425 拒絕非安全的早期資料請求；`RejectAll` 會拒絕所有請求） |
| `core.net.weft.websocket` | WebSocket 伺服器 | RFC 6455 交握、接續重組、自動 PONG、Close 回顯、`WsServer<H>`、`WsHandler`、`WsSession` |
| `core.net.weft.rpc` | 相容於 Connect / gRPC 的 RPC | 具備 HTTP 映射的 17 個狀態碼、`Router.rpc_unary(path, handler)` / `Router.rpc_unary_with_ct(...)` |
| `core.net.weft.health` | 存活與就緒探測 | `Readiness`、`ReadinessCheck`、`ReadinessFlag`、`LivenessHandler`、`ReadinessHandler`、`health_handlers(readiness)` |
| `core.net.weft.tracing` | 分散式追蹤 | W3C Trace Context 傳播、`TracingLayer` |
| `core.net.weft.metrics` / `metrics_otlp` | 指標與 OTLP 匯出 | Prometheus 文字登錄表、標準 RPS / 延遲 / 連線指標、OTLP/HTTP+JSON 推送匯出器 |
| `core.net.weft.arena_pool` | 逐請求 arena 租借 | `ArenaPool.acquire()` -> RAII `ArenaLease`，於卸除時重設並推進 CBGR 世代 |
| `core.net.weft.bufpool` | 固定槽位位元組區段 | `BufferPool`、仿射 `BufferHandle`、`build_iovecs()`、可選的 Linux `io_uring` 固定緩衝區註冊 |
| `core.net.weft.io_uring_accept` | 接受策略選擇 | `IoUringAcceptConfig`、`BlockingAcceptStrategy`、`MultiShotAcceptStrategy`、`select_accept_strategy` |
| `core.net.weft.wasm_filter` | WebAssembly 過濾器掛勾 | `WasmFilter.load_from_bytes` 驗證標頭長度與 Wasm 魔術數字並轉發請求；模組執行與資源限制尚未提供 |

反向代理韌性原語（`UpstreamPool`、`ActiveHealthChecker`、`LbPool`、`CircuitBreakerLayer`、`RetryLayer`、`RateLimiter`）請參閱 [`core.net.proxy`](/zh-tw/docs/stdlib/proxy)。

## 存活與就緒狀態（`core.net.weft.health`） {#liveness-and-readiness-core-net-weft-health}

`health_handlers(readiness)` 回傳存活（liveness）與就緒（readiness）處理器。存活處理器回傳 HTTP 200 與主體 `ok`。當每個已註冊的 `ReadinessCheck`（`is_ready()`、`name()`）皆通過且每個已繫結的關閉權杖皆為活躍狀態時，就緒處理器回傳 HTTP 200；否則依註冊順序回傳 HTTP 503 與每個檢查的名稱及狀態（關閉排空期間會加上 `draining=true` 前綴）。

`readiness.add(check)` 註冊一項相依性（在輪詢檢查前會先釋放互斥鎖，避免暫停的探測器阻塞註冊作業）。`clone_handle()` 共用狀態，而 `bind_to_shutdown(&token)` 會立即開始觀察 `token`。

## 快速入門 {#quick-start}

在行程內建構型別化回應、精化路徑驗證器與中介軟體層，無需繫結即時連接埠：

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
// 在 verum.toml 中組態 `[runtime] async_scheduler = "work_stealing"`。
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

:::note{title="在 Weft 中建構 HTTP 回應"}
`core.net.weft` 重新匯出了 `core.net.http.{Response, StatusCode, Method, Headers, Version}`。請使用 `Response.new(status)` 搭配 `.status(...)` / `.body(...)` / `.header(...)`，或使用 `core.net.weft.response_ext` 自由函式（`resp_ok()`、`resp_text(body)`、`resp_json(body)`、`resp_status(status)`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`）建構回應。`Response` 本身沒有 `Response.ok(...)` 或 `Response.text(...)` 靜態建構子（切勿與 `core.net.h3.request.H3Response` 混淆）。
:::

## 結合 DI、驗證與中介軟體的 REST API {#rest-api-with-di-validation-and-middleware}

使用 `.wrap(...)` 將各 `Layer` 實作包裝在 `Router` 外層（或使用 `ServiceBuilder.new(router).layer(&layer).build()`，其中 `.layer` 會以參考方式接受 `&L`）：

```verum
// 在 verum.toml 中組態 `[runtime] async_scheduler = "work_stealing"`。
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
        // 透過 `resp_json(...)` 序列化回應 JSON（`Json<T>` 是
        // `FromRequest` 輸入提取器，而非回應包裝器）。
        Result.Ok(resp_json(f"{{\"id\":{id}}}"))
    }
}

// 在應用程式根層級提供 `Config`（例如 `provide Config = ...;`），
// 然後再呼叫 `serve_api().await`。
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

## 五項核心特色 {#five-distinguishing-capabilities}

### 1. 精化型別路徑驗證 {#1-refinement-typed-path-validation}

`core.net.weft.refined_routes` 將 `PathRefinement<T>` 規則（`int_between`、`text_one_of`、`slug` 或自訂述詞）與 `refined_path_int` 及 `refined_path_text` 配對使用：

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

### 2. 受屬性檢查的中介軟體 {#2-property-checked-middleware}

計算屬性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`FFI`）皆由編譯器推斷。如 `TracingLayer.wrap` 這類中介軟體組合邏輯會維持為 `Pure`——在 `wrap` 內部執行隱藏的 I/O 會擴大其計算屬性集合，並在編譯時期被攔截。

### 3. 請求 Arena 租借與固定緩衝區集區 {#3-request-arena-leases-and-fixed-buffer-pools}

- **`ArenaPool`**：`ArenaPool.acquire()` 會回傳一個 `ArenaLease`，其 `arena_mut()` 在租借生命週期內借用該 arena。卸除租借時會重設已使用的位元組、推進其 CBGR 世代，並將其歸還至可用清單（或釋放超出容量的突發 arena）。
- **`BufferPool`**：擁有一個固定大小、零初始化的位元組區段（正數槽位數量，每個槽位 ≥ 4096 位元組），並發放仿射 `BufferHandle` 租借（耗盡時 `acquire()` 回傳 `Maybe.None`；卸除時歸還槽位）。`handle.slot()` 回報位元組偏移與長度、`handle.write_at(data)` 複製資料至槽位，而 `build_iovecs()` 則依升序偏移量回傳供固定緩衝區 I/O 使用的描述元。

### 4. 以監督者樹作為根架構 {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` 提供具備型別化 `ChildSpec` 定義的 OTP 策略（`OneForOne`、`OneForAll`、`RestForOne`），避免在工作迴圈周圍撰寫臨時性的 panic 復原程式碼（`JoinError.Panicked`）。

### 5. 受取消邊界約束的連線與 Nursery 作用域逾時 {#5-nursery-scoped-connections}

已接受的連線會執行於衍生的逐連線任務中，這些任務在每個讀取期限之間共用監聽器的 `CancellationToken` 與排空旗標，而逐請求的 `TimeoutLayer`（`core.net.weft.timeout`）則會在 `core.async.nursery` 作用域內執行處理器，使請求期限能乾淨地中斷子任務。

## 效能目標 {#performance-targets}

| 工作負載 | 目標 |
| --- | --- |
| 明文 RPS（1 核心、1 連線） | >= 180k RPS |
| 明文 RPS（56 核心、5000 連線） | >= 20 M RPS |
| Echo TCP 延遲 p50 / p99 | <= 20 µs / <= 80 µs |
| TLS 1.3 交握（冷啟動） | <= 2.5 ms |
| TLS 1.3 恢復（0-RTT） | <= 500 µs |
| HTTP/2 多工（1000 串流） | >= 1.5 M req/s |
| WebSocket 扇出（100k 訂閱者、1 msg/sec） | <= 50 ms p99 端對端 |
| 每條閒置連線記憶體占用 | <= 8 KB |
| 1M req/s 下的優雅重啟 | 0 遺失 |

## 一致性狀態 {#conformance-status}

Weft 總覽套件及其 11 個逐子模組套件皆追蹤於 [core-tests/net/weft](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft)（**partial** — 直譯器一致性測試已通過總覽套件與各子模組套件；端對端原生服務與 AOT 一致性仍需另行驗證）。個別後端與協定的限制請參閱[網路驗證指南](/zh-tw/docs/verification/networking)。

## Tier-0 直譯器網路備註 {#tier-0-interpreter-networking-note}

直譯器公開了以合成檔案描述子登錄表中之 OS Socket 支援的 `__tcp_*_raw` 與 `__udp_*_raw` 內建函式，供簡易 Tier-0 指令碼使用。透過 `core.net.tcp` 與非同步 I/O 引擎執行的完整 Weft 堆疊則鎖定 AOT 編譯；Tier-0 系統呼叫模擬（透過 `syscall_raw` 進行 `accept4`/`read`/`write`）並不可用。

## 另請參閱 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Handler 與 FromRequest 提取器](./handler)
- [Router](./router)
- [驗證路徑參數](./refined_routes)
- [背壓控制與負載卸載](./backpressure)
- [`core.net.proxy`](/zh-tw/docs/stdlib/proxy)
- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/)、[`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/)、[`core.net.http2`](/zh-tw/docs/stdlib/http2)、[`core.net.http3`](/zh-tw/docs/stdlib/net/http3/)
