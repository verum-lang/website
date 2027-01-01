---
sidebar_position: 1
title: "core.net.tls13 — TLS 1.3"
description: "타입 지정 핸드셰이크 단계, 선형 HKDF 키 스케줄 및 순수 Verum X25519/Ed25519 프리미티브를 갖춘 RFC 8446, RFC 8449 및 RFC 8879 순수 Verum 구현."
status: partial
status_detail: "코드포인트 하위 모듈(alert, cipher_suite, named_group, sig_scheme, version)은 인터프리터에서 stable 상태이며, 통합 tls13, cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} 및 session.state 스위트는 인터프리터 부분 커버리지(partial)를 갖추고 있습니다. 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/ko/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13`은 Verum의 순수 Verum TLS 1.3 프로토콜 엔진(`core/rings.toml`
기준 **Ring 5 — domain**)입니다. 외부 C TLS 라이브러리 없이 고수준
[`core.net.tls`](/ko/docs/stdlib/net#tls-transport) 스트림 퍼사드(`TlsStream`,
`TlsConfig`, `TlsConnector`, `TlsAcceptor` 및 `SSL_CERT_FILE`과 플랫폼 CA 번들
로딩을 지원하는 `SystemCerts`)를 뒷받침합니다.

## TLS 1.3 계층 선택 {#choosing-a-tls13-layer}

