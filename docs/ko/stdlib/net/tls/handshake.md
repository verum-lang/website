---
sidebar_position: 2
title: "TLS 1.3 핸드셰이크 (RFC 8446 §4)"
description: "타입 지정 상태 기반 클라이언트 및 서버 핸드셰이크 상태 머신, 메시지 레이아웃 및 트랜스크립트 폴딩."
locale: "ko"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/ko/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 핸드셰이크 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake`는 TLS 1.3 핸드셰이크의 메시지와 상태를 정의합니다.
클라이언트는 디코딩된 각 핸드셰이크 메시지를 `ClientSm.on_handshake`로 소비하고
다음 상태 또는 TLS 오류를 반환합니다.

## 타입 지정 상태 머신 {#typed-state-machine}

클라이언트 상태는 다음 메시지에 필요한 데이터를 유지합니다.

```verum
// 모든 분기(arm)에는 `Sm` 접미사가 붙습니다. 접미사 없는 이름은 상태
// 레코드 타입이며, 합 타입의 분기는 이들과 이름이 충돌해서는 안 됩니다.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

`ClientSm.start()`는 `LocalDhePool`에서 임시 키 쌍을 가져옵니다. 자체 임시
키 소스를 가진 애플리케이션은 `start_with_key_pool`에 `DhePool`을 전달할 수
있습니다. `DheKeyPair.from_x25519_secret`은 호출자가 제공한 새 개인 키로부터
공개 키 절반을 파생합니다. 클라이언트는 각 공개 공유 값을 전송하고
ServerHello에 대비해 대응하는 개인 키 절반을 보관합니다. X25519가 선택된 경우
QUIC 클라이언트는 TLS ClientHello, 32바이트 난수 및 32바이트 X25519 공개
공유 값을 담은 Initial 플라이트를 송신할 수 있습니다. 이 경로는 소스와 직렬화된
바이트코드 모두에서 인터프리터로 실행됩니다.

`ServerConfig.new`는 리프 우선(leaf-first) DER 인증서 체인, `Heap<dyn
CertSigner>`, `Heap<dyn DhePool>`, 허용 그룹, ALPN 기본 설정 및 암호 스위트를
받습니다. 각 서버 핸드셰이크는 새로운 `ServerHello.random`을 생성합니다. 공유
정책을 사용하는 연결들은 동일한 서명자(signer)를 사용하며 구성된 풀에 자체
임시 키 쌍을 요청합니다. 풀의 잠금은 해당 요청 동안에만 적용됩니다.

`ServerSm`은 ClientHello를 대기한 뒤 자신의 플라이트를 생성하고, 연결된 세션을
보고하기 전에 클라이언트 Finished를 검증합니다.

## 핸드셰이크 메시지 표 {#handshake-message-table}

