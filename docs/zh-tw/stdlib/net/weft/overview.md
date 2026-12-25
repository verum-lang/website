---
sidebar_position: 1
title: Weft — 可驗證的伺服器框架
description: "Service / Layer / Handler / Router、傳輸層、精化型別路由、監督者整合、確定性模擬、WASM 過濾器、SPIFFE 身分驗證。Verum 伺服器框架。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/overview"
canonicalSha256: "1b631d6780e2e25e"
slug: "/zh-tw/docs/stdlib/net/weft/overview"
---

# `core.net.weft` {#core-net-weft}

Weft（源自織布工的「緯線」*weft*——將經線編織成布料的橫向紗線）是 Verum 的伺服器框架。它將可組合的服務層與路由，結合精化型別路由、中介軟體的計算屬性檢查、依賴型別協定狀態機、OTP 風格監督機制，以及結構並行連線 nursery。

:::caution{title="監聽器與關閉流程覆蓋範圍"}

聚焦於直譯器與原生執行環境的控制項目，會透過 `Shared<AtomicBool>` 與 `Shared<AtomicInt>` 保存已儲存的值。這些原子檢查並未建立完整的監聽器、取消或關閉生命週期。

直譯器 HTTP 控制涵蓋二進位回應、標頭期限與讀取前的取消操作。互斥鎖守衛（mutex guard）的生命週期仍未完整，而原生執行環境的取消傳播與端對端服務仍需額外驗證。請將下列 API 視為受限於上述條件的契約；詳見[非同步後端覆蓋範圍](/zh-tw/docs/stdlib/async#backend-coverage)與[守衛生命週期](/zh-tw/docs/language/async-concurrency#mutex-rwlock)。
:::

本頁是此框架的導覽參考文件。每個章節皆將一項功能領域對應至實作該功能的 `core/net/weft/*.vr` 模組。

## 架構金字塔 {#architectural-pyramid}

```
+-------------------------------------------------------------+
| L6  APPLICATION       使用者程式碼：處理器、DI、商業邏輯    |
+-------------------------------------------------------------+
| L5  HANDLER / EXTRACT async fn(...) using [...] + 提取器    |
+-------------------------------------------------------------+
| L4  SERVICE           Service<Req, Resp> + Layer            |
+-------------------------------------------------------------+
| L3  PROTOCOL          HTTP/1.1 / HTTP/2 / HTTP/3 / WS / RPC |
+-------------------------------------------------------------+
| L2  CONNECTION        包裹 Transport + FSM 的 nursery       |
+-------------------------------------------------------------+
| L1  TRANSPORT         TcpStream / TlsStream / QuicStream    |
+-------------------------------------------------------------+
| L0  REACTOR           IoEngine: io_uring / kqueue / IOCP    |
+-------------------------------------------------------------+
| S   SUPERVISION       監督者樹包裹 L0..L5                   |
+-------------------------------------------------------------+
```

層級 `S` 並非另一道分層，而是一個正交軸向：從 L0（反應器）到 L6（商業邏輯）的任何節點，皆可成為 OTP 樹中受監督的子節點。該樹會在根函式 `fn main()` 中以宣告式描述，並於編譯期透過型別驗證。

## 模組對應表 {#module-map}

| 模組 | 檔案 | 用途 |
|---|---|---|
| `service` | `core/net/weft/service.vr` | `Service<Req,Resp>` + `Layer<Inner>` + `ServiceBuilder<S>` + `Identity` 層。 |
| `error` | `core/net/weft/error.vr` | `IntoResponse` 協定、`WeftError` 分類體系、`WeftErrorCategory`、`ExtractRejection`。 |
| `response_ext` | `core/net/weft/response_ext.vr` | 獨立函式回應建構器：`resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`。 |
| `handler` | `core/net/weft/handler.vr` | `WeftRequest`、`Handler` 協定、提取器（`PathParam<T>`、`QueryParam<T>`、`BodyBytes`、`BodyText`）、`ClosureHandler`。 |
| `json_extractor` | `core/net/weft/json_extractor.vr` | 具備五道關卡（內容型別 / 大小上限 / UTF-8 / 解析 / 具象化）的 `Json<T>` 提取器，以及 `JsonDeserialize<T>` 協定。 |
| `router` | `core/net/weft/router.vr` | 基數樹路由器：`route()`、`get()`、`post()`、`put()`、`delete()`、`patch()`、`nest()`、`fallback()`。 |
| `transport` | `core/net/weft/transport.vr` | `WeftTransport` 位元組雙向傳輸協定、`WeftReadError`、`WeftReadFuture<T>`、`read_until`，以及 `TcpStream` 的全域實作。 |
| `connection` | `core/net/weft/connection.vr` | 單一連線的 HTTP/1.1 管線（keep-alive、分塊輸入、期限、排空、`serve_http1`）。 |
| `listener` | `core/net/weft/listener.vr` | `Server<H>` 與 accept 迴圈、`ConnectionRunner` 協定、`PlainHttp1Runner`、`SO_REUSEPORT`、兩階段關閉流程。 |
| `io_uring_accept` | `core/net/weft/io_uring_accept.vr` | `IoUringAcceptConfig`、`IoUringAcceptStrategy`、`BlockingAcceptStrategy`、`MultiShotAcceptStrategy`、`select_accept_strategy`。 |
| `app` | `core/net/weft/app.vr` | `WeftApp.new(handler).bind(addr)`，以及用於監督者整合的 `child_spec()`。 |
| `tls` | `core/net/weft/tls.vr` | `TlsTransport` + `TlsHttp1Runner` + `Server<H>.serve_tls(cfg)`，重複使用 `core.net.tls`。 |
| `http2` | `core/net/weft/http2.vr` | `Http2Limits`（Rapid-Reset 嚴格預設值）、`Http2cRunner`、`Server.serve_h2c()`。 |
| `http3` | `core/net/weft/http3.vr` | `WeftQuicConfig`、`Http3WeftServer<H>`、`emit_streaming_response`、後量子混合 TLS 預設值。 |
| `h3` | `core/net/weft/h3.vr` | `WarpQuicConfig`、`WarpH3Server<H>`、`WarpRequestHandler<H>` —— 建構於 `core.net.h3.server` 之上的 HTTP/3 伺服器配接器。 |
| `h3_conversion` | `core/net/weft/h3_conversion.vr` | 與傳輸層無關的 HTTP/3 轉換輔助函式（`h3_to_weft_request`、`weft_to_h3_response`、`error_to_h3_response`）。 |
| `h3_priority` | `core/net/weft/h3_priority.vr` | RFC 9218 可擴充優先權 —— 緊急度 0..7 + 漸進旗標（`PrioritySlot`、`extract`、`header_is_valid`）。 |
| `zero_rtt_gate` | `core/net/weft/zero_rtt_gate.vr` | `ZeroRttGateLayer` 會對標記為早期資料的請求套用原則。遭拒的請求預設會收到 HTTP 425。轉發的請求則保留內部處理器的錯誤型別。 |
| `websocket` | `core/net/weft/websocket.vr` | RFC 6455 完整交握、CONT 分片重組、自動 PONG、Close 回應、`WsServer<H>`。 |
| `rpc` | `core/net/weft/rpc.vr` | Connect-RPC（與 gRPC 線路相容）—— 17 種狀態碼加上 HTTP 對應加上 `rpc_unary()`。 |
| `arena_pool` | `core/net/weft/arena_pool.vr` | 具備 RAII 釋放即重置（reset-on-drop）的單次請求競技場（arena）租約；由 CBGR（基於權能與世代的參考）支援的 O(1) 世代失效機制。 |
| `bufpool` | `core/net/weft/bufpool.vr` | 固定槽位位元組緩衝區池（`BufferPool`、仿射型別 `BufferHandle`），支援 Linux `register_with_iouring` / `unregister_iouring`，並於其他目標平台提供一般緩衝池槽位。 |
| `backpressure` | `core/net/weft/backpressure.vr` | `ConcurrencyLimitLayer`、`RateLimitLayer`、`LoadShedLayer`、`CoDelLayer`（基於駐留時間的准入控制）、租戶公平調度 `WfqLayer`。 |
| `adaptive` | `core/net/weft/adaptive.vr` | `AdaptiveConcurrencyLayer` —— Vegas 演算法移植實作。 |
| `timeout` | `core/net/weft/timeout.vr` | `TimeoutLayer.ms(N)` 單次請求期限傳播。 |
| `tracing` | `core/net/weft/tracing.vr` | W3C Trace Context 傳播、`TracingLayer`。 |
| `metrics` | `core/net/weft/metrics.vr` | Prometheus 文字格式登錄檔、標準 RPS / 延遲直方圖 / 連線計數指標。 |
| `metrics_otlp` | `core/net/weft/metrics_otlp.vr` | OTLP/gRPC + OTLP/HTTP+JSON 推送匯出器、尾部取樣勾點、範例（exemplar）附加。 |
| `health` | `core/net/weft/health.vr` | 存活狀態（liveness）、已登錄的就緒檢查與關閉權杖。 |
| `refined_routes` | `core/net/weft/refined_routes.vr` | `PathRefinement<T>` 與工廠函式（`int_between`、`text_one_of`、`slug`）以及提取器（`refined_path_int`、`refined_path_text`）。 |
| `spiffe` | `core/net/weft/spiffe.vr` | `Principal`、`SpiffeAuthLayer<P>`（JWT / mTLS）、`TrustBundleProvider`。 |
| `dst` | `core/net/weft/dst.vr` | 確定性模擬測試（DST）原語 —— `TestClock`、`SeededRng`、`SimNetworkConfig`、`TaskSchedule`、`WeftSimulator`。 |
| `wasm_filter` | `core/net/weft/wasm_filter.vr` | `WasmFilter.load_from_bytes` 會檢查最小標頭長度與 Wasm 魔術位元組。此層會計算呼叫次數並將每個請求轉發給其內部處理器，同時保留其錯誤型別。目前不支援模組執行與資源限制強制執行。 |

**總計：** 由 `core/net/weft/mod.vr` 重新匯出 33 個 weft 子模組，另加 `core/net/proxy/` —— L7 反向代理工具組（見下文）。

## 存活與就緒狀態 {#liveness-and-readiness}

`health_handlers(readiness)` 會建立一個存活處理器（liveness handler）與一個就緒處理器（readiness handler）。存活處理器會回傳帶有 `ok` 的 HTTP 200。當所有已登錄的檢查皆成功且每個綁定的取消權杖皆處於啟用狀態時，就緒處理器會回傳 200。當任一檢查失敗或進入關閉流程時，則會回傳 503。

請使用 `readiness.add(check)` 登錄相依項目。該檢查須實作 `ReadinessCheck`，並提供用於取得目前狀態的 `is_ready()` 以及用於診斷的 `name()`。單次就緒回應會對每個檢查取樣一次。其文字主體會依登錄順序列出每個檢查的名稱與結果。在探測期間新增的檢查會參與下一次探測。登錄檔會在呼叫檢查之前釋放其互斥鎖，因此暫停中的應用程式檢查可與新的登錄項目共存。

`clone_handle()` 會共用登錄項目與關閉狀態。`bind_to_shutdown(&token)` 會立即開始觀察該權杖，包含該權杖已被取消的情況。正在排空（draining）的回應會以 `draining=true` 開頭。已登錄的實作必須在登錄函式回傳後仍擁有其所需的資料。

## `core.net.proxy` — L7 反向代理工具組 {#core-net-proxy-l7-reverse-proxy-kit}

| 檔案 | 用途 |
|---|---|
| `core/net/proxy/upstream_pool.vr` | 具備汰除原則的連線重複使用池。 |
| `core/net/proxy/health_check.vr` | 透過 `HEAD /healthz` 進行的主動與被動探測。 |
| `core/net/proxy/loadbalancer.vr` | 輪詢（Round-robin）/ 隨機 / 加權最少連線（Weighted Least-Conn）。 |
| `core/net/proxy/circuit_breaker.vr` | 三狀態 Hystrix 風格斷路器。 |
| `core/net/proxy/retry.vr` | 具備預算上限的有界重試。 |
| `core/net/proxy/rate_limit.vr` | 租戶感知權杖桶（token bucket）。 |

## 20 行內的 Hello world {#hello-world-in-20-lines}

```verum
@runtime(work_stealing)
mount core.net.weft.{Router, Method, WeftApp, WeftRequest, resp_ok, resp_text};
mount core.net.http.{Response, StatusCode};

async fn hello(_req: WeftRequest) -> Response {
    // `resp_ok()` 與 `resp_text(...)` 位於 `core.net.weft.response_ext`，
    // 並封裝了 `Response.new(StatusCode.ok())`。
    resp_ok()
}

// 路徑參數可透過 `WeftRequest`（`path_param`、`path_param_int`、`query_param`）讀取，
// 或經由 `core.net.weft.handler` 中的輔助提取器（`path_text`、`path_int`）取得。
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

    // `bind` 會回傳 `Result<Server<H>, Text>` — 請先解包再呼叫 `serve`。
    let outcome = match WeftApp.new(app).bind("0.0.0.0:8080") {
        Result.Ok(server) => server.serve().await,
        Result.Err(e)     => Result.Err(e),
    };
    if let Result.Err(e) = outcome {
        eprintln(&f"server stopped: {e}");
    }
}
```

:::note{title="Weft 處理器應回傳哪種 `Response`"}

`core/net/weft/mod.vr` 會重新匯出 `core.net.http`：

```verum
public mount core.net.http.{Response, StatusCode, Method, Headers, Version};
```

請使用 `core.net.http.Response` 的建構方法——搭配 `StatusCode.ok()` 使用 `Response.new(status)`、`.status(code)`、`.body(bytes)`、`.header(name, value)`——或使用 `core.net.weft.response_ext` 的獨立函式（`resp_ok()`、`resp_text(body)`、`resp_json(body)`、`resp_status(status)`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`）來建立回應。`Response` 本身並沒有 `Response.ok(...)` 或 `Response.text(...)` 靜態建構子；請勿將其與 `core.net.h3.request` 中接收 `List<Byte>` 的獨立 HTTP/3 回應型別 `H3Response.ok(body)` 混淆。
:::

## 具備相依性注入、驗證與錯誤處理的 REST API {#rest-api-with-di-validation-errors}

```verum
@runtime(work_stealing)
mount core.net.weft.*;
mount core.runtime.{SupervisorHandle, ChildSpec};
// `SupervisorConfig` 是 `SupervisorHandle.root` 的參數型別；
// 請從 `core.runtime.supervisor` 掛載它。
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
            // `resp_bad_request()` 不接受參數；請透過 `resp_with_body_text`
            // 附加回應主體。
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
    // `layer` 屬於 `ServiceBuilder`，而非 `Router`：路由器是最內層的服務，
    // 由建構器在外層包裹它。
    let router = Router.new()
        .route("/users/:id", Method.Get, get_user);

    let app = ServiceBuilder.new(router)
        .layer(TracingLayer.new())
        .layer(TimeoutLayer.ms(5000))
        .layer(RateLimitLayer.new(1000, 100))     // rps, burst
        .layer(SpiffeAuthLayer.jwt(load_trust_bundles()))
        .build();

    // `SupervisorHandle` 是具體的監督者控制代碼（`root` 用於樹的頂層，
    // `new` 用於子樹）。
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

## 五項核心特色能力 {#five-distinguishing-capabilities}

這五根架構支柱共同組合成單一伺服器框架：

### 1. 精化型別路由 {#1-refinement-typed-routes}

`core.net.weft.refined_routes` 透過 `PathRefinement<T>`、工廠建構子（`int_between`、`text_one_of`、`slug`）以及受檢提取器（`refined_path_int`、`refined_path_text`），將 URL 擷取片段的提取銜接至 Verum 的精化型別：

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
    // 一旦成功提取，依賴 `ValidApiVersion` 與 `UserId` 的下游程式碼
    // 即在靜態層面滿足精化述詞。
    serve_user(version, id).await
}
```

### 2. 具計算屬性型別的中介軟體 {#2-effect-typed-middleware}

計算屬性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Spawns`、`FFI`）皆由編譯器推斷。`TracingLayer` 在其組合邏輯中必須為 `Pure`——若在 `wrap` 中暗中執行資料庫呼叫，便會滲漏進計算屬性集合並在編譯期遭拒絕。