| 요구 사항 | 모듈 | 주요 타입 및 진입점 |
| --- | --- | --- |
| 시스템 루트 CA를 사용하는 고수준 TLS 클라이언트/서버 소켓 | [`core.net.tls`](/ko/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| 타입 지정 sans-I/O 클라이언트/서버 세션(`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| 직접 RFC 8446 핸드셰이크 상태 머신, 확장 및 SNI 라우팅 | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| 선형 HKDF 키 스케줄 및 트랜스크립트 해싱 | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| 레코드 보호, 프레이밍 및 암호 스위트/그룹/서명 협상 | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| 0-RTT 초기 데이터, 세션 티켓 및 재전송 방지 | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## 빠른 시작 {#quick-start}

네트워크 소켓을 열지 않고 TLS 1.3 암호 스위트를 협상하며 Ed25519 서명 기능을 검증합니다:

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## 명세 준수 {#specification-alignment}

| 명세 | 제목 | 범위 |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | 레코드 계층, 핸드셰이크 상태 머신, HKDF 키 스케줄, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | 와이어 수준 트레이스 정합 |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | `record_size_limit` 확장 |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | 확장성 GREASE 헬퍼 |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | `compress_certificate` 확장 및 압축된 인증서 메시지 |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | 키 스케줄 유도 프리미티브 |

Verum의 TLS 1.3은 두 가지 구조적 속성을 강조합니다:

1. **타입 지정 세션 및 핸드셰이크 단계** — `TlsClient<Phase>`와 `TlsServer<Phase>`는 생명주기 단계(`Handshaking`, `Established`, `Closed`)를 타입 수준에서 전달하며, `ClientSm` / `ServerSm`은 각 RFC 8446 핸드셰이크 단계를 명시적 상태 배리언트로 인코딩합니다.
2. **단계별 키 스케줄 및 단조 트랜스크립트** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` 및 `TrafficSecret`은 `Transcript`의 스냅샷을 소비하는 구별된 타입이므로 단계 간 비밀 오용을 방지합니다.

## 모듈 지도 {#module-map}

| 관심사 | 모듈 | 주요 타입 및 함수 |
| --- | --- | --- |
| 레코드 계층 | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| 키 스케줄 | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| 핸드셰이크 상태 머신 | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (`client_sm.Tls13ClientConfig`의 별칭), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| 타입 지정 세션 | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| 암호 스위트 | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| 명명된 그룹 | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| 서명 스킴 | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| 확장 | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| 경고 및 오류 | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT 및 재개 | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| 재전송 방지 | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| SNI 라우팅 | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| 인증서 압축 | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` 및 RFC 8701 코드포인트 헬퍼 |

## 타입 지정 세션 흐름 {#typed-session-flow}

애플리케이션 `TrustStore`, `ClientHello.random`용 새 32바이트 CSPRNG 값,
그리고 제안할 명명된 그룹, 암호 스위트, 서명 스킴 및 ALPN 프로토콜로
클라이언트 구성을 만듭니다:

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)`는 핸드셰이크를 시작하고 송신할 `ClientHello`
핸드셰이크 바이트를 담은 `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>`를
반환합니다. 디코딩된 각 피어 핸드셰이크 메시지를
`progress(self, &inbound) -> Result<Progress, TlsError>`(현재 핸들을 소비함)에
전달하십시오.
`Progress.Continue` 또는 `Progress.Done` 내부에서 반환된 세션에 `take_pending()`을
호출해 대기 중인 송신 핸드셰이크 바이트를 한 번 비워 내십시오. 최종 클라이언트
플라이트(flight)는 `Finished`를 실어 나르며, 레코드 계층은 애플리케이션 데이터를
보내기 전에 클라이언트 핸드셰이크 트래픽 키로 이를 보호합니다([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

수립된 `TlsClient<Established>` 또는 `TlsServer<Established>`는 `write(&mut self, data: &[Byte])`와
`recv(&mut self, wire: &[Byte])`를 노출합니다. `TlsServer<Closed>.connected_summary()`는
닫힌 서버의 수명 동안 협상 요약을 차용합니다. X25519 키 교환과 Ed25519
서명/검증(`core.security.ecc.ed25519`) 모두 외부 C 암호화 라이브러리 없이 순수
Verum으로 실행됩니다.

## 키 스케줄 (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

키 스케줄은 단계 간 비밀 혼동이 컴파일 타임에 거부되도록 각 단계마다 구별된
타입을 사용하는 선형 HKDF 체인입니다:

```text
zero_salt                        PSK (or zero)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` 및 `TrafficSecret`은
`core.net.tls13.keyschedule.schedule`에 위치하며 `HashKind.Sha256`과
`HashKind.Sha384`를 모두 지원합니다.

## 프로토콜 불변식 {#protocol-invariants}

모듈 아키텍처는 타입과 코덱 전반에 걸쳐 다음 핵심 RFC 8446 불변식을 강제합니다:

| 불변식 | 강제 위치 |
| --- | --- |
| 방향별 AEAD 시퀀스 카운터는 단조 증가하며 `UInt64` 오버플로 시 fail-closed 처리됨 | `core.net.tls13.record.aead` (`AeadState`) |
| 레코드별 AEAD 논스는 정적 12바이트 IV XOR 빅엔디안 64비트 시퀀스 카운터와 같음 (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()`는 중복 없이 비어 있지 않으며, `CertificateVerify`에서 SHA-1과 RSA PKCS#1 v1.5는 거부됨 | `core.net.tls13.sig_scheme` |
| 각 `CipherSuite`는 RFC 8446 `(AeadKind, HashKind)` 쌍으로 깔끔하게 매핑됨 | `core.net.tls13.cipher_suite` |
| `Transcript`는 단조 확장되며 HelloRetryRequest 시 합성 `message_hash`로 재시드됨 (§4.4.1) | `core.net.tls13.handshake.transcript` |
| 다운그레이드 센티넬(`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`)이 다운그레이드된 핸드셰이크를 중단시킴 (§4.1.3) | `core.net.tls13.version` & `client_sm` |
| 회전하는 2-버킷 블룸 필터 `ReplayCache`가 유예 중첩 구간을 포함한 전체 신선도 창을 다룸 (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| `Finished` 및 PSK 바인더에 대한 상수 시간 MAC 검증 | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="비밀 버퍼 처리"}
`SecretBytes`는 `List<Byte>`를 타입 지정 비밀 캐리어로 감쌉니다. 드롭 시 자동
영점화는 아직 컴파일러에 의해 생성되지 않으므로, 엄격한 메모리 삭제 요구
사항이 있는 호출자는 드롭하기 전에 민감한 버퍼를 명시적으로 덮어써야 합니다.
:::

## 0-RTT 및 세션 재개 {#0-rtt-and-session-resumption}

클라이언트의 `Finished`를 수신한 후 서버는 `core.net.tls13.handshake.ticket_issuer`를
통해 하나 이상의 `NewSessionTicket` 메시지를 발급할 수 있습니다. 수립된
클라이언트에서 `recv`는 `last_post_handshake()`를 통해 최신 핸드셰이크 후
이벤트를 노출합니다. 이 메서드가 `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`를
반환하면 다음 핸드셰이크 후 메시지를 처리하거나 `close()`(`TlsClient<Closed>`로
전이하며, 이 상태에서는 `last_post_handshake()`가 더 이상 노출되지 않음)를
호출하기 전에 티켓의 소유권을 가져가십시오.

`TlsClient.new(config)`는 항상 새로운 1-RTT 핸드셰이크를 시작합니다. 저장된
티켓을 제시하고 초기 애플리케이션 데이터를 보내는 공개 재개 클라이언트
생성자는 아직 `TlsClient`에 노출되어 있지 않습니다. 서버 측 PSK
검증(`core.net.tls13.handshake.resume_verify.verify_offered_psks`)과 0-RTT
재전송 방지(`ReplayCache` 회전 블룸 필터 및 일회용 티켓 추적)는 sans-I/O
구성 요소로 제공됩니다.

## 핸드셰이크 후 인증 및 kTLS 오프로드 {#post-handshake-authentication-ktls-offload}

- **핸드셰이크 후 인증 (RFC 8446 §4.6.2)**: `core.net.tls13.handshake.extension`은 `Extension.PostHandshakeAuthExt` 와이어 확장(ID 49)을 모델링하고 `core.net.tls13.handshake.messages`는 `CertificateRequest`(타입 13)를 인코딩/디코딩합니다. 자동 핸드셰이크 후 클라이언트 재인증은 `TlsClient`/`TlsServer`에 연결되어 있지 않습니다.
- **커널 TLS (kTLS) 오프로드**: kTLS는 `core.net.tls13.record` 내부가 아니라 스트림 래퍼 [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/ko/docs/stdlib/net#tls-transport)에 노출됩니다. Linux 소켓에서 TLS 1.3 핸드셰이크가 완료되면 `enable_ktls`가 협상된 트래픽 키를 커널 소켓에 설치하므로, 핸드셰이크, 키 갱신 및 경고 로직은 Verum에 유지한 채 이후 읽기와 쓰기의 AEAD를 커널로 오프로드할 수 있습니다.

## 심층 가이드 페이지 {#deep-dive-pages}

- [핸드셰이크 상태 머신 (RFC 8446 §4)](/ko/docs/stdlib/net/tls/handshake) — `ClientSm` / `ServerSm` 진행, 핸드셰이크 메시지, 트랜스크립트 폴딩, HRR 재시드, `Finished` MAC, `CertificateVerify` 및 재개 티켓 검증.
- [확장 (RFC 8446 §4.2)](/ko/docs/stdlib/net/tls/extensions) — 와이어 레이아웃, 전달자 컨텍스트, GREASE, PSK, 초기 데이터 및 QUIC 전송 매개변수를 포함한 확장 카탈로그.
- [키 스케줄 (RFC 8446 §7)](/ko/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, 초기/핸드셰이크/마스터 유도, 트래픽 키 및 `KeyUpdate` 순환.
- [레코드 계층 (RFC 8446 §5)](/ko/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, 내부 평문 패딩, `AeadState` 봉인/열기, 논스 구성 및 `HandshakeReassembler`.

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.net.tls13` (통합) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## 참고 항목 {#see-also}

- [`core.net.tls`](/ko/docs/stdlib/net#tls-transport) — 고수준 `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` 및 `enable_ktls`.
- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — QUIC은 `CRYPTO` 프레임 내부에 `core.net.tls13.handshake`를 실어 나릅니다.
- [`core.net.h3`](/ko/docs/stdlib/net/http3/) — QUIC 위에 계층화된 ALPN 협상 HTTP/3.
- [`core.security`](/ko/docs/stdlib/security/overview) — X.509 `TrustStore.verify`, AEAD, 타원 곡선 및 HKDF 프리미티브.
