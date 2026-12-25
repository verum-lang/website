---
title: "QUIC 및 HTTP/3 — 리디렉션"
description: "순수 Verum으로 구현된 QUIC v1 (RFC 9000/9001/9002), TLS 1.3 및 HTTP/3 (RFC 9114) + QPACK (RFC 9204) 문서 섹션 안내."
status: partial
locale: "ko"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "5d6701f2c1c46126"
slug: "/ko/docs/stdlib/quic-http3"
---

# QUIC 및 HTTP/3 {#quic-and-http-3}

순수 Verum으로 구현된 QUIC v1 (RFC 9000, RFC 9001, RFC 9002), TLS 1.3,
HTTP/3 (RFC 9114) + QPACK (RFC 9204) 스택의 문서는 `core.net.*` 모듈
구성을 그대로 따르는 전용 레퍼런스 섹션에 수록되어 있습니다.

- **[`core.net.quic`](/ko/docs/stdlib/net/quic)** — QUIC v1 전송 계층
  (RFC 9000 / 9001 / 9002) 및 전용 페이지:
  [프레임](/ko/docs/stdlib/net/quic/frames),
  [패킷](/ko/docs/stdlib/net/quic/packets),
  [암호화](/ko/docs/stdlib/net/quic/crypto),
  [전송 매개변수](/ko/docs/stdlib/net/quic/transport-params),
  [복구](/ko/docs/stdlib/net/quic/recovery).
- **[`core.net.h3`](/ko/docs/stdlib/net/http3)** — QUIC 위에 계층화된
  HTTP/3 (RFC 9114) 및 QPACK (RFC 9204)과 전용 페이지:
  [프레임](/ko/docs/stdlib/net/http3/frames),
  [QPACK](/ko/docs/stdlib/net/http3/qpack),
  [우선순위](/ko/docs/stdlib/net/http3/priority),
  [서버 푸시](/ko/docs/stdlib/net/http3/server-push).
- **[`core.net.tls13`](/ko/docs/stdlib/net/tls)** — QUIC `CRYPTO` 프레임
  내부에서 전달되는 TLS 1.3 핸드셰이크와 전용 페이지:
  [핸드셰이크 상태 머신](/ko/docs/stdlib/net/tls/handshake),
  [확장 카탈로그](/ko/docs/stdlib/net/tls/extensions),
  [키 스케줄](/ko/docs/stdlib/net/tls/keyschedule),
  [레코드 계층](/ko/docs/stdlib/net/tls/record-layer).

## 아키텍처 개요 {#architecture-overview}

전송 계층, 패킷 보호, 손실 감지 및 혼잡 제어(NewReno, CUBIC, BBR),
TLS 1.3 핸드셰이크, HTTP/3 + QPACK 코덱은 외부 C QUIC 라이브러리 심(shim)
없이 순수 Verum으로 구현되어 있습니다. 라이브 순수 Verum 런타임 진입점은
`core.net.quic`(`QuicConnection`, `QuicListener`, `QuicStream`,
`QuicConfig`)과 `core.net.http3`(`Http3Client`, `Http3Server`,
`Http3Request`, `Http3Response`, `QpackEncoder`, `QpackDecoder`)에서
내보내지며, `core.net.quic.api`(`QuicClient`, `QuicServer`) 및
`core.net.h3.{client, server}`(`H3Client`, `H3Server`)의 타입 지정
프로토콜 파사드(facade)와 함께 제공됩니다.

## 쿡북 예제 {#cookbook-examples}

실행 가능한 클라이언트 및 서버 예제는 다음을 참고하십시오.

- [`quic-client`](/ko/docs/cookbook/quic-client)
- [`quic-server`](/ko/docs/cookbook/quic-server)
- [`h3-client`](/ko/docs/cookbook/h3-client)
- [`h3-server`](/ko/docs/cookbook/h3-server)

## 적합성 상태 {#conformance-status}

모듈별 적합성 상태와 알려진 제한 사항은 개별
[`core.net.quic`](/ko/docs/stdlib/net/quic),
[`core.net.h3`](/ko/docs/stdlib/net/http3),
[`core.net.tls13`](/ko/docs/stdlib/net/tls) 페이지와
`core-tests/INVENTORY.md`에서 추적됩니다.
