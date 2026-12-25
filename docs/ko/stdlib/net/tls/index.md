---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "타입 지정 핸드셰이크 단계, 정제 타입으로 증명된 트랜스크립트 및 SMT로 검증된 세션 불변식을 갖춘 RFC 8446 + RFC 8449 + RFC 8879 순수 Verum 구현."
locale: "ko"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "95a4e41f6e6248be"
slug: "/ko/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

완전한 타입 지정 및 정제 검증된 파이프라인을 통해 고수준
[`core.net.tls`](/ko/docs/stdlib/net#tls-transport) 스트림 퍼사드(`TlsStream`,
`TlsConfig`, 그리고 `SSL_CERT_FILE` 및 플랫폼 CA 번들 로딩을 지원하는
`SystemCerts`)를 뒷받침하는 순수 Verum 기반 TLS 1.3 구현입니다. 이 모듈은
다음 명세를 따릅니다:

| 명세 | 제목 | 범위 |
|------|------|------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | 레코드 계층, 핸드셰이크, 키 스케줄, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | 바이트 수준 KAT 커버리지 |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `max_fragment_length` 확장 |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | brotli / zstd 압축 상호 운용 |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | 키 스케줄 프리미티브 |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | QUIC 0-RTT에서 상호 참조 |

Verum의 TLS 1.3 설계는 와이어 미러(wire-mirror) 구현과 의도적으로 두 가지
차별점을 가집니다:

1. **타입 지정 핸드셰이크 단계** — 세션 값이 자신의 핸드셰이크 상태를 타입
   매개변수로 보유합니다. `Handshaking`에서 `Established`로의 전이는 런타임
   검사가 아니라 타입 전이입니다.
2. **의존 매개변수로서의 트랜스크립트 해시** — 각 핸드셰이크 메시지는
   추가되어야 하는 접두사 해시로 인덱싱되므로, 트랜스크립트 불일치 버그(예:
   Lucky-13 유형)가 런타임 프로토콜 중단이 아니라 컴파일 타임 오류가 됩니다.

## 모듈 구성 {#module-map}

| 관심사 | 모듈 | 핵심 타입 |
|--------|------|-----------|
| 레코드 계층 | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| 키 스케줄 | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| 핸드셰이크 드라이버 | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| 타입 지정 세션 | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| 암호 스위트 | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| 명명된 그룹 | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| 서명 스킴 | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| 확장 | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| 경고(Alert) | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / 재개 | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| 핸드셰이크 이후 인증 | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, CertificateRequest 트리거 |
| 재전송 방지 | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, 블룸 필터 + 스트라이크 레지스터 |
| kTLS 오프로드 | `core.net.tls13.record.ktls` | Linux 5.x 커널 오프로드 레코드 계층 |

## 타입 지정 세션 흐름 {#typed-session-flow}

애플리케이션 신뢰 저장소, ClientHello.random용 새로운 32바이트 CSPRNG 값,
그리고 제안할 그룹, 암호 스위트, 서명 스킴 및 ALPN 프로토콜로 클라이언트
구성을 빌드하십시오.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)`는 핸드셰이크를 시작하고 핸드셰이킹 세션과 송신용
ClientHello 바이트를 반환합니다. 디코딩된 핸드셰이크 메시지 하나를 `progress`에
전달하십시오. `Progress.Continue` 또는 `Progress.Done`이 반환한 세션에서
`take_pending()`을 호출하십시오. 이 메서드는 대기 중인 핸드셰이크 메시지를 한
번 전송합니다. 최종 클라이언트 플라이트에는 Finished가 포함됩니다. 레코드
계층은 애플리케이션 데이터를 송신하기 전에 반드시 클라이언트 핸드셰이크 트래픽
키로 해당 메시지를 보호해야 합니다.
[RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

수립된 클라이언트 또는 서버는 `write`와 `recv`를 노출합니다.
`TlsServer<Closed>.connected_summary()`는 닫힌 서버의 수명 동안 협상 요약을
대여합니다. X25519 키 공유 파생(`verum.x25519.scalar_mult`)과 Ed25519
서명/검증(`core.security.ecc.ed25519`) 모두 외부 C 암호화 라이브러리 없이
실행됩니다.

## 키 스케줄 (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

키 스케줄은 선형 HKDF 체인입니다. 각 파생은 별도의 함수로 되어 있으므로
비밀에 잘못된 레이블을 지정하는 실수(예: `server_handshake_secret`에서 `c hs
traffic` 비밀을 파생하는 경우)는 타입 시스템에 의해 포착됩니다:

```text
zero_salt                        PSK (또는 0)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

