---
title: QUIC 服务器
description: 使用 TLS 1.3 凭据绑定 QuicListener，接受并发 QUIC 连接与多路复用流，处理数据报，并导出端点指标。
locale: "zh"
canonicalId: "cookbook/quic-server"
canonicalSha256: "6c341c54298f0f9a"
slug: "/zh/docs/cookbook/quic-server"
---

# QUIC 服务器 {#quic-server}

使用 `core.net.quic` 中的 `QuicConfig.server()` 和 `QuicListener` 在 UDP 上接受 RFC 9000 / RFC 9001 QUIC v1 连接，并由纯 Verum 实现的 TLS 1.3 终结握手。对于 HTTP/3 服务，请改用 [`HTTP/3 服务器`](/zh/docs/cookbook/h3-server)。

## 加载凭据并绑定 `QuicListener` {#load-credentials-and-bind-quiclistener}

使用 `core.io.file.read_to_string` 加载 PEM 证书（或通过 `Certificate.from_pem_chain` 加载证书链）与私钥，将其附加到 `QuicConfig.server()`，配置 ALPN 与流控限制，然后绑定一个 UDP `SocketAddr`：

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

`QuicListener` 是一个 `affine` 资源，其 `Drop` 实现会在离开作用域时自动关闭底层监听器并释放其 UDP 套接字。

## 处理传入流与数据报 {#handle-incoming-streams-and-datagrams}

每条已接受的 `QuicConnection` 通过 `conn.next_event().await` 交付多路复用流与 RFC 9221 数据报。在每条连接所属的 `nursery` 中为每个 `IncomingStream` 派生一个子任务，使各条独立流能够并发推进而不发生队头阻塞：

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

## 优雅关闭与错误处理 {#graceful-close-and-error-handling}

使用应用错误码和原因字符串显式关闭单条连接：

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn close_gracefully(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.close(ApplicationErrorCode.new(0_u64), &"server shutting down").await
}
```

处理单流错误时，匹配 `QuicError.StreamReset { stream_id, code }` 可应对对端中止单条流的情况而无需拆毁整条连接；而 `QuicError.IdleTimeout`、`QuicError.StatelessReset`、`QuicError.TransportError` 和 `QuicError.Closed` 则表明连接本身已经终止。

## 底层传输参数与 `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

若要在不依赖实时套接字的情况下独立检查或编码 RFC 9000 §18 服务器传输参数，请使用 `TransportParams.server_defaults()` 和 `core.net.quic.transport_params.encode`：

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

默认服务器通告占用 53 字节：10 MiB 连接接收窗口、每流 1 MiB 接收窗口、128 条双向流和 128 条单向流、30 秒空闲超时，以及 4 个活动连接 ID 的上限。

对于自定义签名后端（例如 HSM），`core.net.quic.api` 中的 `QuicServerOptions.from_cert(chain, signer)` 接受叶子证书在前的 DER 证书链（`List<List<Byte>>`）与一个 `Heap<dyn CertSigner>`（`core.net.tls13.handshake.server_sm`），并支持 `.with_alpn(protocols)` 与 `.transport_params()`。

:::note{title="QuicListener 与 core.net.quic.api.QuicServer 的区别"}

请使用 `core.net.quic.QuicListener.bind`（如上所示）来绑定实际的 UDP + TLS 1.3 QUIC 服务器。单独的 `core.net.quic.api.QuicServer` 门面通过 `SocketAddr.from_text` 解析地址，但由于其监听传输钩子尚未连接到 UDP 运行时，它会返回 `QuicServerError.Bind`；`QuicServer` 上的 `accept()` 会返回 `QuicServerError.Closed`，而 `accept_loop(handler)` 在遇到 `QuicServerError.Closed` 时停止。

:::

## 可观测性 {#observability}

维护一个 `EndpointStats` 值（`core.net.quic.stats`）以聚合每条连接的快照与端点计数器（`EndpointCounter.ConnectionsOpened`、`ConnectionsClosed`、`StatelessResetsEmitted`、`VersionNegotiationsSent`、`RetriesEmitted`、`AmplificationLimitHits`、`DatagramsDroppedUntracked`）。使用 `render_endpoint` 渲染 Prometheus 文本暴露格式：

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

`render_endpoint` 会在 `verum_quic_endpoint_*` 下输出端点级时间序列，紧随其后输出带有 `conn="aggregate"` 标签的聚合连接指标。

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) — 模块参考。
- [传输参数](/zh/docs/stdlib/net/quic/transport-params) — 服务器在 `EncryptedExtensions` 中通告的内容。
- [TLS 1.3 握手](/zh/docs/stdlib/net/tls/handshake) — 驱动每次握手的服务器状态机。
- [QUIC 客户端](/zh/docs/cookbook/quic-client) — 从客户端建立连接并打开流。
- [HTTP/3 服务器](/zh/docs/cookbook/h3-server) — 基于 QUIC 提供 HTTP/3 与 Weft 应用服务。
