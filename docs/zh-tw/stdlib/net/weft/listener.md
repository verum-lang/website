---
sidebar_position: 5
title: "監聽器 — 接受迴圈、兩階段關閉、SO_REUSEPORT"
description: "具備共用接受迴圈的 TCP 監聽器、支援純文字 HTTP/1.1 與 TLS 變體的 ConnectionRunner 協定、優雅排空與強制停止、每連線任務隔離，以及並行預算強制執行。"
status: partial
status_detail: "core-tests/net/weft/listener 已於直譯器下通過，涵蓋 ListenerConfig 建構器、ConnectionLimiter RAII 釋放與 PerIpLimiter 上限控制；完整的原生通訊端服務與優雅關閉仍須另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/zh-tw/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

監聽器負責管理綁定（bind）／接受（accept）的生命週期。每條連線的行為可透過 `ConnectionRunner` 協定進行插拔替換，因此同一套接受迴圈就能驅動純文字 TCP（`Server<H>.serve()`）、TLS 終止（透過 `TlsHttp1Runner<H>` 的 `Server<H>.serve_tls(tls)`）以及事前已知（prior-knowledge）HTTP/2 明文（透過 `Http2cRunner<H>` 的 `Server<H>.serve_h2c(limits)`）等變體，無需任何重複程式碼。

原始碼：`core/net/weft/listener.vr`。

## 快速入門 {#quick-start}

設定具備優雅排空計時、`SO_REUSEPORT` 以及每 IP 並行上限的 `ListenerConfig`：

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## API 摘要 {#api-summary}

| 符號 | 角色 | 關鍵行為 |
|---|---|---|
| `ListenerConfig` | 接受迴圈與排空組態 | `default()` 設定 10,000 最大連線數、30 秒排空寬限期、每 IP 100 條連線上限；建構器包含 `with_drain_grace_ms`、`with_reuseport`、`with_per_ip_max`、`with_io_uring_strategy`。 |
| `ConnectionRunner` | 可插拔的每連線協定 | `run(&self, stream, peer)` 驅動已接受的連線；當預算耗盡時，`refuse_overloaded(&self, stream)` 拒絕連線。 |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | 內建協定執行器 | 純文字 HTTP/1.1（過載時產生以 1 秒為上限的 `503` 寫入任務）、TLS 終止 HTTP/1.1 與事前已知 h2c 骨架（目前回傳 `501 Not Implemented`）。 |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | 並行預算原語 | 全域與每 IP 作用中連線計數器，在卸除（drop）時透過 RAII 釋放。 |

:::caution{title="監聽器與關閉覆蓋率"}

聚焦的直譯器與原生控制測試透過 `Shared<AtomicBool>` 與 `Shared<AtomicInt>` 保留了儲存值。這些原子操作檢查並不足以證明完整的監聽器、取消或關閉生命週期。

