---
sidebar_position: 2
title: "TLS 1.3 핸드셰이크 (RFC 8446 §4)"
description: "타입 지정 상태 기반 클라이언트 및 서버 핸드셰이크 상태 머신, 메시지 레이아웃, 트랜스크립트 폴딩 및 세션 티켓 검증."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} 및 통합 tls13 스위트가 인터프리터에서 통과합니다. core-tests/net/tls13/handshake/client_sm은 아직 미검증(unverified) 상태로 남아 있으며, 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/ko/docs/stdlib/net/tls/handshake"
---

# TLS 1.3 핸드셰이크 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake`는 TLS 1.3 핸드셰이크의 메시지, 코덱, 트랜스크립트
해시 및 클라이언트/서버 상태 머신을 정의합니다. 클라이언트는 디코딩된 각
핸드셰이크 메시지를 `ClientSm.on_handshake`를 통해 소비하고 다음 상태와 함께
`StepOutput` (또는 `TlsError`)을 반환합니다.

## 빠른 시작 {#quick-start}

세션 재개를 위한 TLS 1.3 사전 공유 키(PSK) 신원 항목을 생성하고 검증합니다:

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## 타입 지정 상태 머신 {#typed-state-machine}

`ClientSm`의 각 분기(arm)는 다음 합법적 핸드셰이크 메시지에 필요한 정확한 상태를
보유합니다:

```verum
// 모든 분기(arm)에는 기반 상태 레코드 타입과 이름이 충돌하지 않도록
// `Sm` 접미사가 붙습니다.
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

- `ClientSm.start()`는 `LocalDhePool`에서 임시 키 쌍을 얻습니다. 사용자 정의
  키 생성을 제공하는 애플리케이션은 `start_with_key_pool`에 `&mut dyn DhePool`을
  전달합니다. `DheKeyPair.from_x25519_secret`은 호출자가 새로 제공한 비밀 키로부터
  공개 키 절반을 파생합니다.
- `ServerConfig.new`는 리프 우선(leaf-first) DER 인증서 체인, `Heap<dyn CertSigner>`,
  `Heap<dyn DhePool>`, 허용되는 `NamedGroup` 값, ALPN 기본 설정 및 `CipherSuite`
  값을 받습니다. 각 핸드셰이크는 새로운 `ServerHello.random`을 추출하고 구성된
  풀에서 자체 임시 키 쌍을 요청합니다.
- `ServerSm`은 `ClientHello`를 소비하고, 서버 플라이트(`ServerHello`,
  `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`)를
  방출하며, 연결된 세션으로 전이하기 전에 클라이언트의 `Finished`를 검증합니다.

:::note{title="동적 CertSigner 핸들에 대한 인터프리터 참고 사항"}
인터프리터는 현재 동적으로 구현된 `CertSigner`에 대한 마지막 소유 핸들을
해제할 때 오류를 보고합니다.
:::

## 핸드셰이크 메시지 표 {#handshake-message-table}

| 타입 코드 | 메시지 | 모듈 | RFC 8446 절 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (합성 HRR 다이제스트) | `handshake.transcript` | §4.4.1 |

모든 핸드셰이크 메시지는 공통 4바이트 래퍼를 사용합니다:

```text
[msg_type u8] [length u24] [body ...]
```

길이 접두사 도우미(`handshake.codec`의 `vec_u8`, `vec_u16`, `vec_u24`)는 출력
버퍼에 접두사 공간을 예약하고 동기식 라이터 클로저가 반환된 후 길이를 채워
넣습니다. 본문이 접두사 폭을 초과하면 `CodecError.Overflow`를 반환하며, 실패한
라이터는 이미 기록된 바이트를 버퍼에 남깁니다.

### PSK 제안 및 SNI 해석 {#psk-offers-and-sni-resolution}

- **PSK 제안 (`handshake.psk`)**: `PskIdentity.new(identity, age)`(1–65,535바이트)로 각 신원을 생성하고 `OfferedPsks.new(identities, binders)`로 제안을 조립합니다. `encode_binders`는 각 32–255바이트 바인더에 대해 1바이트 길이를 방출합니다. 빈 제안, 32바이트보다 짧은 바인더 또는 개수 불일치는 `CodecError.InvalidValue`로 실패합니다.
- **SNI 해석 (`handshake.sni_resolver`)**: `ExactMatchResolver`를 `with_exact(host, identity)`, `with_wildcard(pattern, identity)`(패턴은 반드시 `*.`로 시작해야 함), `with_default(identity)`로 구성하고 `ServerIdentity.new(chain, signer)`를 통해 리프 우선 체인과 서명자를 짝짓습니다. 정확한 호스트 이름이 단일 레이블 와일드카드보다 우선하며, 와일드카드는 기본값보다 우선합니다. 일치하지 않거나 이름이 없는 경우 `SniResolveError.NoMatch` 또는 `SniResolveError.NoSniProvided`가 반환됩니다.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // 미들박스 호환성 (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

`ClientSm`이 채우고 `ServerHello`에서 검증하는 미들박스 호환성 요구 사항(`encode_client_hello`는 전달된 필드를 그대로 기록함):

- `legacy_version`은 항상 `0x0303`입니다. TLS 1.3(`0x0304`)은 `supported_versions` 확장에서 협상됩니다.
- `legacy_compression_methods`는 항상 `[0x00]`입니다.
- `legacy_session_id`는 서버가 `legacy_session_id_echo`로 되돌려 보냅니다.

## `ServerHello`, `HelloRetryRequest` 및 다운그레이드 센티널 {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello`와 `HelloRetryRequest`는 동일한 와이어 레이아웃을 공유합니다.
서버는 `ServerHello.random`을 `"HelloRetryRequest"`의 고정 32바이트 SHA-256
다이제스트(RFC 8446 §4.1.3)로 설정하여 재시도를 알립니다:

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

