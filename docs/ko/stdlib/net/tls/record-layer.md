---
sidebar_position: 5
title: "TLS 1.3 레코드 계층 (RFC 8446 §5)"
description: "외부 평문 프레이밍, 내부 평문 패딩, AEAD 봉인/열기, 시퀀스 카운터 단조성 및 핸드셰이크 조각 재조립입니다."
status: partial
status_detail: "core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} 전체 스위트와 통합 core-tests/net/tls13 스위트가 인터프리터에서 통과하며, TlsPlaintext/TLSInnerPlaintext 프레이밍, AES-128-GCM 및 ChaCha20-Poly1305 AeadState 봉인/열기와 변조 거부, seal_all, 그리고 HandshakeReassembler를 다룹니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/ko/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 레코드 계층 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record`는 TLS 1.3 핸드셰이크/애플리케이션 페이로드와 전송 스트림 사이에 위치하는 레코드 프레이밍을 구현합니다. 이는 두 가지 RFC 8446 캐리어(carrier)를 모델링합니다:

- **`TlsPlaintext`** — 암호화 이전 레코드 (초기 핸드셰이크 플라이트 및 레거시 `ChangeCipherSpec` 호환성 레코드).
- **`TLSCiphertext`** — 트래픽 키가 설치된 후 `AeadState`가 봉인(seal)하고 여는(open) AEAD 보호 레코드.

## 빠른 시작 {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // 3바이트 내부 패딩으로 봉인합니다. 외부 콘텐츠 타입은 항상 23(ApplicationData)입니다.
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // 변조된 태그는 AeadFailure로 실패하며 rx.seq()를 증가시키지 않습니다.
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // 태그를 복원하면 내부 평문이 인증되고 rx.seq()가 증가합니다.
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## 외부 레코드 (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // {20, 21, 22, 23} 범위의 u8
    ProtocolVersion legacy_record_version;     // 와이어상 항상 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

`ContentType` 코드 포인트 (`core.net.tls13.record.content_type`):

