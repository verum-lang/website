---
title: "QUIC 與 HTTP/3 — 導向索引"
description: "指向獨立的純 Verum QUIC v1（RFC 9000/9001/9002）、TLS 1.3 與 HTTP/3（RFC 9114）+ QPACK（RFC 9204）文件章節之索引。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/zh-tw/docs/stdlib/quic-http3"
---

# QUIC 與 HTTP/3 {#quic-and-http-3}

Verum 的純 Verum QUIC v1（RFC 9000、RFC 9001、RFC 9002）、
TLS 1.3 與 HTTP/3（RFC 9114）+ QPACK（RFC 9204）堆疊之文件，
分別位於對應 `core.net.*` 模組配置的獨立參考章節中：

- **[`core.net.quic`](/zh-tw/docs/stdlib/net/quic)** — QUIC v1 傳輸層（RFC
  9000 / 9001 / 9002），包含各獨立頁面：
  [訊框](/zh-tw/docs/stdlib/net/quic/frames)、
  [封包](/zh-tw/docs/stdlib/net/quic/packets)、
  [密碼學](/zh-tw/docs/stdlib/net/quic/crypto)、
  [傳輸參數](/zh-tw/docs/stdlib/net/quic/transport-params)與
  [復原機制](/zh-tw/docs/stdlib/net/quic/recovery)。
- **[`core.net.h3`](/zh-tw/docs/stdlib/net/http3)** — 疊加於 QUIC 之上的 HTTP/3
  （RFC 9114）與 QPACK（RFC 9204），包含各獨立頁面：
  [訊框](/zh-tw/docs/stdlib/net/http3/frames)、
  [QPACK](/zh-tw/docs/stdlib/net/http3/qpack)、
  [優先權](/zh-tw/docs/stdlib/net/http3/priority)與
  [伺服器推送](/zh-tw/docs/stdlib/net/http3/server-push)。
- **[`core.net.tls13`](/zh-tw/docs/stdlib/net/tls)** — 承載於 QUIC
  `CRYPTO` 訊框內的 TLS 1.3 交握，包含各獨立頁面：
  [交握狀態機](/zh-tw/docs/stdlib/net/tls/handshake)、
  [擴充功能目錄](/zh-tw/docs/stdlib/net/tls/extensions)、
  [金鑰排程](/zh-tw/docs/stdlib/net/tls/keyschedule)與
  [記錄層](/zh-tw/docs/stdlib/net/tls/record-layer)。

## 架構總覽 {#architecture-overview}

傳輸層、封包保護、遺失偵測與壅塞控制（NewReno、CUBIC、BBR）、
TLS 1.3 交握，以及 HTTP/3 + QPACK 編解碼器皆以純 Verum 實作，
不含任何外部 C QUIC 程式庫墊片（shim）。即時可用的純 Verum 執行期進入點由
`core.net.quic`（`QuicConnection`、`QuicListener`、`QuicStream`、
`QuicConfig`）與 `core.net.http3`（`Http3Client`、`Http3Server`、
`Http3Request`、`Http3Response`、`QpackEncoder`、`QpackDecoder`）匯出，
同時搭配 `core.net.quic.api`（`QuicClient`、`QuicServer`）與
`core.net.h3.{client, server}`（`H3Client`、`H3Server`）中具型別的協定外觀（facade）。

## 實戰範例 {#cookbook-examples}

如需可執行的用戶端與伺服器範例，請參閱：

- [`quic-client`](/zh-tw/docs/cookbook/quic-client)
- [`quic-server`](/zh-tw/docs/cookbook/quic-server)
- [`h3-client`](/zh-tw/docs/cookbook/h3-client)
- [`h3-server`](/zh-tw/docs/cookbook/h3-server)

## 一致性狀態 {#conformance-status}

各模組的一致性狀態與已知限制，分別追蹤於
[`core.net.quic`](/zh-tw/docs/stdlib/net/quic)、
[`core.net.h3`](/zh-tw/docs/stdlib/net/http3) 與
[`core.net.tls13`](/zh-tw/docs/stdlib/net/tls) 各自頁面，
以及 `core-tests/INVENTORY.md` 中。