일반 `ServerHello`와 HRR을 구분하려면 `is_hello_retry_request(&server_hello)`를
사용하십시오.

RFC 8446 §4.1.3에 따라 TLS 1.2 또는 1.1을 협상하는 TLS 1.3 지원 서버는
`ServerHello.random`의 끝에 8바이트 센티널을 배치합니다:

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm`은 두 센티널 중 하나를 탐지하면 `TlsError.ProtocolVersion`으로 중단합니다.

## 트랜스크립트 해시 (§4.4.1) {#transcript-hash-4-4-1}

`Transcript`는 `ClientHello1`부터 모든 핸드셰이크 메시지 바이트를 누적합니다.
`Transcript.snapshot()`은 실행 중인 해셔를 변경하지 않고 `HashKind.Sha256`의
경우 32바이트, `HashKind.Sha384`의 경우 48바이트의 소유된 `List<Byte>`를
반환합니다. `HelloRetryRequest` 시 `Transcript.reseed_for_hrr()`은 실행 중인
해셔를 합성 `message_hash` 프레이밍으로 시드된 새 인스턴스로 교체합니다:

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## `Finished` MAC (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key`는 송신자의 핸드셰이크 트래픽 비밀키(`client_handshake_traffic_secret`
또는 `server_handshake_traffic_secret`)입니다. 두 상태 머신 모두 정확한
다이제스트 길이를 검증하고 `verify_data`를 상수 시간으로 비교합니다. 클라이언트의
`Finished`를 검증한 후, `ServerSm`은 상태 머신이 해제된 뒤에도 애플리케이션 트래픽
비밀키를 사용할 수 있도록 완료 출력과 협상된 세션을 공유합니다.

## `Certificate` 및 `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

