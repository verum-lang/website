---
sidebar_position: 5
title: "TLS 1.3 레코드 계층 (RFC 8446 §5)"
description: "외부 평문 프레이밍, 내부 평문 패딩, AEAD 봉인/열기 및 시퀀스 카운터 단조성."
locale: "ko"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/ko/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 레코드 계층 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record`는 핸드셰이크 메시지 송출과 네트워크 사이에 위치하는
레코드 래핑(wrapping)을 구현합니다. 이 계층에는 두 가지 캐리어(carrier)가 있습니다:

- **TLSPlaintext** — 암호화 이전의 레코드(초기 핸드셰이크, 미들박스 호환성을 위한 더미 ChangeCipherSpec).
- **TLSCiphertext** — 키 설치(key installation) 이후 AEAD로 봉인(seal)된 레코드.

## 외부 레코드 (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, one of {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

`ContentType` 코드포인트(`core.net.tls13.record.content_type`):

| 코드 | 이름 | 용도 |
|:---:|------|-----|
| 0 | `Invalid` | 절대 기록되지 않으며, 수신 시 거부됨 |
| 20 | `ChangeCipherSpec` | 레거시 더미, §D.4 미들박스 호환용 |
| 21 | `Alert` | 경고/치명적 알림 (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello 등 |
| 23 | `ApplicationData` | 모든 암호화된 레코드의 외부 타입 |
| 기타 | `Unknown(UInt8)` | 인식되지 않은 와이어(wire) 코드포인트 |

상수: `legacy_record_version`은 와이어 상에서 항상 `0x0303`입니다
(TLS 1.2 센티넬 값이며, 실제 버전은 `supported_versions`를 통해 협상됩니다).

`core.net.tls13.record.plaintext`의 프래그먼트(fragment) 길이 상한:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) 및 `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode`는 `MAX_PLAINTEXT_SIZE`보다 큰 프래그먼트를
`RecordEncodeError.FragmentTooLarge(Int)`로 거부합니다.
`TlsPlaintext`의 필드는 `public(in core.net)`이므로, 평문 레코드는
`core.net` 내부의 핸드셰이크 및 세션 계층에 의해 구성됩니다:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

빈 Handshake 레코드의 바이트 단위 정확한 레이아웃:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type legacy ver. length = 0
```