| 코드 | 배리언트 | 용도 |
| :---: | --- | --- |
| `0` | `Invalid` | 절대 기록되지 않음; 수신 시 거부됨 |
| `20` | `ChangeCipherSpec` | 레거시 미들박스 호환성 (§D.4) |
| `21` | `Alert` | 경고 및 치명적 알림 (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` 및 기타 핸드셰이크 메시지 |
| `23` | `ApplicationData` | 모든 암호화된 TLS 1.3 레코드의 외부 레코드 타입 |
| 기타 | `Unknown(UInt8)` | 인식되지 않는 와이어 코드 포인트 |

`core.net.tls13.record.plaintext`의 길이 제한: `MAX_PLAINTEXT_SIZE = 16384` ($2^{14}$) 및 `MAX_CIPHERTEXT_SIZE = 16640` ($2^{14} + 256$). `TlsPlaintext.encode`는 `MAX_PLAINTEXT_SIZE`를 초과하는 조각을 `RecordEncodeError.FragmentTooLarge(Int)`로 거부합니다. `TlsPlaintext`의 필드는 `public(in core.net)` 가시성을 가집니다:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

빈 `Handshake` 레코드는 5바이트 헤더 `[0x16, 0x03, 0x03, 0x00, 0x00]`으로 인코딩됩니다.

## 내부 평문 (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

암호화된 레코드는 항상 외부 콘텐츠 타입 `ApplicationData`(`23`)를 전달합니다. AEAD 암호문 내부에서 복호화된 내부 페이로드는 다음과 같은 레이아웃을 가집니다:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // 실제 내부 ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext`는 후행 0 패딩 바이트를 거슬러 역방향 스캔하여 실제 `ContentType`을 찾습니다:

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

`RecordDecodeError`의 오류 배리언트:

- `RecordDecodeError.NoContentType` — 0이 아닌 콘텐츠 타입 바이트 없이 비어 있거나 모두 0인 복호화된 버퍼.
- `RecordDecodeError.InvalidInnerType` — 디코딩된 내부 콘텐츠 타입이 `ContentType.Invalid`(`0`)인 경우.

## AEAD 봉인 및 열기 (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

각 트래픽 방향은 `AeadState.new(kind, key, iv)`로 초기화된 `AeadState`를 소유합니다(`seq(&self) -> UInt64`로 시퀀스 카운터 확인):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

레코드별 12바이트 논스 (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq`는 빅 엔디안 바이트 순서로 `iv`의 마지막 8바이트와 XOR 연산되며, `iv`의 앞 4바이트는 변경 없이 그대로 통과합니다.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64`이면 `Tls13RecordError.SequenceOverflow`를 반환합니다.
2. 내부 평문(`content || content_type || zeros[padding_len]`)을 구성합니다. `inner.len() > MAX_PLAINTEXT_SIZE`이면 `Tls13RecordError.PlaintextTooLarge(inner.len())`을 반환합니다(패딩 없는 레코드는 최대 `MAX_PLAINTEXT_SIZE - 1` 콘텐츠 바이트를 담을 수 있습니다).
3. AAD로 5바이트 외부 헤더 `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`)를 구성합니다.
4. `(key, nonce, aad)` 아래에서 `inner`를 봉인하고, `seq += 1`을 증가시킨 뒤, `header || ciphertext`를 반환합니다.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. `UInt64` 최댓값에서는 `SequenceOverflow`로, `record.len() < 5 + tag_len`이면 `CiphertextTooShort`로 거부합니다.
2. 외부 타입 `ApplicationData`(그렇지 않으면 `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE`, 그리고 `record.len() == 5 + ct_len`(그렇지 않으면 `CiphertextTooShort`)을 요구합니다.
3. 5바이트 외부 헤더를 AAD로 사용하여 AEAD 태그를 검증합니다. 태그 실패 시 `seq`를 증가시키지 않고 `Tls13RecordError.AeadFailure`를 반환합니다.
4. `seq += 1`을 증가시키고 내부 패딩/타입을 제거합니다. 잘못된 형식의 내부 평문은 `Tls13RecordError.InnerPlaintextMalformed`를 반환합니다.

## 오류 카탈로그 (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| 배리언트 | 원인 |
| --- | --- |
| `SequenceOverflow` | 시퀀스 카운터가 $2^{64} - 1$에 도달함; 호출자는 키 갱신(`KeyUpdate`)하거나 연결을 닫아야 함 |
| `AeadFailure` | AEAD 태그 검증 실패, `AeadKind`와 키 길이 불일치, 또는 미지원 암호 제품군 |
| `PlaintextTooLarge(Int)` | 내부 평문이 `MAX_PLAINTEXT_SIZE`(`16384`)를 초과함 |
| `CiphertextTooShort` | 레코드가 `5 + tag_len`보다 짧거나, 길이가 `MAX_CIPHERTEXT_SIZE`를 초과하거나, 외부 길이가 불일치함 |
| `BadContentType` | 암호화 활성화 후 외부 레코드 타입이 `ApplicationData`(`23`)가 아님 |
| `InnerPlaintextMalformed` | 인증된 평문에 유효한 내부 `ContentType`이 없음 |

## AEAD 암호 제품군 (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // 키 16, 태그 16 — 필수 §9.1
    | Aes256Gcm                  // 키 32, 태그 16 — 권장 §9.1
    | ChaCha20Poly1305           // 키 32, 태그 16 — 필수 §9.1
    | Aes128Ccm                  // 키 16, 태그 16 — 파싱됨, 협상되지 않음
    | Aes128Ccm8                 // 키 16, 태그 8  — 파싱됨, 협상되지 않음
    | Unknown;
```

`AeadKind`는 `key_len()`, `iv_len()`(`12`), `tag_len()`(`Aes128Ccm8`은 `8`, 그 외는 `16`)을 노출합니다. `AeadState.seal`과 `AeadState.open`은 `Aes128Gcm`, `Aes256Gcm`, `ChaCha20Poly1305`를 실행하며, `Aes128Ccm`, `Aes128Ccm8`, `Unknown`은 `Tls13RecordError.AeadFailure`를 반환합니다.

## 단편화 및 핸드셰이크 재조립 (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — `data`를 청크로 나누고 0 패딩으로 각 조각을 봉인합니다(빈 슬라이스는 0바이트를 방출하고 `seq`를 그대로 둡니다). `AeadState.seal`이 1바이트 내부 `ContentType`을 추가한 뒤 `inner.len() <= MAX_PLAINTEXT_SIZE`를 강제하므로, `MAX_PLAINTEXT_SIZE` 바이트 전체 크기의 청크는 `PlaintextTooLarge`를 유발합니다.
- `HandshakeReassembler` — `push(&mut self, bytes: &[Byte])`를 통해 복호화된 `Handshake` 레코드 조각을 버퍼링하고, `buffered(&self) -> Int`로 버퍼링된 길이를 보고하며, `take_next(&mut self) -> Maybe<List<Byte>>`를 통해 4바이트 프레이밍된 완전한 핸드셰이크 메시지를 추출합니다.

## 함께 보기 {#see-also}

- [`core.net.tls13` 개요](/ko/docs/stdlib/net/tls/) — 모듈 구성 및 적합성 상태.
- [키 스케줄](/ko/docs/stdlib/net/tls/keyschedule) — `AeadState`용 키와 IV 도출.
- [`core.net.tls`](/ko/docs/stdlib/net#tls-transport) — `TlsStream` 및 Linux kTLS 오프로드 (`enable_ktls`).
