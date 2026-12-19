---
title: "QUIC 与 HTTP/3 — 重定向"
description: "纯 Verum 实现的 QUIC v1（RFC 所覆盖子集/9002）+ HTTP/3（RFC 9114）+ QPACK（RFC 9204）协议栈现已归入独立章节。"
status: undocumented
locale: "zh"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "41b5f9c422ef990a"
slug: "/zh/docs/stdlib/quic-http3"
---

# QUIC 与 HTTP/3 {#quic-and-http-3}

QUIC 与 HTTP/3
的文档已迁入对应实际实现布局的独立协议栈章节中：

- **[`core.net.quic`](/zh/docs/stdlib/net/quic/)** — QUIC v1
  传输协议（RFC 9000 /
  9001 /
  9002），包含深入介绍[帧（frames）](/zh/docs/stdlib/net/quic/frames)、[数据包（packets）](/zh/docs/stdlib/net/quic/packets)、[密码学（cryptography）](/zh/docs/stdlib/net/quic/crypto)、[传输参数（transport parameters）](/zh/docs/stdlib/net/quic/transport-params)以及[丢包恢复（recovery）](/zh/docs/stdlib/net/quic/recovery)的专项页面。
- **[`core.net.tls13`](/zh/docs/stdlib/net/tls/)** — QUIC Initial 与
  Handshake 数据包在 CRYPTO 帧中所承载的 TLS
  1.3 握手协议；包含[握手状态机](/zh/docs/stdlib/net/tls/handshake)、[扩展目录](/zh/docs/stdlib/net/tls/extensions)、[密钥调度（key schedule）](/zh/docs/stdlib/net/tls/keyschedule)和[记录层（record layer）](/zh/docs/stdlib/net/tls/record-layer)的页面。
- **[`core.net.h3`](/zh/docs/stdlib/net/http3/)** — 构建在 QUIC 之上的
  HTTP/3 +
  QPACK，包含[帧（frames）](/zh/docs/stdlib/net/http3/frames)、[QPACK](/zh/docs/stdlib/net/http3/qpack)、[优先级（priority）](/zh/docs/stdlib/net/http3/priority)以及[服务端推送（server push）](/zh/docs/stdlib/net/http3/server-push)的页面。

## 为何拆分 {#why-the-split}

早期的单页布局记录的是一个基于内建函数（intrinsic）、将具体实现委托给 quiche /
msquic /
lsquic 的版本。当前的实现则是端到端的**纯 Verum
实现**：帧编解码器、数据包加密（AEAD +
头部保护）、丢包检测与拥塞控制（NewReno /
CUBIC /
BBR）、QPACK 编码器/解码器，以及驱动密钥调度的 TLS
1.3 握手协议。每一层都在 `vcs/specs/L2-standard/net/`
下配有各自逐字节精确匹配的已知答案测试（KAT）套件。

高层门面（facade）依然是 `core.net.quic.api.{QuicClient,
QuicServer}`；语义并未发生任何改变。

## 高层门面所在位置 {#where-the-high-level-facade-lives}

请参阅实战指南（cookbook）中的
[`quic-client`](/zh/docs/cookbook/quic-client)、[`quic-server`](/zh/docs/cookbook/quic-server)、[`h3-client`](/zh/docs/cookbook/h3-client)
和 [`h3-server`](/zh/docs/cookbook/h3-server)，获取直接使用 `core.net.quic.api` +
`core.net.h3.client` +
`core.net.h3.server` 的可运行客户端与服务端示例。

## 状态 {#status}

| 层级 | L2 测试数 | 通过率 | V-定理 |
|---|---:|---|---|
| `core.net.tls13` | 76 | 100 % | V1, V2, V8 |
| `core.net.quic` | 128 | 100 % | V3, V4, V5, V6, V7, V9 |
| `core.net.h3` | 24 | 100 % | — |
| `core.security.x509` | 31 | 100 % | V10 |
| RFC 8448 + 9001 KATs | 6 | 100 % | — |

所有十项带有精化类型的验证义务（V1–V10）均已由 SMT
层以 `verify-pass` 定理的形式完成消解。通过 `cd vcs && make test-l2`
针对完整测试套件运行即可验证构建全部通过。
