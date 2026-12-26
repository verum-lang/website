---
title: "QUIC 伺服器"
description: "使用 TLS 1.3 憑證繫結 QuicListener、接受並行 QUIC 連線與多工串流、處理資料報，以及匯出端點度量指標。"
locale: "zh-tw"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/zh-tw/docs/cookbook/quic-server"
---

# QUIC 伺服器 {#quic-server}

使用來自 `core.net.quic` 的 `QuicConfig.server()` 與 `QuicListener`，即可透過純 Verum 實作的 TLS 1.3 終止功能，在 UDP 上接受符合 RFC 9000 / RFC 9001 規範的 QUIC v1 連線。針對 HTTP/3 服務，請改為建構於 [`HTTP/3 伺服器`](/zh-tw/docs/cookbook/h3-server) 之上。

## 載入憑證並繫結 `QuicListener` {#load-credentials-and-bind-quiclistener}

透過 `core.io.file.read_to_string` 載入 PEM 憑證（或透過 `Certificate.from_pem_chain` 載入憑證鏈）與私密金鑰，將它們附加至 `QuicConfig.server()`、組態 ALPN 與流量控制上限，並繫結至 UDP `SocketAddr`：

```verum
mount core.io.file.{read_to_string};
mount core.net.addr.{SocketAddr};
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConfig, QuicConnection,
    QuicError, QuicListener, QuicStream, StreamDirection,
};
mount core.security.x509.credential.{Certificate, PrivateKey};
mount core.time.duration.{Duration};

fn build_server_config(cert_path: &Text, key_path: &Text) -> Result<QuicConfig, Text> {
    let cert_pem = read_to_string(cert_path).map_err(|e| f"read cert: {e}")?;
    let key_pem  = read_to_string(key_path).map_err(|e| f"read key: {e}")?;

    let certs = Certificate.from_pem_chain(&cert_pem).map_err(|e| f"parse cert: {e}")?;
    let key   = PrivateKey.from_pem(&key_pem).map_err(|e| f"parse key: {e}")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let mut config = QuicConfig.server()
        .with_private_key(key)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_streams_bidi(128)
        .with_max_idle_timeout(Duration.from_secs(30))
        .with_datagrams(true);

    for cert in certs {
        config = config.with_certificate(cert);
    }
    Result.Ok(config)
}

async fn run_quic_echo_server(bind_addr: &Text, config: QuicConfig) -> Result<(), Text> {
    let addr = SocketAddr.from_text(bind_addr).map_err(|e| f"addr: {e}")?;
    let listener = QuicListener.bind(&addr, config)
        .await
        .map_err(|e| f"bind: {e}")?;

    print(f"QUIC listening on {listener.local_addr()}");

    nursery(on_error: wait_all) {
        loop {
            match listener.accept().await {
                Result.Ok((conn, peer)) => {
                    spawn handle_connection(conn, peer);
                }
                Result.Err(QuicError.Closed) => break,
                Result.Err(err) => {
                    print(f"accept error: {err}");
                }
            }
        }
    }
    Result.Ok(())
}
```

`QuicListener` 是 `affine` 資源，當其離開作用域時，`Drop` 實作會自動關閉底層監聽器並釋放其 UDP socket。

## 處理連入的串流與資料報 {#handle-incoming-streams-and-datagrams}

每條已接受的 `QuicConnection` 會透過 `conn.next_event().await` 傳遞多工串流與 RFC 9221 資料報。在逐連線的 `nursery` 內為每個 `IncomingStream` 產生一個子任務，讓獨立的串流得以推進而不會發生隊頭阻塞（head-of-line blocking）：

```verum
async fn handle_connection(conn: QuicConnection, peer: SocketAddr) {
    nursery(on_error: wait_all) {
        loop {
            match conn.next_event().await {
                Result.Ok(ConnectionEvent.HandshakeCompleted) => {}
                Result.Ok(ConnectionEvent.IncomingStream(stream)) => {
                    match stream.direction() {
                        StreamDirection.Bidirectional => {
                            spawn echo_bidi_stream(stream);
                        }
                        StreamDirection.Unidirectional => {
                            spawn drain_uni_stream(stream);
                        }
                    }
                }
                Result.Ok(ConnectionEvent.DatagramReceived(data)) => {
                    let _ = conn.send_datagram(data.as_slice()).await;
                }
                Result.Ok(ConnectionEvent.PeerClosed { code, reason }) => {
                    print(f"{peer} closed ({code}): {reason}");
                    break;
                }
                Result.Ok(ConnectionEvent.Closed) => break,
                Result.Err(err) => {
                    print(f"{peer} error: {err}");
                    break;
                }
            }
        }
    }
}

async fn echo_bidi_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) => {
                let _ = stream.finish().await;
                break;
            }
            Result.Ok(n) => {
                if stream.write_all(&buf[..n]).await.is_err() {
                    let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
                    break;
                }
            }
            Result.Err(_) => break,
        }
    }
}

async fn drain_uni_stream(stream: QuicStream) {
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        match stream.read(&mut buf[..]).await {
            Result.Ok(0) | Result.Err(_) => break,
            Result.Ok(_) => {}
        }
    }
}
```