直譯器 HTTP 控制測試涵蓋了二進位回應、標頭期限以及讀取前的取消。Mutex guard 生命期仍未完整，而原生的取消傳播與端到端服務仍需另外驗證。請將下方 API 視為受限於上述範圍的契約；詳情請參閱[非同步後端覆蓋率](/zh-tw/docs/stdlib/async#backend-coverage)與[guard 生命期](/zh-tw/docs/language/async-concurrency#mutex-rwlock)。
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` 採用 10,000 條連線上限、預設 HTTP/1 連線設定、30 秒排空寬限期，以及每 IP 100 條連線的上限。`max_connections()` 用於讀取已設定的連線上限。

在 `WeftApp` 上，`with_max_connections(n)`、`with_connection_config(cfg)` 與 `with_listener_config(cfg)` 用於設定連線預算與每連線設定（`listener_config()` 借用產生的組態）。在 `ListenerConfig` 上，`with_drain_grace_ms`、`with_reuseport`、`with_per_ip_max` 與 `with_io_uring_strategy` 分別用於設定優雅關閉、連接埠共用、每對端上限以及 Linux 接受策略選取。

## `ConnectionRunner` — 可插拔的每連線策略 {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// 驅動一個已接受的連線直到完成。擁有該串流的所有權。
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// 因監聽器層級預算耗盡而拒絕連線。
    /// 在接受迴圈內同步呼叫；執行於接受任務上，而非新產生的任務。
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

實作者負責決定：

- 是否將通訊端（socket）包覆於 TLS 或其他傳輸層中，
- 使用哪種協定進行通訊（HTTP/1.1、透過 ALPN 協商的 HTTP/2、WebSocket），
- 當因過載而拒絕用戶端時應回覆什麼訊息。

標準程式庫內建兩種 HTTP/1.1 實作者：

- `PlainHttp1Runner<H>` — 純文字 HTTP/1.1，過載時以精簡的 `503 Service Unavailable` 拒絕。
- `TlsHttp1Runner<H>` — 在進入 HTTP/1.1 之前先將串流包覆於 TLS，過載時直接靜默捨棄通訊端（無法使用純文字通訊）。

另有 `Http2cRunner<H>` 用於事前已知（prior-knowledge）HTTP/2 明文連線（直接讀取 24 位元組的 HTTP/2 用戶端前言；目前為不派發 `app` 而直接回覆 `501 Not Implemented` 的骨架）。

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` 實作了 `ConnectionRunner`、`Clone`，以及（當 `H: Send + Sync` 時）`Send` 與 `Sync`。`run` 會呼叫來自 `core.net.weft.connection` 的 `serve_http1`。`refuse_overloaded` 則會產生一個帶有 1,000 ms 逾時的分離（detached）任務，以寫入固定的 `503 Service Unavailable` 回應而不阻塞新的接受請求。

## `accept_loop` — 所有 Weft 伺服器變體的共用核心 {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

對執行器進行泛型化 — 透過單態化（monomorphisation）實現零成本多型，熱路徑上沒有裝箱（boxed）的協定物件。迴圈流程如下：

1. 檢查取消權杖；若已取消則跳出迴圈。
2. 檢查 `draining` 旗標；若已請求排空則跳出迴圈。
3. 呼叫 `listener.accept_cancellable(&token)`。若發生取消以外的錯誤（如 `EMFILE` 等），則休眠 10 ms 後重試。
4. 成功接受後，接受迴圈會在自身的映射表中查詢對端位址，先取得一個每對端插槽（per-peer slot），再取得一個全域連線插槽。被拒絕的連線會送往 `runner.refuse_overloaded`。
5. 連線任務會收到它的票券（ticket）與共用處理器的執行器。卸除票券即會釋放計數器。對端映射表則保留在接受迴圈內。

迴圈結束後進入排空階段：等待既有連線完成，最長等候 `drain_grace_ms`（基於輪詢，每 50 ms 檢查一次）。

## `Server<H>` — 純 TCP HTTP/1.1 伺服器 {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// 綁定 TCP 監聽器並以指定的處理器包覆。
    /// 會遵循 config.reuseport 設定。
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// 優雅排空：停止接受新連線，並通知 keep-alive 連線
    /// 在下一次回應標記 `Connection: close`。
    public fn begin_drain(&self)

    /// 完整關閉：執行排空並觸發權杖取消。執行中的處理器
    /// 會在下一個 await 點感知到取消。
    public fn shutdown(&self)

    /// 持續執行純文字 HTTP/1.1，直到權杖觸發或監聽器排空。
    public async fn serve(self) -> Result<(), Text>

    /// 使用 `TlsHttp1Runner<H>` 執行 TLS 終止 HTTP/1.1。
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// 使用 `Http2cRunner<H>` 執行事前已知 HTTP/2 明文。
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## WebSocket 連線 {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` 會取得單一處理器的所有權。每條被接受的連線都會將自身的 `WsSession` 傳入該處理器的 `on_connect` 方法。因此，儲存在處理器內的計數器能夠觀測到該伺服器所服務的每一個連線階段。處理器型別必須實作 `WsHandler`、`Send` 與 `Sync`，且滿足 `'static`。它可以持有未實作 `Clone` 的狀態。

## 兩階段關閉 {#two-phase-shutdown}

階段 1 — `begin_drain()`：

- `draining` 旗標切換為 `true`。
- 接受迴圈會在每次迭代頂端檢查該旗標並跳出。
- 現有的 keep-alive 連線會在下一則 HTTP/1.1 訊息時偵測到該旗標，並在回應上標記 `Connection: close`，讓用戶端在完成這最後一次往返後乾淨地斷開連線。

階段 2 — `shutdown()`：

- 呼叫 `begin_drain()`。
- 取消該取消權杖。
- 執行中的連線任務會透過複製的監聽器權杖，在下一個可感知取消的 `.await` 點觀察到取消訊號。
- 在以 50 ms 間隔輪詢最多 `drain_grace_ms` 之後，即使分離的連線任務尚未結束，`accept_loop` 仍會回傳 `Result.Ok(())`。

這兩個階段為維運人員提供了選擇：溫和排空（不收新連線、完成進行中請求）或強制停止（給予寬限期後取消一切）。

## `SO_REUSEPORT` 藍綠交接 {#soreuseport-blue-green-handoff}

當使用 `.with_reuseport(true)` 設定時（`ListenerConfig.reuseport` 為私有），`ListenerConfig.bind_listener` 會透過 `TcpListener.bind_reuseport` 進行綁定，允許多個程序綁定同一個連接埠。模式如下：

1. 新程序以 `reuseport: true` 啟動。舊程序與新程序同時接受連線。
2. 新程序宣告就緒，舊程序開始排空。
3. 舊程序將所有現有連線排空後結束執行。
4. 此時新程序完全接管該連接埠。

零連線遺失，且監聽器無任何空窗期。

對於 QUIC / UDP，對應的模式是使用 eBPF 連線 ID 路由器，使現有 QUIC 連線繼續導向舊程序，而新連線則導向新程序。此 QUIC 的 eBPF 連線 ID 路由支援尚未實作。

## 取消傳播 {#cancellation-propagation}

一條連線的生命週期受以下條件約束：

- 監聽器層級的取消權杖（`shutdown()`），
- 由 `serve_http1` 內部的 `read_until` 強制執行的每連線 `ConnectionConfig.idle_deadline_ms`，
- 每請求的 `TimeoutLayer.ms(N)`，
- 協定層級錯誤（RST、GOAWAY）。

監聽器的權杖會複製到每個產生的連線任務中。當監聽器層級的權杖被取消時，所有現有連線都會在下一個 `.await` 時看見取消訊號 — `read_cancellable`、`write_cancellable`、通道接收、計時器等待 — 全數都會檢查該權杖。這些是預期的傳播邊界；完整的原生關閉與清理正確性仍受限於前述的覆蓋率範圍。

## 已知限制 {#known-limitations}

- 聚焦的原子操作與直譯器 HTTP 控制測試並不足以證明完整的原生服務或關閉正確性（請參閱上方的注意區塊）。
- Linux 上的 `io_uring` 多次觸發接受（multi-shot accept）、已註冊的固定緩衝區與零拷貝傳送需要額外的核心內建函式（intrinsics）。
- 用於零中斷藍綠 UDP/QUIC 重啟的 eBPF 連線 ID 路由尚未實作。

## 相關文件 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [連線 — HTTP/1.1 管線](./connection)
- [WeftApp](./overview)
