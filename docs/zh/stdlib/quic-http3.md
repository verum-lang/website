---
title: QUIC 与 HTTP/3 — 重定向
description: "指向纯 Verum 实现的 QUIC v1（RFC 9000/9001/9002）、TLS 1.3 以及 HTTP/3（RFC 9114）+ QPACK（RFC 9204）专项文档章节的索引。"
status: partial
locale: "zh"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/zh/docs/stdlib/quic-http3"
---

# QUIC 与 HTTP/3 {#quic-and-http-3}

Verum 中纯 Verum 实现的 QUIC v1（RFC 9000、RFC 9001、RFC 9002）、TLS 1.3
以及 HTTP/3（RFC 9114）+ QPACK（RFC 9204）协议栈文档位于与
`core.net.*` 模块布局相对应的专项参考章节中：

- **[`core.net.quic`](/zh/docs/stdlib/net/quic)** —
  QUIC v1 传输层（RFC 9000 /
  9001 / 9002），包含专项页面：[帧](/zh/docs/stdlib/net/quic/frames)、[数据包](/zh/docs/stdlib/net/quic/packets)、[密码学](/zh/docs/stdlib/net/quic/crypto)、[传输参数](/zh/docs/stdlib/net/quic/transport-params)和[恢复机制](/zh/docs/stdlib/net/quic/recovery)。
- **[`core.net.h3`](/zh/docs/stdlib/net/http3)** —
  分层构建于 QUIC 之上的 HTTP/3（RFC 9114）与
  QPACK（RFC 9204），包含专项页面：[帧](/zh/docs/stdlib/net/http3/frames)、[QPACK](/zh/docs/stdlib/net/http3/qpack)、[优先级](/zh/docs/stdlib/net/http3/priority)和[服务端推送](/zh/docs/stdlib/net/http3/server-push)。
- **[`core.net.tls13`](/zh/docs/stdlib/net/tls)** —
  承载于 QUIC `CRYPTO` 帧中的 TLS
  1.3 握手，包含专项页面：[握手状态机](/zh/docs/stdlib/net/tls/handshake)、[扩展目录](/zh/docs/stdlib/net/tls/extensions)、[密钥调度](/zh/docs/stdlib/net/tls/keyschedule)和[记录层](/zh/docs/stdlib/net/tls/record-layer)。

## 架构概览 {#architecture-overview}

传输层、数据包保护、丢包检测与拥塞控制（NewReno、CUBIC、BBR）、TLS 1.3 握手以及 HTTP/3 + QPACK 编解码器均采用纯 Verum 实现，不依赖外部 C QUIC 库垫片。纯 Verum 运行时的实时入口由 `core.net.quic`（`QuicConnection`、`QuicListener`、`QuicStream`、`QuicConfig`）和 `core.net.http3`（`Http3Client`、`Http3Server`、`Http3Request`、`Http3Response`、`QpackEncoder`、`QpackDecoder`）导出，并与 `core.net.quic.api`（`QuicClient`、`QuicServer`）和 `core.net.h3.{client, server}`（`H3Client`、`H3Server`）中的强类型协议门面并列提供。

## 实战示例 {#cookbook-examples}

如需可运行的客户端与服务端示例，请参阅：

- [`quic-client`](/zh/docs/cookbook/quic-client)
- [`quic-server`](/zh/docs/cookbook/quic-server)
- [`h3-client`](/zh/docs/cookbook/h3-client)
- [`h3-server`](/zh/docs/cookbook/h3-server)

## 一致性状态 {#conformance-status}

各模块的一致性状态与已知限制分别记录在
[`core.net.quic`](/zh/docs/stdlib/net/quic)、[`core.net.h3`](/zh/docs/stdlib/net/http3)
与 [`core.net.tls13`](/zh/docs/stdlib/net/tls) 各自页面以及
`core-tests/INVENTORY.md` 中。