### 3. 請求競技場租約 {#3-request-arena-leases}

`ArenaPool.acquire()` 會回傳一個 `ArenaLease`。該池的複製品會共用同一份可用清單與計數器。租約擁有其競技場（arena），而 `arena_mut()` 會在該租約的生命週期內借用它。

釋放租約會重置其已用空間並遞增其世代編號。若可用清單仍有空間，下一個請求便可重複使用該競技場。當清單為空時進行取得操作，則會建立另一個競技場並遞增 `bursts_total()`。當多餘競技場的租約歸還時，緩衝池會將其銷毀。

#### 固定緩衝區租約 {#fixed-buffer-leases}

`BufferPool` 擁有一塊固定且已零初始化的位元組配置。其設定的槽位數量必須為正數，每個槽位至少須容納 4096 位元組，且總大小必須符合 `Int` 範圍。一旦所有槽位皆已租出，`acquire()` 會回傳 `Maybe.None`。釋放控制代碼會使其槽位再次可用。

該池會為每個取得的槽位核發一個仿射型別 `BufferHandle`。將控制代碼指派給另一個繫結會轉移租約。透過借用該控制代碼可檢視或寫入槽位。當其擁有者離開作用域時，槽位便會再次變為可用。

`BufferHandle.slot()` 會提供配置內的位元組偏移量與長度。`handle.write_at(data)` 會從輸入切片複製資料至槽位開頭，並回傳複製的位元組數（上限為槽位長度）。它接受對控制代碼的共享參考。呼叫端可在複製完成後重複使用或修改輸入資料。`build_iovecs()` 會依偏移量遞增順序為每個槽位回傳一個描述子。在使用這些描述子的 I/O 操作處於作用中期間，請保持該池存活。在 Linux 上，請先從同一個驅動程式取消登錄固定緩衝區，再釋放該池。

