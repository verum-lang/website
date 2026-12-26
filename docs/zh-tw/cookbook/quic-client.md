---
title: "QUIC 用戶端"
description: "透過 UDP 與 TLS 1.3 連線至 QUIC v1 伺服器、開啟多工串流、交換資料報、處理錯誤並匯出指標。"
locale: "zh-tw"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/zh-tw/docs/cookbook/quic-client"
---

# QUIC 用戶端 {#quic-client}

Verum 的純 Verum QUIC 傳輸實作（`core.net.quic`）直接在 UDP 之上實作了 RFC 9000、RFC 9001（TLS 1.3 金鑰排程與交握）與 RFC 9002（封包遺失偵測與壅塞控制）。使用 `QuicConfig` 與 `QuicConnection` 建立即時用戶端連線，並使用 `core.net.quic.transport_params` / `core.net.quic.stats` 進行線路層級參數檢查與 Prometheus 可觀測性輸出。

## 在雙向串流上連線並交換位元組 {#connect-and-exchange-bytes-on-a-bidirectional-stream}

使用 `QuicConfig.client(server_name)` 建構用戶端組態（預設啟用對端憑證驗證）、選擇 ALPN 協定與流量控制上限、解析對端 `SocketAddr`，並透過 `QuicConnection.connect(&peer, config).await?` 建立連線：

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // 對端已傳送 FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

主要的 `QuicConfig` 用戶端建構器方法：

| 建構器 | 效果 |
| --- | --- |
| `QuicConfig.client(server_name)` | 具有 SNI `server_name`、`verify_peer = true`、30 秒閒置逾時與 16 MiB 連線視窗的用戶端角色。 |
| `.with_alpn(&[Text])` | 附加 ALPN 協定識別碼（例如 `&["h3"]` 或 `&["my-rpc"]`）。 |
| `.with_verify_peer(Bool)` | 啟用或停用對端憑證驗證（正式環境請保持為 `true`）。 |
| `.with_initial_max_data(UInt64)` | 以位元組為單位的連線層級接收流量控制視窗。 |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | 本地開啟的雙向串流之初始接收視窗。 |
| `.with_initial_max_streams_bidi(UInt64)` | 對端發起的並行雙向串流數量上限。 |
| `.with_max_idle_timeout(Duration)` | 連線閒置逾時（同時限制交握完成時間）。 |
| `.with_datagrams(Bool)` | 通告支援 RFC 9221 不可靠資料報（datagram）。 |
| `.with_early_data(Bool)` | 在支援的情況下啟用 0-RTT 早期資料。 |

可使用 `conn.local_addr()`、`conn.peer_addr()` 與 `conn.is_established()` 檢查目前活躍的端點狀態。

## 單向串流與串流終止 {#unidirectional-streams-and-stream-termination}

對於無須在同一串流上回傳回應的單向（fire-and-forget）控制或遙測訊息，請使用 `conn.open_uni_stream().await?`。每個 `QuicStream` 提供 `stream_id()`、`direction()`（`StreamDirection.Bidirectional` 或 `StreamDirection.Unidirectional`）、`write(&[Byte])`、`write_all(&[Byte])`、`read(&mut [Byte])`、`finish()`、`reset(code)`（`RESET_STREAM`，中止傳送端）與 `stop_sending(code)`（`STOP_SENDING`，中止接收端）：

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## 連線事件與不可靠資料報（RFC 9221） {#connection-events-and-unreliable-datagrams-rfc-9221}

在 `QuicConfig` 上使用 `.with_datagrams(true)` 啟用資料報，並透過 `conn.send_datagram(bytes).await?` 傳送酬載。透過輪詢 `conn.next_event().await?` 接收對端發起的串流、傳入的資料報與生命週期通知：

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## 錯誤處理 {#error-handling}

`core.net.quic.QuicError` 區分連線建立失敗、RFC 9000 §20 傳輸層錯誤（`TransportErrorCode`）、應用程式層級關閉與重設代碼（`ApplicationErrorCode`），以及逾時：

| `QuicError` 變體 | 意義 |
| --- | --- |
| `ConnectionRefused(Text)` | 對端或本地工作階段表拒絕連線。 |
| `HandshakeFailed(Text)` | TLS 1.3 交握或憑證驗證失敗。 |
| `TransportError { code, frame_type, reason }` | 帶有 `TransportErrorCode` 與觸發訊框型別的 RFC 9000 §20.1 傳輸錯誤。 |
| `ApplicationError { code, reason }` | 對端使用 `ApplicationErrorCode` 關閉連線。 |
| `StreamReset { stream_id, code }` | 對端透過 `RESET_STREAM` 重設 `stream_id`。 |
| `IdleTimeout` | 交握或閒置計時器在對端無進展下到期。 |
| `StatelessReset` | 收到來自對端的無狀態重設權杖（RFC 9000 §10.3）。 |
| `VersionMismatch` | 對端不支援 QUIC v1。 |
| `InvalidTransportParameter(Text)` | 格式錯誤或超出範圍的對端傳輸參數。 |
| `Closed` | 嘗試對已關閉的連線或串流執行操作。 |

## 低階傳輸參數與 `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

當需要直接編碼或驗證 QUIC 傳輸參數（RFC 9000 §18）時，請使用 `core.net.quic.transport_params.{TransportParams, encode, decode}` 或 `core.net.quic.api.QuicClientOptions`：

- `QuicClientOptions.default()` 會建構 TLS 1.3 提議與 `TransportParams.client_defaults()`，並使用空的信任存放區（`TrustStore.empty()`）。
- `QuicClientOptions.with_system_trust()` 載入系統信任錨點，而 `.with_alpn(protocols)`（`List<List<Byte>>`）則設定線路編碼（wire-encoded）的 ALPN 提議。

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

預設的用戶端通告佔用 53 個位元組：1 MiB 的連線接收視窗、每條串流 256 KiB、100 條雙向串流與 100 條單向串流、30 秒的閒置逾時，以及 2 個活躍連線 ID 的上限。

:::note{title="QuicConnection 與 core.net.quic.api.QuicClient 的差異"}

即時 UDP + TLS 1.3 QUIC 連線請使用 `core.net.quic.QuicConnection.connect`（如上所示）。另一個外觀介面 `core.net.quic.api.QuicClient` 會透過 `core.net.dns.resolve_async` 解析主機名稱（DNS 失敗時回報 `QuicClientError.Resolve`），並因傳輸掛鉤尚未連結至 UDP 執行期而回傳 `QuicClientError.Handshake`；對 `QuicClient` 呼叫串流、資料報與關閉函式則會回傳 `QuicClientError.Closed`。

:::

## 可觀測性 {#observability}

將觀測到的連線計數器與量表記錄在 `QuicStats` 快照中，並使用 `render_connection` 匯出 Prometheus 文字格式指標：

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

產生的樣本會帶有 `conn="conn-1"` 的連線標籤。

## 延伸閱讀 {#see-also}

- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — 模組參考與契約矩陣。
- [封包（Packets）](/zh-tw/docs/stdlib/net/quic/packets) — QUIC 線路格式。
- [傳輸參數（Transport parameters）](/zh-tw/docs/stdlib/net/quic/transport-params) — RFC 9000 §18 參數目錄。
- [QUIC 伺服器](/zh-tw/docs/cookbook/quic-server) — 接受 QUIC 連線與串流。
- [HTTP/3 用戶端](/zh-tw/docs/cookbook/h3-client) — 建構在 `QuicConnection` 之上的 HTTP/3 請求／回應 API。
