---
sidebar_position: 38
title: "QUIC、HTTP/3 与 TLS 1.3 协议栈"
description: "Verum 纯 Verum 实现的 QUIC v1（RFC 9000/9001/9002）、TLS 1.3（RFC 8446）以及 HTTP/3（RFC 9114）+ QPACK（RFC 9204）传输协议栈概览。"
status: partial
status_detail: "纯 Verum 的 TLS 1.3（含客户端/服务端握手状态机与类型状态 TlsClient/TlsServer 会话）、QUIC v1、HTTP/3/QPACK 线协议编解码器以及 Weft HTTP/3 和 TLS 服务端适配器已实现于 core.net.{tls13, quic, h3, http3, weft}；一致性覆盖范围涵盖稳定的线协议常量/编解码器子模块以及部分运行时覆盖。"
locale: "zh"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/zh/docs/stdlib/quic-http3"
---

# QUIC、HTTP/3 与 TLS 1.3 协议栈 {#quic-http-3-tls-1-3-stack}

Verum 在 **Ring 5 — domain**（`core/rings.toml`）提供了完整的纯 Verum 现代传输协议栈，构建于 Ring 1.5 密码学原语（`core.security.{aead, cipher, ecc}`、`core.security.kdf.{hkdf, pbkdf2}`、`core.hash`、`core.mac`）与 V-LLSI UDP/TCP 套接字之上，无需任何外部 C TLS 或 QUIC 库。

## 选择传输层 {#choosing-a-transport-layer}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 基于 QUIC v1 且带 QPACK 头部压缩的应用层 HTTP/3 客户端或服务端 | `Http3Client`、`Http3Server` | `core.net.http3` |
| 基于 UDP 的原始多路复用双向/单向 QUIC v1 流 | `QuicConnection`、`QuicListener`、`QuicStream`、`QuicConfig` | `core.net.quic` |
| 基于 TCP 的加密 TLS 1.3 字节流 | `TlsStream`、`TlsConnector`、`TlsAcceptor`、`TlsConfig` | `core.net.tls` |
| 面向自定义事件循环、代理或确定性仿真测试（DST）的确定性 sans-I/O 协议状态机 | `core.net.tls13.*`、`core.net.quic.{packet, frame, recovery}`、`core.net.h3.*` | Sans-I/O 线协议引擎 |
| 基于 TCP+TLS 的 HTTP/2 或完整的 Weft HTTP/1.1–3 服务端路由 | [`core.net.http2`](/zh/docs/stdlib/http2) 或 [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) | 同级 HTTP 模块 |

## 协议分层 {#protocol-layering}

```mermaid
flowchart TB
    APP["应用 / Weft 服务端 (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 运行时与 core.net.h3 线协议引擎)"]
    QUIC["QUIC v1 传输层 (core.net.quic: streams, packets, recovery, CC)"]
    TLS["TLS 1.3 握手与密钥编排 (core.net.tls13)"]
    UDP["UDP 传输层 (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI 平台系统调用 (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

与 TLS 直接在字节流上成帧记录的 TCP+TLS 不同，QUIC 在 `CRYPTO` 帧内部承载 TLS 1.3 握手消息，并使用 TLS 1.3 密钥编排（`core.net.tls13.keyschedule`）派生 QUIC 数据包保护密钥与包头保护密钥（`core.net.quic.crypto`）。

## 快速开始：HTTP/3 客户端请求 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` 打开一个 QUIC v1 连接（协商 ALPN `"h3"`），建立 HTTP/3 控制流与 QPACK 单向流，并通过双向 QUIC 流发送请求：

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

对于不带 HTTP/3 成帧的原始多路复用 QUIC 流，请使用 `core.net.quic.QuicConnection.connect(&peer, config)` 建立连接，并通过 `conn.open_bidi_stream().await` 或 `conn.open_uni_stream().await` 打开流。

## 可运行的快速开始 {#quick-start}

您可以在不打开套接字的情况下，在本地体验 sans-I/O QUIC 配置、连接 ID 校验与 HTTP/3 设置原语：

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## 参考章节 {#reference-sections}

每个协议层都拥有一个镜像 `core.net.*` 模块树的专项多页参考：

| 层级 | 模块 | 参考章节 | 子页面 |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13`（以及 `core.net.tls` 流封装器） | [`core.net.tls13`](/zh/docs/stdlib/net/tls/) | [握手](/zh/docs/stdlib/net/tls/handshake)、[扩展](/zh/docs/stdlib/net/tls/extensions)、[密钥编排](/zh/docs/stdlib/net/tls/keyschedule)、[记录层](/zh/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/zh/docs/stdlib/net/quic/) | [帧](/zh/docs/stdlib/net/quic/frames)、[数据包](/zh/docs/stdlib/net/quic/packets)、[密码学](/zh/docs/stdlib/net/quic/crypto)、[传输参数](/zh/docs/stdlib/net/quic/transport-params)、[恢复](/zh/docs/stdlib/net/quic/recovery) |
| **HTTP/3 与 QPACK** | `core.net.h3` 与 `core.net.http3` | [`core.net.h3` / `core.net.http3`](/zh/docs/stdlib/net/http3/) | [帧](/zh/docs/stdlib/net/http3/frames)、[QPACK](/zh/docs/stdlib/net/http3/qpack)、[优先级](/zh/docs/stdlib/net/http3/priority)、[服务端推送](/zh/docs/stdlib/net/http3/server-push) |

## 高层运行时与 Sans-I/O 协议引擎对比 {#high-level-runtime-vs-sans-i-o-protocol-engines}

| 层级 | 高层异步运行时 API | Sans-I/O 线协议与状态机引擎 |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

编写网络应用时请选择高层运行时 API。在嵌入自定义事件循环、编写确定性仿真测试或构建代理与协议分析器时，请直接使用 sans-I/O 协议引擎。

## 实战示例（Cookbook） {#cookbook-examples}

- [`quic-client`](/zh/docs/cookbook/quic-client) — 打开 QUIC v1 连接并交换双向流数据。
- [`quic-server`](/zh/docs/cookbook/quic-server) — 绑定 `QuicListener` 并接收多路复用流。
- [`h3-client`](/zh/docs/cookbook/h3-client) — 通过 QUIC 发送 HTTP/3 请求。
- [`h3-server`](/zh/docs/cookbook/h3-server) — 使用 `Http3Server` 提供 HTTP/3 响应服务。

## 状态 {#status}

| 层级 / 模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — 记录层、密钥编排、`ClientSm` / `ServerSm` 握手以及类型状态 `TlsClient` / `TlsServer` 会话 |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) 与 [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` 与 `TlsHttp1Runner` |

## 另见 {#see-also}

- [`core.net`](/zh/docs/stdlib/net) — 网络概览、TCP、UDP、DNS、HTTP/1.1 与 TLS 流封装器。
- [`core.net.http2`](/zh/docs/stdlib/http2) — 运行在 TCP+TLS 之上的 HTTP/2 成帧与 HPACK。
- [`core.net.weft`](/zh/docs/stdlib/net/weft/overview) — 集成 HTTP/1.1、HTTP/2 与 HTTP/3 的 HTTP 服务端框架。