### 4. 以監督者樹作為根架構 {#4-supervision-tree-as-the-root-architecture}

`core.runtime.supervisor` 提供了完整的 OTP 策略（OneForOne / OneForAll / RestForOne）以及型別安全的 `ChildSpec` API。在 BEAM 生態系之外，大多數伺服器框架依賴手動 panic 復原（例如 Rust 中 Tokio 的 `JoinError::Panic`；Verum 自身的變體則為 `JoinError.Panicked`）。

### 5. Nursery 作用域連線 {#5-nursery-scoped-connections}

每條連線都是一個 `core.async.nursery`。所有相關任務（讀取器、寫入器、心跳、每個串流的多工處理）皆為其子任務。該取消樹從建構上即防止游離任務的存活期超過連線本身。

## 效能目標 {#performance-targets}

| 工作負載 | 目標 |
|---|---|
| 純文字 RPS（1 核心，1 連線） | >= 180k RPS |
| 純文字 RPS（56 核心，5000 連線） | >= 20 M RPS |
| Echo TCP 延遲 p50 / p99 | <= 20 us / <= 80 us |
| TLS 1.3 交握（冷啟動） | <= 2.5 ms |
| TLS 1.3 恢復（0-RTT） | <= 500 us |
| HTTP/2 多工（1000 串流） | >= 1.5 M req/s |
| WebSocket 扇出（100k 訂閱者，1 msg/sec） | <= 50 ms p99 端對端 |
| 每條閒置連線記憶體 | <= 8 KB |
| 1M req/s 負載下的優雅重啟 | 0 遺失 |