[`tls_plaintext_encode_kat`](#references)를 참조하십시오.

## 내부 평문 (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

키 설치 이후 와이어에는 암호문이 전송되며, 복호화된 내부 블롭(blob)은
다음과 같은 형태를 가집니다:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← real type
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

*외부* ContentType은 내부 타입과 무관하게 항상 `ApplicationData` (23)입니다.
복호화 후 `parse_inner_plaintext`는 후행 0 바이트(trailing zero bytes)를 역방향으로
스캔하여 실제 `ContentType` 바이트를 찾습니다:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

거부 조건(`core.net.tls13.record.plaintext`의 `RecordDecodeError`):

- **`RecordDecodeError.NoContentType`** — 비어 있거나 모두 0으로만 구성된 블롭(패딩만 존재하며 0이 아닌 콘텐츠 타입 바이트가 없음).
- **`RecordDecodeError.InvalidInnerType`** — 디코딩된 내부 콘텐츠 타입이 `ContentType.Invalid`(`0`)일 때 사용되는 예약된 오류 배리언트.

[`inner_plaintext_roundtrip`](#references)를 참조하십시오.

## AEAD 봉인 / 열기 (§5.2) {#aead-seal-open-5-2}

방향별 `AeadState`는 트래픽 키, 정적 IV 및 단조 증가하는 시퀀스 카운터를 보유합니다
(필드는 비공개이며, `AeadState.new(kind, key, iv)`로 생성하고 `seq(&self)`로 카운터를 조회합니다):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

레코드별 논스(nonce) (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq`는 빅 엔디안(big-endian) 바이트 순서로 `iv`의 *마지막 8바이트*와 XOR 연산되며,
`iv`의 처음 4바이트는 변경되지 않고 그대로 통과합니다.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64`이면 `Tls13RecordError.SequenceOverflow`를 반환합니다.
2. 내부 평문(`content || content_type || zeros[padding_len]`)을 구성합니다.
   `inner.len() > MAX_PLAINTEXT_SIZE`이면 `Tls13RecordError.PlaintextTooLarge(inner.len())`으로
   거부합니다(따라서 패딩이 없는 레코드는 최대 `MAX_PLAINTEXT_SIZE - 1`바이트의 콘텐츠를 담을 수 있습니다).
3. AAD = 5바이트 외부 헤더 `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`를 계산합니다.
   여기서 `ct_len = inner.len() + tag_len`입니다.
4. 위 방식대로 논스를 계산하고 `(key, nonce, aad)`로 `inner`를 봉인합니다.
5. `seq += 1`을 증가시키고 외부 헤더 + 암호문을 출력합니다.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64`이면 `SequenceOverflow`로,
   `record.len() < 5 + tag_len`이면 `CiphertextTooShort`로 거부합니다.
2. 외부 타입이 `ApplicationData`여야 합니다(그렇지 않으면 `BadContentType`).
   16비트 헤더 길이 `ct_len <= MAX_CIPHERTEXT_SIZE`이고 `record.len() == 5 + ct_len`인지
   확인합니다(그렇지 않으면 `CiphertextTooShort`).
3. 정적 IV와 현재 시퀀스 번호로부터 논스를 파생하고, 5바이트 외부 헤더를 AAD로 사용하여
   암호문을 인증합니다. 유효하지 않은 태그이거나 잘못된 키인 경우
   `Tls13RecordError.AeadFailure`를 반환하며 `seq`는 변경되지 않습니다.
4. 인증이 성공한 후 `seq += 1`을 증가시키고 내부 콘텐츠 타입과 페이로드를 파싱합니다.
   형식이 잘못된 내부 평문은 증가 이후 `Tls13RecordError.InnerPlaintextMalformed`를 반환합니다.

시퀀스 카운터 단조성 계약은 [`v8_aead_seq_theorem`](#references)에서 검증됩니다.

## 오류 목록 {#error-catalogue}

레코드 계층 실패를 매칭하려면 `core.net.tls13`(또는 `core.net.tls13.record`)에서
`Tls13RecordError`를 마운트(`mount`)하십시오:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — 시퀀스 카운터가 `UInt64` 최댓값(`2⁶⁴ − 1`)에 도달했습니다.
  호출자는 키를 재설정(rekey)하거나 연결을 닫아야 합니다.
- `AeadFailure` — 태그 검증에 실패했거나, 키 길이가 `AeadKind`와 일치하지 않거나,
  암호 제품군이 봉인/열기에 지원되지 않습니다. 변조 및 잘못된 키 사례는 모두
  [`aead_state_roundtrip`](#references)에서 다룹니다.
- `PlaintextTooLarge(Int)` — 내부 평문 길이가 `MAX_PLAINTEXT_SIZE`를 초과했습니다.
- `CiphertextTooShort` — 레코드가 `5 + tag_len`보다 짧거나, 길이 필드가
  `MAX_CIPHERTEXT_SIZE`를 초과하거나, 외부 길이가 버퍼 길이와 일치하지 않습니다.
- `BadContentType` — 키 설치 이후 수신된 외부 레코드의 타입 ≠ `ApplicationData`입니다.
- `InnerPlaintextMalformed` — 인증된 페이로드에 유효한 내부 `ContentType`이 포함되어 있지 않습니다.

## AEAD 암호 제품군 {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // 키 16, 태그 16 — 필수 §9.1
    | Aes256Gcm                  // 키 32, 태그 16 — 권장 §9.1
    | ChaCha20Poly1305           // 키 32, 태그 16 — 필수 §9.1
    | Aes128Ccm                  // 키 16, 태그 16 — 파싱됨, 협상되지 않음
    | Aes128Ccm8                 // 키 16, 태그 8  — 파싱됨, 협상되지 않음
    | Unknown;
```

`AeadKind`는 `key_len()`, `iv_len()`(항상 `12`), 및 `tag_len()`(`Aes128Ccm8`의 경우 `8`,
그 외에는 `16`)을 제공합니다. [`aead_kind_sizes`](#references)를 참조하십시오.
`AeadState.seal`과 `AeadState.open`은 `Aes128Gcm`, `Aes256Gcm` 및 `ChaCha20Poly1305`를
구현합니다. `Aes128Ccm`, `Aes128Ccm8` 및 `Unknown`은 암호 스위트 진단을 위해 파싱되며
`seal` 또는 `open`에 전달되면 `Tls13RecordError.AeadFailure`를 반환합니다.

## 단편화 (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment`는 두 가지 헬퍼를 제공합니다:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  `data`를 최대 `MAX_PLAINTEXT_SIZE`바이트 단위의 청크로 분할하고 패딩 없이(zero padding)
  각 청크를 봉인합니다(빈 슬라이스는 0바이트를 출력하며 `seq`를 전진시키지 않습니다).
  참고로 `AeadState.seal`은 1바이트 내부 `ContentType`을 추가한 후
  `inner.len() <= MAX_PLAINTEXT_SIZE`를 검사하므로, 패딩 없는 단일 레코드는 최대
  `MAX_PLAINTEXT_SIZE - 1`바이트의 콘텐츠를 수용합니다. `MAX_PLAINTEXT_SIZE`바이트 전체의
  청크는 `PlaintextTooLarge`를 발생시킵니다.
- `HandshakeReassembler` — `push(&mut self, bytes: &[Byte])`를 통해 열린 `Handshake`
  레코드 페이로드를 버퍼링하고, `buffered(&self) -> Int`로 버퍼링된 길이를 보고하며,
  `take_next(&mut self) -> Maybe<List<Byte>>`를 통해 완전한 4바이트 프레임 핸드셰이크
  메시지(1바이트 타입 + 24비트 빅 엔디안 길이 + 본문)를 꺼냅니다.

[`fragment_reassembler`](#references) 및
[`seal_all_fragmenting`](#references)를 참조하십시오.

## 참고 자료 {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
