---
sidebar_position: 38
title: "QUIC、HTTP/3 與 TLS 1.3 堆疊"
description: "Verum 純 Verum QUIC v1（RFC 9000/9001/9002）、TLS 1.3（RFC 8446）與 HTTP/3（RFC 9114）+ QPACK（RFC 9204）傳輸堆疊概觀。"
status: partial
status_detail: "純 Verum 的 TLS 1.3（包含用戶端／伺服器交握狀態機與型別狀態 TlsClient/TlsServer 工作階段）、QUIC v1、HTTP/3/QPACK 線路編解碼器以及 Weft HTTP/3 與 TLS 伺服器配接器已實作於 core.net.{tls13, quic, h3, http3, weft}；一致性涵蓋範圍橫跨 stable 的線路常數／編解碼器子模組與 partial 的執行期涵蓋率。"
locale: "zh-tw"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/zh-tw/docs/stdlib/quic-http3"
---

# QUIC、HTTP/3 與 TLS 1.3 堆疊 {#quic-http-3-tls-1-3-stack}

Verum 在 **Ring 5 — domain**（`core/rings.toml`）提供了完整的純 Verum 現代傳輸堆疊，建構於 Ring 1.5 密碼學原語（`core.security.{aead, cipher, ecc}`、`core.security.kdf.{hkdf, pbkdf2}`、`core.hash`、`core.mac`）與 V-LLSI UDP/TCP Socket 之上，完全不需要任何外部 C TLS 或 QUIC 程式庫。

## 選擇傳輸層 {#choosing-a-transport-layer}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 基於 QUIC v1 並支援 QPACK 標頭壓縮的應用層 HTTP/3 用戶端或伺服器 | `Http3Client`、`Http3Server` | `core.net.http3` |
| 基於 UDP 的原始多工雙向／單向 QUIC v1 串流 | `QuicConnection`、`QuicListener`、`QuicStream`、`QuicConfig` | `core.net.quic` |
| 基於 TCP 的加密 TLS 1.3 位元組串流 | `TlsStream`、`TlsConnector`、`TlsAcceptor`、`TlsConfig` | `core.net.tls` |
| 適用於自訂事件迴圈、代理伺服器或決定性模擬測試（DST）的決定性 sans-I/O 協定狀態機 | `core.net.tls13.*`、`core.net.quic.{packet, frame, recovery}`、`core.net.h3.*` | Sans-I/O 線路引擎 |
| 基於 TCP+TLS 的 HTTP/2 或完整的 Weft HTTP/1.1–3 伺服器路由 | [`core.net.http2`](/zh-tw/docs/stdlib/http2) 或 [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) | 同層級 HTTP 模組 |

## 協定分層 {#protocol-layering}

```mermaid
flowchart TB
    APP["Application / Weft Server (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 runtime & core.net.h3 wire engine)"]
    QUIC["QUIC v1 Transport (core.net.quic: streams, packets, recovery, CC)"]
    TLS["TLS 1.3 Handshake & Key Schedule (core.net.tls13)"]
    UDP["UDP Transport (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI Platform Syscalls (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

不同於 TCP+TLS 直接在位元組串流上對 TLS 記錄進行封裝，QUIC 是在 `CRYPTO` 訊框內承載 TLS 1.3 交握訊息，並使用 TLS 1.3 金鑰排程（`core.net.tls13.keyschedule`）來衍生 QUIC 封包保護與標頭保護金鑰（`core.net.quic.crypto`）。

## 快速入門：HTTP/3 用戶端請求 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` 會開啟一條 QUIC v1 連線（協商 ALPN `"h3"`）、建立 HTTP/3 控制與 QPACK 單向串流，並透過雙向 QUIC 串流發送請求：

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

若需要不帶 HTTP/3 訊框的原始多工 QUIC 串流，請使用 `core.net.quic.QuicConnection.connect(&peer, config)` 連線，並以 `conn.open_bidi_stream().await` 或 `conn.open_uni_stream().await` 開啟串流。

## 可執行的快速入門 {#quick-start}

無需開啟 socket，即可在本機測試 sans-I/O QUIC 組態、連線 ID 驗證與 HTTP/3 設定原語：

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

## 參考章節 {#reference-sections}

每個協定層皆有對應 `core.net.*` 模組樹狀結構的專屬多頁參考文件：

| 層級 | 模組 | 參考章節 | 子頁面 |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13`（及 `core.net.tls` 串流包裝器） | [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) | [交握](/zh-tw/docs/stdlib/net/tls/handshake)、[擴充功能](/zh-tw/docs/stdlib/net/tls/extensions)、[金鑰排程](/zh-tw/docs/stdlib/net/tls/keyschedule)、[記錄層](/zh-tw/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) | [訊框](/zh-tw/docs/stdlib/net/quic/frames)、[封包](/zh-tw/docs/stdlib/net/quic/packets)、[密碼學](/zh-tw/docs/stdlib/net/quic/crypto)、[傳輸參數](/zh-tw/docs/stdlib/net/quic/transport-params)、[復原](/zh-tw/docs/stdlib/net/quic/recovery) |
| **HTTP/3 與 QPACK** | `core.net.h3` 與 `core.net.http3` | [`core.net.h3` / `core.net.http3`](/zh-tw/docs/stdlib/net/http3/) | [訊框](/zh-tw/docs/stdlib/net/http3/frames)、[QPACK](/zh-tw/docs/stdlib/net/http3/qpack)、[優先權](/zh-tw/docs/stdlib/net/http3/priority)、[伺服器推送](/zh-tw/docs/stdlib/net/http3/server-push) |

## 高階執行期與 Sans-I/O 協定引擎 {#high-level-runtime-vs-sans-i-o-protocol-engines}

| 層級 | 高階非同步執行期 API | Sans-I/O 線路與狀態機引擎 |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

撰寫網路應用程式時請選用高階執行期 API。嵌入至自訂事件迴圈、撰寫決定性模擬測試，或建構代理伺服器與協定分析器時，請直接使用 sans-I/O 協定引擎。

## 實戰範例集 {#cookbook-examples}

- [`quic-client`](/zh-tw/docs/cookbook/quic-client) — 開啟 QUIC v1 連線並交換雙向串流資料。
- [`quic-server`](/zh-tw/docs/cookbook/quic-server) — 繫結 `QuicListener` 並接受多工串流。
- [`h3-client`](/zh-tw/docs/cookbook/h3-client) — 透過 QUIC 發出 HTTP/3 請求。
- [`h3-server`](/zh-tw/docs/cookbook/h3-server) — 使用 `Http3Server` 提供 HTTP/3 回應。

## 狀態 {#status}

| 層級／模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — 記錄層、金鑰排程、`ClientSm` / `ServerSm` 交握以及型別狀態 `TlsClient` / `TlsServer` 工作階段 |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) 與 [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` 與 `TlsHttp1Runner` |

## 另請參閱 {#see-also}

- [`core.net`](/zh-tw/docs/stdlib/net) — 網路概觀、TCP、UDP、DNS、HTTP/1.1 與 TLS 串流包裝器。
- [`core.net.http2`](/zh-tw/docs/stdlib/http2) — 基於 TCP+TLS 的 HTTP/2 訊框與 HPACK。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 整合 HTTP/1.1、HTTP/2 與 HTTP/3 的 HTTP 伺服器框架。