세 진입점(`early_secret`, `handshake_secret`, `master_secret`)은 서로 다른
타입이며, `derive_secret`은 해시(`Sha256`, `Sha384`)에 대해 모듈 매개변수화되어
있습니다.

## 정제 계약 (V1–V9) {#refinement-contracts-v1-v9}

타입 수준에서 인코딩되고 `verum verify`로 해소되는 불변식입니다:

| # | 불변식 | 모듈 |
|---|--------|------|
| V1 | 레코드 시퀀스 단조 증가 (방향별) | `record` |
| V2 | AEAD 논스 = 정적 IV xor 시퀀스 카운터 (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` 중복 없음 + 비어 있지 않음 | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()`가 해시 종류와 일치 (TLS 1.3 튜플 불변식) | `cipher_suite` |
| V5 | 트랜스크립트 해시가 단조 확장됨 | `handshake.transcript` |
| V6 | 핸드셰이크 이후 인증 CertificateRequest는 0개 이상의 위치에서 허용됨 | `handshake.post_handshake_auth` |
| V7 | 재전송 방지 `(psk_id, ClientHello hash)` 윈도우가 절대 축소되지 않음 | `handshake.zero_rtt_antireplay` |
| V8 | 경고 수준(`Warning`/`Fatal`)이 설명 열거형을 망라함 | `alert` |
| V9 | 키 업데이트 경계 ≥ 기밀성 한계 | QUIC `key_update`와 공유 |

모든 불변식에는 `vcs/specs/L2-standard/net/tls13/` 아래에 정리 파일이
있습니다. 증명은 HKDF가 RFC 5869 명세에 따라 공리화되어 있음에 의존합니다
(`verum audit --framework-axioms`로 확인 가능).

## 0-RTT / 재개 {#0-rtt-resumption}

서버는 클라이언트의 Finished를 수신한 후 NewSessionTicket을 보낼 수 있습니다.
수립된 클라이언트에서 `recv`는 `last_post_handshake()`를 통해 최신 핸드셰이크
이후 이벤트를 사용할 수 있게 합니다. 해당 이벤트가 `NewSession(ticket)`이면
호출자가 티켓을 소유합니다. 다음 핸드셰이크 이후 메시지를 처리하거나 세션을
닫기 전에 티켓을 가져가십시오. `close`는 이 이벤트를 지웁니다.
[RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)`는 새로운 핸드셰이크를 시작합니다. 저장된 티켓을
제시하고 초기 애플리케이션 데이터를 송신하려면 재개 클라이언트 생성자가
필요한데, 공개 API는 이를 제공하지 않습니다.

서버는 반드시 재전송 방지를 강제해야 합니다. `zero_rtt_antireplay`는
RFC 8446 §8에 따라 두 가지 전략, 즉 일회용 티켓(첫 사용 시 폐기)과 `(psk_id,
ClientHello-hash)`에 대한 블룸 필터 중복 제거를 제공합니다.

## 핸드셰이크 이후 인증 (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt`를 사용하면 서버가 핸드셰이크 완료
후 언제든지 `CertificateRequest`를 발급할 수 있습니다. 타입 지정 세션은
클라이언트가 핸드셰이크 이후 `Certificate` 메시지를 보낼 때 전환되는 팬텀
매개변수 `HasClientAuth`를 보유하므로, 애플리케이션 계층은 정제 타입이 적용된
컨텍스트에서 `client.is_authenticated()`를 단언(assert)할 수 있습니다.

## kTLS 오프로드 {#ktls-offload}

`core.net.tls13.record.ktls`는 Linux 5.x 커널 오프로드 레코드 계층을
노출합니다: 핸드셰이크가 완료되면 `TlsClient<Established>`는
`setsockopt(TLS_TX)` / `setsockopt(TLS_RX)`를 통해 트래픽 키를 커널에 넘길 수
있습니다. 이후의 `write`/`read`는 일반 `TcpStream` I/O를 통해 수행되며 커널이
AEAD를 적용합니다. 이를 통해 TLS 1.3 상태 머신 보장을 약화시키지 않으면서도
데이터 평면에서 복사를 한 번 절약할 수 있습니다(핸드셰이크, 키 업데이트, 경고,
핸드셰이크 이후 인증은 모두 Verum에 유지됩니다).

## 테스트 {#testing}

- 바이트 수준 RFC 8448 트레이스:
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- 경고 테스트는 두 수준 모두에서 모든 경고 설명을 검증합니다.
- 재전송 방지 캐시 단위 테스트는 10⁶개 항목의 블룸 필터를 시뮬레이션하여
  오탐률(false-positive rate)을 검증합니다.

## 심층 문서 {#deep-dive-pages}

- [핸드셰이크 상태 머신 (RFC 8446 §4)](/ko/docs/stdlib/net/tls/handshake) —
  타입 지정 상태 기반 클라이언트/서버 진행, 10개 핸드셰이크 메시지 전체,
  트랜스크립트 해시 폴딩 + HRR 재시드, Finished MAC, CertificateVerify 컨텍스트.
- [확장 (RFC 8446 §4.2)](/ko/docs/stdlib/net/tls/extensions) — 와이어 레이아웃을
  포함한 전체 목록: SNI, ALPN, key_share, supported_versions, PSK, early_data,
  signature_algorithms(_cert), cookie, status_request, record_size_limit,
  quic_transport_parameters.
- [키 스케줄 (RFC 8446 §7)](/ko/docs/stdlib/net/tls/keyschedule) —
  HKDF-Expand-Label, Derive-Secret, early → handshake → master 체인, V1/V2 정리.
- [레코드 계층 (RFC 8446 §5)](/ko/docs/stdlib/net/tls/record-layer) —
  TLSPlaintext 외부 헤더, TLSInnerPlaintext, AEAD 봉인/개봉, 논스 구성, V8
  단조 증가성.

## 관련 항목 {#see-also}

- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — QUIC은 CRYPTO 프레임을 통해
  `tls13.handshake`를 사용하며 `session` 표면을 재사용합니다.
- [`core.net.h3`](/ko/docs/stdlib/net/http3/) — ALPN으로 협상된 HTTP/3가 그
  위에서 동작합니다.
- [`core.security`](/ko/docs/stdlib/security/overview) — 인증서 체인 검증
  (`TrustStore.verify(...)`) 및 키 스케줄이 사용하는 암호 / AEAD / KDF
  프리미티브.

## 상태 {#status}

`core.net.tls13`은 순수 Verum 기반 X25519 및 Ed25519 프리미티브를 바탕으로
RFC 8446 1-RTT 및 0-RTT 핸드셰이크 상태 머신, HKDF 키 스케줄,
HelloRetryRequest, 서버 측 핸드셰이크 이후 인증, 재전송 방지 캐시(블룸 필터
및 스트라이크 레지스터 전략), 레코드 보호 및 Linux kTLS 오프로드를 구현합니다.

`core.net.tls13` 하위 모듈 전반의 적합성(conformance) 커버리지는
인터프리터에서 부분적이며, 저장된 티켓을 초기 애플리케이션 데이터와 함께
제시하기 위한 재개 클라이언트 생성자는 공개 `TlsClient` API에 노출되어 있지
않습니다. 하위 모듈별 적합성 상태는 `core-tests/INVENTORY.md`를, RFC 8448
알려진 정답 트레이스 및 SMT로 해소된 정제 정리(`V1`, `V2`, `V8`)는
`vcs/specs/L2-standard/net/tls13/`을 확인하십시오.

모듈 전반의 보안 위생은 상수 시간 비밀 비교, 드롭 시 비밀 바이트 버퍼의 0으로
초기화(zeroisation), 프로토콜 다운그레이드 방지, 플랫폼 CSPRNG 엔트로피,
0-RTT 재전송 방지 및 잘못된 입력 거부를 적용합니다.