## 優雅關閉與錯誤處理 {#graceful-close-and-error-handling}

使用應用程式錯誤碼與原因字串明確關閉個別連線：

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

在處理逐串流錯誤時，比對 `QuicError.StreamReset { stream_id, code }` 以處理對端中止串流而不致中斷其餘連線；相對地，`QuicError.IdleTimeout`、`QuicError.StatelessReset`、`QuicError.TransportError` 與 `QuicError.Closed` 則表示連線本身已經終止。

## 底層傳輸參數與 `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

若要在不依賴即時 socket 的情況下獨立檢視或編碼 RFC 9000 §18 伺服器傳輸參數，請使用 `TransportParams.server_defaults()` 與 `core.net.quic.transport_params.encode`：

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

預設伺服器通告佔用 53 個位元組：10 MiB 的連線接收視窗、每條串流 1 MiB、雙向與單向各 128 條串流、30 秒閒置逾時，以及 4 個啟用連線 ID 的上限。

針對自訂簽章後端（例如硬體安全模組 HSM），`core.net.quic.api` 中的 `QuicServerOptions.from_cert(chain, signer)` 接收一條由葉憑證優先排列的 DER 憑證鏈（`List<List<Byte>>`）與一個 `Heap<dyn CertSigner>`（`core.net.tls13.handshake.server_sm`），並提供 `.with_alpn(protocols)` 與 `.transport_params()`。

:::note{title="QuicListener 與 core.net.quic.api.QuicServer 的差異"}

請使用 `core.net.quic.QuicListener.bind`（如上所示）來繫結即時的 UDP + TLS 1.3 QUIC 伺服器。另一組獨立的 `core.net.quic.api.QuicServer` 外觀介面雖然會透過 `SocketAddr.from_text` 解析位址，但因其實作尚未將監聽器傳輸層掛鉤接線至 UDP 執行期，故會回傳 `QuicServerError.Bind`；在 `QuicServer` 上呼叫 `accept()` 會回傳 `QuicServerError.Closed`，而 `accept_loop(handler)` 則會於收到 `QuicServerError.Closed` 時停止。

:::

## 可觀測性 {#observability}

維護一個 `EndpointStats` 值（`core.net.quic.stats`）來彙整各連線快照與端點計數器（`EndpointCounter.ConnectionsOpened`、`ConnectionsClosed`、`StatelessResetsEmitted`、`VersionNegotiationsSent`、`RetriesEmitted`、`AmplificationLimitHits`、`DatagramsDroppedUntracked`）。使用 `render_endpoint` 轉譯為 Prometheus 文字格式：

```verum
mount core.net.quic.stats.{EndpointCounter, EndpointStats, QuicStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn record_closed_connection(
    endpoint: &mut EndpointStats,
    final_stats: &QuicStats,
    closed_total: UInt64,
    active: UInt64,
) -> Text {
    endpoint.merge_connection(final_stats);
    endpoint.set_counter(EndpointCounter.ConnectionsClosed, closed_total);
    endpoint.set_active_connections(active);
    render_endpoint(endpoint)
}
```

`render_endpoint` 會輸出前綴為 `verum_quic_endpoint_*` 的端點層級序列，隨後附上標記為 `conn="aggregate"` 的彙整連線度量指標。

## 延伸閱讀 {#see-also}

- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — 模組參考手冊。
- [傳輸參數](/zh-tw/docs/stdlib/net/quic/transport-params) — 伺服器在 `EncryptedExtensions` 中所通告的內容。
- [TLS 1.3 交握](/zh-tw/docs/stdlib/net/tls/handshake) — 驅動每次交握的伺服器狀態機。
- [QUIC 用戶端](/zh-tw/docs/cookbook/quic-client) — 從用戶端建立連線並開啟串流。
- [HTTP/3 伺服器](/zh-tw/docs/cookbook/h3-server) — 透過 QUIC 提供 HTTP/3 與 Weft 應用程式服務。