## 一致性狀態 {#conformance-status}

覆蓋範圍依 API 與後端記錄於[網路驗證指南](/zh-tw/docs/verification/networking)與[一致性清單](https://github.com/verum-lang/verum/blob/main/core-tests/INVENTORY.md)。Weft、QUIC、TLS 與 HTTP 協定測試套件各有不同的開放路徑；單一框架的通過百分比會掩蓋這些差異。評估本頁範例時，請同時參考上述監聽器與關閉流程的限制。

## Tier-0 直譯器網路功能 {#tier-0-interpreter-networking}

直譯器透過儲存於執行緒區域合成檔案描述子登錄檔中的 OS socket，實作了 `__tcp_*_raw` 與 `__udp_*_raw`。指令碼可透過這些內建原語綁定連接埠並提供流量服務：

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

完整的 Weft 堆疊——經由 `core/net/tcp.vr` 加上 io-engine 非同步層——是透過 AOT 編譯執行；目前不支援透過 `syscall_raw` 模擬的 Tier-0 系統呼叫（`accept4`、`read`、`write`）。

## 相關文件 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Handler 與 FromRequest 提取器](./handler)
- [Router](./router)
- [`stdlib/net/quic/`](/zh-tw/docs/stdlib/net/quic/)
- [`stdlib/net/tls/`](/zh-tw/docs/stdlib/net/tls/)
- [`stdlib/net/http2/`](/zh-tw/docs/stdlib/http2)
- [`stdlib/net/http3/`](/zh-tw/docs/stdlib/net/http3/)