서버 `Certificate` 메시지를 처리한 후 `WaitCertVerify.received_certificate()`는
파싱된 리프 인증서를 대여하고 `received_chain_der()`은 와이어 순서대로 원시 DER
항목들을 대여합니다. 피어 인증은 `CertificateVerify`, 신뢰 체인/호스트 이름
검증 및 `Finished`가 성공할 때까지 완료되지 않습니다. `StepOutput.is_connected()`는
핸드셰이크가 완료되었을 때를 보고합니다.

서버 체인을 인코딩하려면 리프 우선 DER 항목들을 `CertificateMessage.server_chain`에
전달하십시오. 이 함수는 빈 요청 컨텍스트와 빈 항목별 확장을 방출합니다.

`CertificateVerify`는 다음에 대해 서명합니다:

```text
64 * 0x20 (ASCII 공백)
|| context_string
|| 0x00
|| Transcript-Hash(Certificate까지 포함)
```

컨텍스트 문자열은 `"TLS 1.3, server CertificateVerify"`(서버→클라이언트) 및
`"TLS 1.3, client CertificateVerify"`(클라이언트→서버)입니다. RFC 8446 §4.4.3에
따라 `CertificateVerify`에서 SHA-1과 RSA PKCS#1 v1.5는 금지되며,
`SignatureScheme.is_valid_for_certificate_verify()`가 이 규칙을 강제합니다.

## 전체 1-RTT 플라이트 {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [grease extensions]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [선택적 ChangeCipherSpec 미들박스 호환성]
-> Finished
-> (애플리케이션 데이터)

<- NewSessionTicket * N
```

## 핸드셰이크 이후 메시지 및 티켓 재개 {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)**: `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`을 통해 애플리케이션 트래픽 키를 교체합니다.
- **`NewSessionTicket` (§4.6.1)**: `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}`는 마지막 인자로 부호 없는 Unix 타임스탬프(초)를 받으며, 새로운 OS 엔트로피를 사용하여 암호화된 티켓 내부에서 수명, 나이 마스크, 발급 시각 및 조기 데이터 제한을 인증하고(엔트로피 실패 시 안전 실패), `lifetime_seconds > 604_800`(7일)을 `IssueError.Ticket(TicketError.MalformedTicket)`로 거부합니다(수명 `0`은 재개를 비활성화함).
- **클라이언트 재개 상태 (`handshake.resumption`)**: `client_session_from_nst`는 로컬 단조 수신 시각을 기록하는 `ClientSession`을 생성하고, `offer_identity(now)`는 불투명 신원과 난독화된 티켓 나이를 계산합니다.
- **서버 PSK 검증 (`handshake.resume_verify`)**: `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)`는 `Result<ResumedSession, ResumeVerifyError>`를 반환하여 `selected_identity()`(0-기반 인덱스)와 `early_data_limit()`을 노출합니다. 10초를 초과하는 나이 편차(age skew)는 조기 데이터 제한이 0인 1-RTT 재개를 허용합니다. 인덱스 `0`의 신원만 조기 데이터를 수신할 수 있으며, 서버는 여전히 재전송 방어(`core.net.tls13.handshake.zero_rtt_antireplay`)를 강제해야 합니다. 바인더 불일치는 `ResumeVerifyError.BinderMismatch`로 실패하며, 만료되었거나 미래 날짜이거나 인증되지 않은 레거시 티켓은 건너뜁니다.

## 함께 보기 {#see-also}

- [`core.net.tls13` 개요](/ko/docs/stdlib/net/tls/) — 모듈 맵 및 적합성 표.
- [확장 (RFC 8446 §4.2)](/ko/docs/stdlib/net/tls/extensions) — 캐리어 컨텍스트 및 와이어 형식.
- [키 스케줄 (RFC 8446 §7)](/ko/docs/stdlib/net/tls/keyschedule) — 비밀키 파생 체인.
- [레코드 계층 (RFC 8446 §5)](/ko/docs/stdlib/net/tls/record-layer) — AEAD 프레이밍 및 `HandshakeReassembler`.
