---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: "키 기반 메시지 인증 코드 — HMAC-SHA-{256, 384, 512, 1} 및 Poly1305 일회용 인증자."
status: partial
status_detail: "순수 Verum HMAC 및 Poly1305 구현입니다. core-tests/mac/hmac 및 core-tests/mac/poly1305의 인터프리터 적합성 스위트가 RFC 4231(SHA-256/384/512), RFC 2202(SHA-1), RFC 8439 §2.5.2(Poly1305), 스트리밍 청크 동등성, 긴 키 사전 해싱 및 상수 시간 verify 긍정/부정 검사를 검증합니다. 네이티브 AOT 동등성은 별도 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/ko/docs/stdlib/mac"
---

# `core.mac` — 메시지 인증 코드(키 기반) {#core-mac-message-authentication-codes-keyed}

**Ring 1.5 (`byte-primitive`) — 순수 Verum 키 기반 메시지 인증 코드**

**메시지 인증 코드(Message Authentication Code, MAC)**는 공유된 비밀 키와
메시지로부터 고정 크기 태그를 계산하여 **인증성**(키 보유자가 생성함)과
**무결성**(전송 중 변경되지 않음)을 모두 증명합니다.

| 프리미티브 | 비밀 키 | 공개 검증자 | 대표 용도 |
|---|---|---|---|
| 해시 (`core.hash.crypto`) | 없음 | 누구나 | 콘텐츠 식별자, 커밋먼트 |
| MAC (`core.mac`) | 공유 키 | 키 보유자만 | 쿠키, API 토큰, HKDF/PBKDF2, AEAD 태그 |
| 서명 (`core.security.ecc`, `core.security.sig`) | 개인 서명 키 | 공개 키를 가진 누구나 | 인증서, 릴리스 서명, JWT RS/EdDSA |

`core.mac`에는 두 가지 MAC 계열이 제공됩니다:

