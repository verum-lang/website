---
sidebar_position: 38
title: "QUIC, HTTP/3 & TLS 1.3 스택"
description: "순수 Verum으로 구현된 QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) 및 HTTP/3 (RFC 9114) + QPACK (RFC 9204) 전송 스택 개요."
status: partial
status_detail: "순수 Verum TLS 1.3(클라이언트/서버 핸드셰이크 상태 머신 및 타입 상태 TlsClient/TlsServer 세션 포함), QUIC v1, HTTP/3/QPACK 와이어 코덱 및 Weft HTTP/3·TLS 서버 어댑터가 core.net.{tls13, quic, h3, http3, weft} 전반에 구현되어 있으며, 적합성은 stable 와이어 상수/코덱 하위 모듈과 partial 런타임 커버리지에 걸쳐 있습니다."
locale: "ko"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/ko/docs/stdlib/quic-http3"
---

# QUIC, HTTP/3 & TLS 1.3 스택 {#quic-http-3-tls-1-3-stack}

Verum은 외부 C TLS 또는 QUIC 라이브러리 없이 Ring 1.5 암호화 프리미티브(`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`)와 V-LLSI UDP/TCP 소켓 위에 구축된 완전한 순수 Verum 현대 전송 스택을 **Ring 5 — domain**(`core/rings.toml`)에서 제공합니다.

## 전송 계층 선택하기 {#choosing-a-transport-layer}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| QPACK 헤더 압축을 지원하는 QUIC v1 기반 애플리케이션 HTTP/3 클라이언트 또는 서버 | `Http3Client`, `Http3Server` | `core.net.http3` |
| UDP 기반 원시 다중화 양방향/단방향 QUIC v1 스트림 | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| TCP 기반 암호화된 TLS 1.3 바이트 스트림 | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| 사용자 지정 이벤트 루프, 프록시 또는 DST를 위한 결정적 sans-I/O 프로토콜 상태 머신 | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Sans-I/O 와이어 엔진 |
| TCP+TLS 기반 HTTP/2 또는 전체 Weft HTTP/1.1–3 서버 라우팅 | [`core.net.http2`](/ko/docs/stdlib/http2) 또는 [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) | 형제 HTTP 모듈 |

## 프로토콜 계층화 {#protocol-layering}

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

TLS가 바이트 스트림 위에 직접 레코드를 프레이밍하는 TCP+TLS와 달리, QUIC은
`CRYPTO` 프레임 내부에 TLS 1.3 핸드셰이크 메시지를 실어 나르며 TLS 1.3 키
스케줄(`core.net.tls13.keyschedule`)을 사용해 QUIC 패킷 보호 및 헤더 보호
키(`core.net.quic.crypto`)를 유도합니다.

## 빠른 시작: HTTP/3 클라이언트 요청 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client`는 QUIC v1 연결을 열고(ALPN `"h3"` 협상),
HTTP/3 제어 및 QPACK 단방향 스트림을 수립한 뒤 양방향 QUIC 스트림을 통해
요청을 전송합니다:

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

HTTP/3 프레이밍 없이 원시 다중화 QUIC 스트림을 사용하려면
`core.net.quic.QuicConnection.connect(&peer, config)`로 연결하고
`conn.open_bidi_stream().await` 또는 `conn.open_uni_stream().await`로
스트림을 여십시오.

## 실행 가능한 빠른 시작 {#quick-start}

소켓을 열지 않고도 로컬에서 sans-I/O QUIC 구성, 연결 ID 검증 및 HTTP/3 설정 프리미티브를 실행해 볼 수 있습니다:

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

## 레퍼런스 섹션 {#reference-sections}

각 프로토콜 계층에는 `core.net.*` 모듈 트리를 그대로 반영하는 전용 다중 페이지
레퍼런스가 있습니다:

| 계층 | 모듈 | 레퍼런스 섹션 | 하위 페이지 |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (및 `core.net.tls` 스트림 래퍼) | [`core.net.tls13`](/ko/docs/stdlib/net/tls/) | [핸드셰이크](/ko/docs/stdlib/net/tls/handshake), [확장](/ko/docs/stdlib/net/tls/extensions), [키 스케줄](/ko/docs/stdlib/net/tls/keyschedule), [레코드 계층](/ko/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/ko/docs/stdlib/net/quic/) | [프레임](/ko/docs/stdlib/net/quic/frames), [패킷](/ko/docs/stdlib/net/quic/packets), [암호화](/ko/docs/stdlib/net/quic/crypto), [전송 매개변수](/ko/docs/stdlib/net/quic/transport-params), [복구](/ko/docs/stdlib/net/quic/recovery) |
| **HTTP/3 & QPACK** | `core.net.h3` & `core.net.http3` | [`core.net.h3` / `core.net.http3`](/ko/docs/stdlib/net/http3/) | [프레임](/ko/docs/stdlib/net/http3/frames), [QPACK](/ko/docs/stdlib/net/http3/qpack), [우선순위](/ko/docs/stdlib/net/http3/priority), [서버 푸시](/ko/docs/stdlib/net/http3/server-push) |

## 고수준 런타임 대 sans-I/O 프로토콜 엔진 {#high-level-runtime-vs-sans-i-o-protocol-engines}

| 계층 | 고수준 비동기 런타임 API | Sans-I/O 와이어 및 상태 머신 엔진 |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

네트워크 애플리케이션을 작성할 때는 고수준 런타임 API를 선택하십시오. 사용자
지정 이벤트 루프에 임베딩하거나, 결정적 시뮬레이션 테스트를 작성하거나, 프록시
및 프로토콜 분석기를 구축할 때는 sans-I/O 프로토콜 엔진을 직접 사용하십시오.

## 쿡북 예제 {#cookbook-examples}

- [`quic-client`](/ko/docs/cookbook/quic-client) — QUIC v1 연결 열기 및 양방향 스트림 데이터 교환.
- [`quic-server`](/ko/docs/cookbook/quic-server) — `QuicListener` 바인딩 및 다중화 스트림 수락.
- [`h3-client`](/ko/docs/cookbook/h3-client) — QUIC을 통한 HTTP/3 요청 전송.
- [`h3-server`](/ko/docs/cookbook/h3-server) — `Http3Server`로 HTTP/3 응답 제공.

## 상태 {#status}

| 계층 / 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — 레코드, 키 스케줄, `ClientSm` / `ServerSm` 핸드셰이크 및 타입 상태 `TlsClient` / `TlsServer` 세션 |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) 및 [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` 및 `TlsHttp1Runner` |

## 참고 항목 {#see-also}

- [`core.net`](/ko/docs/stdlib/net) — 네트워킹 개요, TCP, UDP, DNS, HTTP/1.1 및 TLS 스트림 래퍼.
- [`core.net.http2`](/ko/docs/stdlib/http2) — TCP+TLS 기반 HTTP/2 프레이밍 및 HPACK.
- [`core.net.weft`](/ko/docs/stdlib/net/weft/overview) — HTTP/1.1, HTTP/2 및 HTTP/3 통합 HTTP 서버 프레임워크.