| 타입 코드 | 메시지 | 모듈 | KAT |
|:---------:|--------|------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | 동일 | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | 동일 | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | 동일 | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | 동일 | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | 동일 | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | 동일 | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | 동일 | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | 동일 | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | 동일 | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (합성 메시지, §4.4.1) | 동일 | [`derive_secret_label_bytes`](#references) |

모든 메시지는 공통 4바이트 래퍼로 인코딩됩니다:

```
[msg_type u8] [length u24] [body ...]
```

인코딩 → 디코딩 왕복 테스트는 방출되는 10개 배리언트 모두에 대해
[`handshake_roundtrip`](#references)에서 수행됩니다.

인코더는 출력에 길이 공간을 예약해 두고 본문 작성이 성공한 뒤에 길이를
채웁니다. 실패한 라이터는 이미 추가한 바이트를 유지합니다. 접두사 범위를
초과하는 본문은 `CodecError.Overflow`를 반환합니다. 공개 `vec_u8`,
`vec_u16`, `vec_u24` 함수에는 동기식 라이터가 필요합니다.

PSK 제안을 위해서는 먼저 `PskIdentity.new(identity, age)`로 각 ID를 생성한
다음, 해당 ID들과 이에 대응하는 바인더를 `OfferedPsks.new`에 전달하십시오. 두
생성자 모두 `Result<..., CodecError>`를 반환합니다. ID는 1–65,535바이트를
담습니다. `encode_binders`는 각 32–255바이트 바인더에 대해 1바이트 길이를
기록합니다. 빈 제안, 32바이트보다 짧은 바인더, 또는 ID와 바인더의 개수가
일치하지 않는 경우는 `CodecError.InvalidValue`로 거부됩니다.

`core.net.tls13.handshake.sni_resolver`의 `ExactMatchResolver`를
`with_exact(host, identity)`, `with_wildcard(pattern, identity)` 및
`with_default(identity)`로 구성하십시오. 각 메서드는 구성된 리졸버를
반환하며, 와일드카드 패턴은 반드시 `*.`로 시작해야 하고 그렇지 않으면
`with_wildcard`는 리졸버를 변경하지 않은 채 그대로 둡니다.
`ServerIdentity.new(chain, signer)`는 리프 우선 인증서 체인과 서명 백엔드를
함께 유지합니다. 정확한 호스트 매칭이 비어 있지 않은 레이블 하나를 일치시키는
와일드카드보다 우선합니다. 기본값은 일치하지 않거나 이름이 없는 경우를
처리합니다. 일치하는 항목이나 기본값이 없는 리졸버는
`SniResolveError.NoMatch` 또는 `SniResolveError.NoSniProvided`를 반환합니다.

현재 인터프리터는 동적으로 구현된 `CertSigner`에 대한 마지막 소유 핸들을
해제할 때 오류를 보고합니다.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← 미들박스 호환성 (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

인코더에 내장된 미들박스 통과 관련 주의 사항:

- `legacy_version`은 항상 `0x0303`이며, 실제 버전은 `supported_versions`
  확장에 들어갑니다.
- `legacy_compression_methods`는 항상 `[0x00]`입니다.
- `legacy_session_id`는 서버가 `legacy_session_id_echo`로 그대로 되돌려주며,
  보통 32바이트 값을 사용합니다.

## ServerHello 및 HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello와 HRR은 동일한 와이어 형식을 공유합니다. 서버는 `random` 필드를
`"HelloRetryRequest"`의 고정 32바이트 SHA-256 해시로 설정하여 "재시도 요청됨"을
알립니다(RFC 8446 §4.1.3):

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

클라이언트 탐지: 수신된 random을 `HRR_RANDOM`과 바이트 단위로 정확히
비교합니다. 서버는 반드시 이 정확한 값을 방출해야 합니다.
[`hrr_random_sentinel`](#references)을 참고하십시오.

## 다운그레이드 센티널 (§4.1.3) {#downgrade-sentinel-4-1-3}

1.2를 협상하도록 강제된 TLS 1.3 지원 서버는 `ServerHello.random`의 마지막
8바이트를 센티널로 설정해야 합니다:

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

1.3을 인식하는 클라이언트는 1.2 ServerHello에서 두 센티널 중 하나를 탐지하면
`TlsError.ProtocolVersion`으로 중단합니다. [`version_codepoints`](#references)를
참고하십시오.

## 트랜스크립트 해시 (§4.4.1) {#transcript-hash-4-4-1}

단일 누적 해시가 `ClientHello1`부터 현재 지점까지의 모든 핸드셰이크 메시지
바이트를 누적합니다. `Transcript.snapshot()`은 SHA-256의 경우 32바이트,
SHA-384의 경우 48바이트의 소유된 `List<Byte>`를 반환합니다. 암호 스위트의
`HashKind`는 `Clone`을 구현합니다. 선택자를 복제하면 트랜스크립트와 키
스케줄에서 사용할 알고리즘이 보존됩니다. 호출자는 트랜스크립트가 추가 메시지를
수신하는 동안에도 스냅샷을 보관하거나 수정할 수 있습니다. HelloRetryRequest는
합성 `message_hash` 레코드로 트랜스크립트를 다시 시드(reseed)합니다.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()`는 활성 해셔를 새 인스턴스로 교체하고 4바이트
접두사 + `Hash(CH1)`을 입력합니다. [`transcript_surface`](#references)를
참고하십시오.

## Finished MAC (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key`는 현재 단계에서 *송신자(writer)*의 트래픽 비밀입니다(클라이언트의
Finished에는 `client_handshake_traffic_secret`, 서버의 Finished에는
`server_handshake_traffic_secret`). Finished 핸드셰이크 메시지의 본문은
표준 4바이트 핸드셰이크 래퍼 외에 추가 프레이밍 없는 정확히 `verify_data`입니다.

두 핸드셰이크 상태 머신 모두 MAC이 협상된 해시 길이를 가지는지 확인하고
상수 시간(constant time)으로 바이트를 비교합니다. 유효한 클라이언트 Finished
이후 서버 상태 머신과 그 완료 출력은 협상된 세션을 공유합니다. 이 출력은 상태
머신이 해제된 이후에도 클라이언트 및 서버 애플리케이션 트래픽 비밀을
유지합니다.

[`finished_mac`](#references) 및 [`finished_encode_kat`](#references)를
참고하십시오.

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

서버 Certificate 메시지 이후 `WaitCertVerify.received_certificate()`는 파싱된
리프 인증서를 대여하고 `received_chain_der()`는 와이어 순서대로 된 원래 DER
항목들을 대여합니다. 이 단계에서 피어는 해당 바이트를 제시한 상태입니다. 피어를
인증하려면 여전히 CertificateVerify, 신뢰 체인 및 호스트 이름 검사, 그리고
Finished 검증이 필요합니다. `StepOutput.is_connected()`는 단계가 수립된 연결을
생성했는지 여부를 보고합니다.

서버 Certificate 메시지를 인코딩하려면 의도한 순서대로 DER 항목을
`CertificateMessage.server_chain`에 전달하십시오. 인코더는 빈 요청 컨텍스트와
빈 항목별 확장 목록을 방출합니다.

서명은 다음 데이터에 대해 계산됩니다:

```
64 × 0x20 (공백 패딩)
|| context_string
|| 0x00
|| Transcript-Hash(Certificate까지 포함)
```

컨텍스트 문자열:

- `"TLS 1.3, server CertificateVerify"` (서버 → 클라이언트)
- `"TLS 1.3, client CertificateVerify"` (클라이언트 → 서버, mTLS)

`CertificateVerify` 메시지는 다음을 담습니다:

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

RFC 8446 §4.4.3은 CertificateVerify에 대해 SHA-1과 PKCS#1 v1.5를 금지하며,
오직 RSA-PSS, ECDSA-SHA2 및 Ed25519/Ed448 스킴만 허용됩니다.
`SignatureScheme.is_valid_for_certificate_verify()`가 이를 강제합니다.

## ClientHello → Finished 왕복 흐름 {#clienthello-finished-round-trip}

전체 1-RTT 플라이트(HRR 없음, 재개 없음):

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [grease 확장]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [기타]
← Certificate
← CertificateVerify
← Finished

→ [선택적 ChangeCipherSpec 미들박스 더미]
→ Finished
→ (애플리케이션 데이터)

← NewSessionTicket × N   (서버가 이를 지연 전송할 수 있음)
```

RFC 8448 부록 A는 이 흐름의 바이트 단위 트랜스크립트를 고정합니다 —
[`rfc8448_simple_1rtt`](#references)를 참고하십시오. 부록 B는 재개 / 0-RTT
변형을, 부록 C는 HRR 변형을 다룹니다.

## 핸드셰이크 이후 {#post-handshake}

- **KeyUpdate (§4.6.3):** 키 회전을 요청하며, 피어는 자신의 KeyUpdate로
  응답해야 합니다(SHOULD). 양쪽 모두 `HKDF-Expand-Label(current, "traffic upd",
  "", len)`을 통해 다음 세대 트래픽 비밀을 파생합니다. V2 정리는 단조 증가
  의무를 해소합니다([`v2_key_update_theorem`](#references) 참고).
- **NewSessionTicket (§4.6.1):** 서버가 마스터 비밀에 바인딩된 재개 자료를
  발급하며, 0-RTT용 `max_early_data_size`를 알리는 `early_data` 확장을
  포함할 수 있습니다.
- **CertificateRequest (§4.6.2):** 핸드셰이크 이후 상호 인증으로,
  클라이언트의 `post_handshake_auth` 확장이 ClientHello 시점에 이를
  선택(opt-in)합니다.

`core.net.tls13.handshake.ticket_issuer`의 함수
`issue_post_handshake_ticket`과 `issue_post_handshake_tickets`는 마지막 인자로
초 단위의 부호 없는 Unix 타임스탬프를 받습니다. 서버는 해당 타임스탬프를
암호화된 티켓 내부에 저장합니다. 각 티켓은 경과 시간 난독화 인자와 논스에 대해
새로운 OS 무작위성을 사용합니다. OS 엔트로피 획득에 실패하면 티켓이 반환되기
전에 발급이 중단됩니다. 클라이언트는 세션을 생성할 때 단조 `Instant`로 로컬
수신 시각을 기록합니다.

`client_session_from_nst`는 수신된 `NewSessionTicket`으로부터 클라이언트 세션을
생성합니다. 불투명 ID와 현재 마스킹된 경과 시간을 생성하려면 해당 세션에서
`offer_identity(now)`를 호출하십시오. 발급자는 암호화된 티켓 내의 유효 기간,
경과 시간 마스크, 발급 시각 및 초기 데이터 제한을 인증합니다. 최대 유효
기간은 7일입니다. 유효 기간이 0이면 재개가 비활성화됩니다.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)`는
`Result<ResumedSession, ResumeVerifyError>`를 반환하며, 여기서
`selected_identity()`는 0 기반의 선택된 ID 인덱스를, `early_data_limit()`는
초기 데이터 바이트 제한을 제공합니다. 10초를 초과하는 경과 시간 차이는 초기
데이터 제한이 0인 1-RTT 재개를 허용합니다. 첫 번째로 제안된 ID만 초기
데이터를 수신할 수 있습니다. 서버는 0-RTT를 수락하기 전에 여전히 배포 환경의
재전송(replay) 방지 보호 장치를 갖추어야 합니다. 선택된 티켓의 바인더가
일치하지 않으면 핸드셰이크는 `ResumeVerifyError.BinderMismatch`로 실패합니다.
검증기는 만료된 티켓, 미래의 발급 시각 및 인증된 유효 기간이 없는 구형 티켓
형식을 건너뜁니다.

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`