- **[HMAC](#hmac)** (`core.mac.hmac`) — SHA-256, SHA-384, SHA-512 및 레거시 SHA-1 기반 범용 키 해시입니다. 임의의 키 길이에서 동작하며 여러 메시지에 걸쳐 재사용할 수 있습니다. 기본적으로 **HMAC-SHA-256**을 선택하십시오.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — `ChaCha20Poly1305` 내부에서 사용되는 고속 16바이트 **일회용(one-time)** 인증자입니다. Poly1305 키는 절대로 두 개 이상의 메시지를 인증하는 데 사용해서는 안 됩니다.

## MAC 프리미티브 선택하기 {#choosing-a-mac-primitive}

| 요구 사항 | API | 태그 크기 | 키 규율 |
|---|---|---|---|
| 범용 메시지 인증(쿠키, 웹훅, API 토큰, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32`바이트 | 임의 길이의 재사용 가능한 공유 키(기본 선택) |
| 하나의 장기 키로 수행하는 고빈도 서명/검증 | `PreparedHmacSha256` | `32`바이트 | 내부/외부 패드 블록을 한 번만 사전 흡수; 값을 비밀 자료로 취급 |
| 광폭 출력 MAC 또는 TLS 1.3 / JWT HS384 및 HS512 상호 운용 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64`바이트 | 재사용 가능한 공유 키; SHA-512 블록 크기는 `128`바이트 |
| 레거시 프로토콜 호환성(RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20`바이트 | 레거시 와이어 상호 운용 전용; 신규 프로토콜에는 `hmac_sha256` 권장 |
| 사용자 지정 AEAD 또는 단회 사용이 보장되는 인증자 | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16`바이트 | **엄격한 일회용** 32바이트 키 — 키를 재사용하면 인증성이 깨짐 |
| 기밀성과 무결성의 동시 보장(인증 암호화) | [`core.security.aead`](/ko/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16`바이트 | 메시지별 논스(nonce) 및 태그 유도를 자동으로 관리 |

---

## HMAC {#hmac}

`core.mac.hmac`은 순수 Verum으로 [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)를 구현합니다:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

이중 해시 구조는 Merkle–Damgård 해시 위에서 순진한 `H(key || message)` 스킴을 깨뜨리는 길이 확장 공격(length-extension attack)을 방어합니다.

### API 표면 {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| 타입 / 함수 | 출력 크기 | 메서드 / 시그니처 | 대표 용도 |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | 기본 MAC, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | 동일 키로 반복 MAC 계산 및 상수 시간 검증을 위해 사전 흡수된 내부/외부 패드 |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, 광폭 출력 키 유도 |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | 레거시 프로토콜 상호 운용 (RFC 4226 HOTP, RFC 6238 TOTP) |

모든 `.verify(...)` 메서드와 `verify_hmac_*` 자유 함수는 [`core.subtle.constant_time.constant_time_eq`](/ko/docs/stdlib/subtle)에 직접 위임하므로 호출자가 조기 종료되는 `==` 비교에 빠지지 않습니다.

### `PreparedHmacSha256`을 통한 키 재사용 {#key-reuse-with-preparedhmacsha256}

많은 메시지가 동일한 키를 공유할 때 `PreparedHmacSha256.new(key)`는 키가 적용된
내부 패드와 외부 패드를 한 번만 흡수하고 각 `mac(data)` 호출마다 해당 상태를 분기하여
반복적인 키 패딩과 초기 블록 압축을 피합니다. `PreparedHmacSha256` 값은 비밀 키 자료로
취급하십시오. 배열을 반환하는 암호화 호출의 네이티브 AOT 실행은
[네이티브 배열 저장소 제한](/ko/docs/architecture/codegen#storage-of-array-call-results)에
따라 별도 검증이 필요합니다.

### 빠른 시작 — 쿠키 서명 및 검증 {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // 항상 `==` 대신 constant_time_eq를 사용하십시오.
    constant_time_eq(&expected, tag)
}

fn main() {
    // 프로덕션에서는 비밀 관리자에서 32바이트 키를 로드하십시오.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### 스트리밍 — 대용량 메시지 {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` 및 레거시 상호 운용 {#hmacsha1-and-legacy-interop}

전자서명의 충돌 저항성 측면에서 SHA-1은 깨졌지만, RFC 6151은 HMAC의 키 기반 구조가
동일한 방식으로 무너지지 않음을 명시합니다. `HmacSha1`과 `hmac_sha1`은 HMAC-SHA-1을
강제하는 프로토콜(특히 RFC 4226 HOTP 및 RFC 6238 TOTP 기본값)을 위해 존재합니다.
모든 신규 프로토콜에는 `hmac_sha256`을 우선 사용하십시오.

### 참조 테스트 벡터 (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

`key = 0x0b`를 20회 반복하고 `data = b"Hi There"`일 때:

| 알고리즘 | 예상 태그 (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### 보안 고려 사항 {#security-considerations}

- **상수 시간 검증은 필수입니다.** 태그는 항상 `==` 대신 [`core.subtle.constant_time.constant_time_eq`](/ko/docs/stdlib/subtle)로 비교하십시오.
- **키 크기 조정.** RFC 2104는 최소한 해시 출력 길이 `L` 이상의 키를 권장합니다. 블록 크기(SHA-1/SHA-256은 `64` B, SHA-384/SHA-512는 `128` B)보다 긴 키는 `L`바이트로 사전 해싱됩니다.
- **파싱 전에 검증하십시오.** 복잡한 본문 파서를 실행하기 전에 먼저 와이어 프레임을 인증하십시오.
- **도메인별로 키를 분리하십시오.** 여러 컨텍스트에 걸쳐 하나의 키를 재사용하지 말고 HKDF를 통해 프로토콜마다 별도의 HMAC 키를 유도하십시오.

---

## Poly1305 {#poly1305}

`core.mac.poly1305`는 [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5)를
구현한 것으로, GF(2^130 − 5) 상에서 32바이트 키로부터 16바이트 태그를 생성하는
Wegman–Carter **일회용** 인증자입니다.

:::caution{title="일회용 키 불변식 — Poly1305 키를 절대 재사용하지 마십시오"}
동일한 32바이트 Poly1305 키로 서로 다른 두 메시지를 인증하면 비밀 `r` 매개변수가 유출되어
임의의 태그 위조가 가능해집니다. 애플리케이션 코드는 거의 항상 메시지당
`ChaCha20(key, counter = 0, nonce)`에서 새로운 일회용 키를 유도하는
[`core.security.aead.chacha20_poly1305`](/ko/docs/stdlib/security/aead#chacha20-poly1305)를
사용해야 합니다. 단일 사용이 보장된 키를 제공하는 커스텀 AEAD나 프로토콜을 구축할 때만
`Poly1305`를 직접 사용하십시오.
:::

### API 표면 {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// 스트리밍
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// 단발성
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### 빠른 예제 {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### 알고리즘 및 구현 참고 사항 {#algorithm-and-implementation-notes}

1. 32바이트 일회용 키를 `r = key[0..16]`(하위 16바이트)과 `s = key[16..32]`(상위 16바이트)로 분할합니다.
2. `Poly1305.new`는 `r`을 자동으로 클램핑(clamping)합니다(바이트 3, 7, 11, 15의 상위 4비트와 바이트 4, 8, 12의 하위 2비트를 지움).
3. 각 16바이트 블록은 `UInt64` 중간 곱과 2^130 − 5 법 지연 자리올림(lazy carry propagation)을 사용하여 다섯 개의 26비트 `UInt32` 림(limb)에 누적됩니다.
4. 최종 축약은 2^128 법으로 `s`를 더하고 리틀 엔디안으로 직렬화하기 전에 분기 없는 자리올림 마스킹을 사용합니다.

`core.mac.poly1305`는 C FFI나 별도의 하드웨어 가속 기능 플래그 없이 전적으로 순수 Verum에서 실행됩니다.

### 참조 테스트 벡터 (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/mac/mod.vr` | `hmac`과 `poly1305`를 내보내는 통합 모듈 |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` 및 단발성 함수 |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` 및 `poly1305_mac` |

## 함께 보기 {#see-also}

- [`core.hash`](/ko/docs/stdlib/hash) — 기저 SHA-2 및 레거시 SHA-1 다이제스트
- [`core.security.kdf`](/ko/docs/stdlib/security/kdf) — HMAC 기반 HKDF 및 PBKDF2
- [`core.security.aead`](/ko/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD (Poly1305의 권장 래퍼)
- [`core.subtle`](/ko/docs/stdlib/subtle) — 타이밍 안전 태그 비교(`constant_time_eq`) 및 제로화
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
