---
title: QUIC 客户端
description: "通过 UDP 与 TLS 1.3 连接到 QUIC v1 服务端，打开多路复用流、交换数据报、处理错误并导出指标。"
locale: "zh"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/zh/docs/cookbook/quic-client"
---

# QUIC 客户端 {#quic-client}

Verum 的纯 Verum QUIC 传输栈（`core.net.quic`）直接在 UDP 之上实现了 RFC 9000、RFC 9001（TLS 1.3 密钥调度与握手）以及 RFC 9002（丢包检测与拥塞控制）。对于实时客户端连接，请使用 `QuicConfig` 与 `QuicConnection`；对于线缆级参数检查与 Prometheus 可观测性导出，请使用 `core.net.quic.transport_params` 与 `core.net.quic.stats`。

## 连接并在双向流上交换字节 {#connect-and-exchange-bytes-on-a-bidirectional-stream}

使用 `QuicConfig.client(server_name)` 构建客户端配置（默认启用对端证书校验），选择 ALPN 协议与流控上限，解析对端 `SocketAddr`，并通过 `QuicConnection.connect(&peer, config).await?` 建立连接：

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
            break; // 对端已发送 FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

主要的 `QuicConfig` 客户端构建器方法：

| 构建器 | 效果 |
| --- | --- |
| `QuicConfig.client(server_name)` | 设置客户端角色及 SNI `server_name`、`verify_peer = true`、30 秒空闲超时、16 MiB 连接窗口。 |
| `.with_alpn(&[Text])` | 追加 ALPN 协议标识符（例如 `&["h3"]` 或 `&["my-rpc"]`）。 |
| `.with_verify_peer(Bool)` | 启用或禁用对端证书验证（生产环境请保持 `true`）。 |
| `.with_initial_max_data(UInt64)` | 连接级接收流控窗口（单位为字节）。 |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | 本地打开的双向流的初始接收窗口。 |
| `.with_initial_max_streams_bidi(UInt64)` | 对端发起的最大并发双向流数量。 |
| `.with_max_idle_timeout(Duration)` | 连接空闲超时（同时约束握手完成时限）。 |
| `.with_datagrams(Bool)` | 通告支持 RFC 9221 不可靠数据报。 |
| `.with_early_data(Bool)` | 在支持的场景下启用 0-RTT 早期数据。 |

可通过 `conn.local_addr()`、`conn.peer_addr()` 与 `conn.is_established()` 检查活跃端点信息。

## 单向流与流终止 {#unidirectional-streams-and-stream-termination}

对于无需在同一条流上返回响应的即发即弃控制或遥测消息，请使用 `conn.open_uni_stream().await?`。每个 `QuicStream` 都暴露了 `stream_id()`、`direction()`（`StreamDirection.Bidirectional` 或 `StreamDirection.Unidirectional`）、`write(&[Byte])`、`write_all(&[Byte])`、`read(&mut [Byte])`、`finish()`、`reset(code)`（`RESET_STREAM`，中止发送侧）以及 `stop_sending(code)`（`STOP_SENDING`，中止接收侧）：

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

## 连接事件与不可靠数据报（RFC 9221） {#connection-events-and-unreliable-datagrams-rfc-9221}

通过 `.with_datagrams(true)` 在 `QuicConfig` 上启用数据报，并使用 `conn.send_datagram(bytes).await?` 发送载荷。通过轮询 `conn.next_event().await?` 接收对端发起的流、入站数据报以及生命周期通知：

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

## 错误处理 {#error-handling}

`core.net.quic.QuicError` 区分了连接建立失败、RFC 9000 §20 传输错误（`TransportErrorCode`）、应用层关闭与重置错误码（`ApplicationErrorCode`）以及超时：

| `QuicError` 变体 | 含义 |
| --- | --- |
| `ConnectionRefused(Text)` | 对端或本地会话表拒绝了连接。 |
| `HandshakeFailed(Text)` | TLS 1.3 握手或证书校验失败。 |
| `TransportError { code, frame_type, reason }` | 携带 `TransportErrorCode` 与触发帧类型的 RFC 9000 §20.1 传输错误。 |
| `ApplicationError { code, reason }` | 对端使用 `ApplicationErrorCode` 关闭了连接。 |
| `StreamReset { stream_id, code }` | 对端通过 `RESET_STREAM` 重置了 `stream_id`。 |
| `IdleTimeout` | 握手或空闲定时器到期且对端无进展。 |
| `StatelessReset` | 收到来自对端的无状态重置令牌（RFC 9000 §10.3）。 |
| `VersionMismatch` | 对端不支持 QUIC v1。 |
| `InvalidTransportParameter(Text)` | 对端传输参数格式错误或越界。 |
| `Closed` | 试图在已关闭的连接或流上执行操作。 |

## 底层传输参数与 `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

当需要直接编码或校验 QUIC 传输参数（RFC 9000 §18）时，请使用 `core.net.quic.transport_params.{TransportParams, encode, decode}` 或 `core.net.quic.api.QuicClientOptions`：

- `QuicClientOptions.default()` 构造带有空信任库（`TrustStore.empty()`）的 TLS 1.3 协商提案与 `TransportParams.client_defaults()`。
- `QuicClientOptions.with_system_trust()` 加载系统信任锚点，`.with_alpn(protocols)`（`List<List<Byte>>`）配置线缆编码的 ALPN 协商列表。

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

默认客户端通告占用 53 字节：1 MiB 连接接收窗口、每流 256 KiB、100 条双向流与 100 条单向流、30 秒空闲超时以及 2 个活跃连接 ID 上限。

:::note{title="QuicConnection 与 core.net.quic.api.QuicClient 的区别"}

如需建立实时 UDP + TLS 1.3 QUIC 连接，请使用上文所示的 `core.net.quic.QuicConnection.connect`。独立的 `core.net.quic.api.QuicClient` 外观会通过 `core.net.dns.resolve_async` 解析主机名（DNS 失败时报告 `QuicClientError.Resolve`），但由于其传输钩子尚未接入 UDP 运行时，连接会返回 `QuicClientError.Handshake`；在 `QuicClient` 上调用流、数据报与关闭方法会返回 `QuicClientError.Closed`。

:::

## 可观测性 {#observability}

将观测到的连接计数器与仪表值记录在 `QuicStats` 快照中，并使用 `render_connection` 导出 Prometheus 文本格式指标：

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

渲染出的样本将携带连接标签 `conn="conn-1"`。

## 另请参阅 {#see-also}

- [`core.net.quic`](/zh/docs/stdlib/net/quic/) —— 模块参考与契约矩阵。
- [数据包](/zh/docs/stdlib/net/quic/packets) —— QUIC 线缆格式。
- [传输参数](/zh/docs/stdlib/net/quic/transport-params) —— RFC 9000 §18 参数目录。
- [QUIC 服务端](/zh/docs/cookbook/quic-server) —— 接收 QUIC 连接与流。
- [HTTP/3 客户端](/zh/docs/cookbook/h3-client) —— 构建于 `QuicConnection` 之上的 HTTP/3 请求/响应 API。
