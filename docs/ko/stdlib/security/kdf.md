---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 및 Argon2id"
description: "키 유도 함수 — HKDF(RFC 5869), PBKDF2-HMAC(RFC 8018) 및 메모리 집약적 Argon2id(RFC 9106)."
status: partial
status_detail: "HKDF와 PBKDF2는 Ring 1.5(바이트 프리미티브)에 위치하며 인터프리터에서 통과합니다(core-tests/security/kdf/{hkdf, pbkdf2}). Argon2id는 Ring 5(도메인)에 위치하며 core-tests/security/kdf/argon2는 적합성 인벤토리에서 아직 미검증(unverified) 상태입니다."
locale: "ko"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/ko/docs/stdlib/security/kdf"
---

# `core.security.kdf` — 키 유도 함수 {#core-security-kdf-key-derivation-functions}

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — 순수 Verum 키 유도 및 비밀번호 스트레칭 함수**

| 하위 모듈 | 표준 | Ring | 입력 엔트로피 | 일반적 용도 |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | 고엔트로피 IKM (ECDH, CSPRNG, HSM) | TLS 1.3 / QUIC 키 스케줄, 도메인 분리 하위 키 |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | 저엔트로피 비밀번호 | FIPS 140 비밀번호 스트레칭, SCRAM-SHA-256, 레거시 KDF |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | 저엔트로피 비밀번호 | 현대적 메모리 집약적 비밀번호 해싱 및 키 유도 |

## 빠른 시작 {#quick-start}

`hkdf_sha256`를 사용하여 공유 입력 키 재료(IKM)로부터 독립적이고 도메인 분리된 32바이트 키를 유도합니다:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // 독립적인 도메인 분리 컨텍스트는 서로 다른 키를 생성합니다
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## KDF란 무엇이며 왜 필요한가요? {#what-is-a-kdf-and-why-do-we-need-one}

**키 유도 함수(Key Derivation Function, KDF)**는 하나의 비밀을 여러 개의
비밀로 변환합니다. 디피-헬만(Diffie-Hellman) 교환의 출력, 마스터 비밀번호
또는 HSM에서 로드한 비밀 같은 "루트" 비밀이 있고, 그로부터 다음을 생성해야
한다고 가정해 봅시다:

- AEAD 암호화 키,
- 별도의 MAC 키,
- IV / 논스(nonce),
- 애플리케이션별 하위 키(세션당 하나, 테넌트당 하나 등),

이들은 모두 암호학적으로 독립적이어야 합니다. 단순히 루트 비밀을 쪼개서
쓸 수는 없습니다. 루트 비밀이 128비트인데 256비트 키 세 개가 필요하다면
어떻게 할까요? 한 하위 키가 유출되더라도 다른 키들이 손상되지 않도록
하위 키 간의 암호학적 독립성이 필요하다면 어떻게 할까요?

KDF가 바로 이 문제를 해결합니다. KDF에 다음을 전달하십시오:

1. **입력 키 재료(IKM, Input Keying Material)** — 루트 비밀,
2. 선택적 **솔트(salt)** — 다양화를 위해 사용하는 비비밀 문자열,
3. 출력별 **info** 문자열 — 도메인 분리(domain-separation) 태그,
4. **원하는 출력 길이**.

그러면 암호학적으로 강력하고 독립적으로 보이는 출력 바이트를 돌려줍니다.
동일한 IKM이라도 `info` 값이 다르면 서로 독립적인 키가 생성되며, 현재의
암호학으로는 출력으로부터 IKM을 복구하거나 한 출력으로부터 다른 출력을
교차 예측할 방법이 없습니다.

## HKDF — 표준 해답 {#hkdf-the-standard-answer}

시중에는 여러 KDF(PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63)가 있습니다.
대부분의 현대 프로토콜에서 올바른 해답은
[RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869)에 정의된
**HKDF**입니다:

- 표준화되어 있습니다.
- HMAC으로부터 구축되므로 보안성이 기반 해시의 보안성으로 귀결됩니다.
- 임의의 출력 길이를 지원합니다.
- TLS 1.3 키 스케줄, QUIC 키 유도, Signal 프로토콜, 최신 OAuth 토큰 유도,
  WireGuard, Noise 프레임워크 등에서 사용됩니다.

**PBKDF2 / Argon2 / scrypt는 성격이 다릅니다** — 이들은 느리게 동작하도록
설계된 *비밀번호 기반* KDF입니다. 세션 키 유도가 아니라 비밀번호에
사용하십시오. HKDF는 이미 높은 엔트로피를 가진 IKM(DH 공유 비밀, 무작위
바이트)이 있을 때 사용합니다.

## 2단계: 추출(Extract) 후 확장(Expand) {#two-stage-extract-then-expand}

HKDF는 두 단계로 작동합니다:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ 출력 바이트
  salt ───▶│  HMAC 기반  │        │  HMAC 기반   │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**추출(Extract)**은 잠재적으로 약한 입력(IKM + salt)을 고정 크기의 균일하게
분포된 *의사난수 키(PRK, Pseudorandom Key)*로 압축합니다.

**확장(Expand)**은 PRK와 컨텍스트(`info`)를 받아 HMAC 체인을 통해
요청된 수의 출력 바이트를 생성합니다.

한 번의 호출(`hkdf_sha256(salt, ikm, info, len, out)`)로 결합해 사용하거나,
여러 다른 `info` 컨텍스트에 대해 PRK를 재사용하고 싶을 때 개별적으로
사용할 수 있습니다.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // SHA-256 배리언트
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // SHA-384 배리언트
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // SHA-512 배리언트
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — 고정 크기의 PRK 반환 {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]`는 RFC 5869 §2.2에 따라 해시 출력 길이(0x00으로 채워진
  32/48/64바이트)의 0으로 채워진 문자열로 처리됩니다. 이 방식도 안전하지만
  솔트 없는 HKDF는 솔트가 있는 경우보다 약간 약하므로, 솔트가 있다면 항상
  전달하십시오.

### Expand — 최대 255 × HashLen까지의 임의 출력 길이 {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // 반드시 ≥ 32바이트 (HashLen)
    info: &[Byte],    // 도메인 분리 컨텍스트 (비어 있을 수 있음)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### 결합 호출 — 한 번의 호출로 Extract + Expand {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — 동일한 형태, 다른 해시
```

### 오류 {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — 255 × HashLen바이트보다 많은 출력을 요청했습니다.
  해결책: 더 넓은 해시(SHA-512: 16320 B)를 사용하거나 서로 다른 `info` 값을
  사용해 두 개의 PRK를 사용하십시오.
- `InvalidPrk` — `expand`에 제공한 PRK가 HashLen보다 짧습니다.
  `extract`를 우회한 경우에만 발생합니다.

### 상수 {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## 빠른 시작 — 공유 비밀에서 세션 키 유도하기 {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // 1단계. 디피-헬만은 32바이트 공유 비밀(IKM)을 제공합니다.
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // 2단계. HKDF를 사용하여 암호화 + 인증 + 논스 솔트용 개별 키를 유도하며,
    //        도메인 분리를 위해 각각 고유한 `info` 문자열을 키로 사용합니다.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // 솔트: 비비밀 값이면 무엇이든 가능 (세션 ID, 핸드셰이크 트랜스크립트,
    // 프로토콜 식별자 모두 유효). 여기서는 상수 레이블을 사용합니다.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

세 개의 `info` 문자열(`"aead key"`, `"mac key"`, `"nonce iv"`)은
**도메인 분리**를 제공합니다. 세 키 모두 동일한 공유 비밀에서 유도되더라도
`expand`의 HMAC 체인은 이들이 암호학적으로 독립적임을 보장합니다.

## 여러 번의 Expand를 위해 PRK 추출 및 재사용 {#extract-reuse-prk-for-several-expands}

`extract`를 다시 실행하지 않고 동일한 IKM에서 여러 키를 얻으려는 경우:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // 한 번만 추출합니다.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // 서로 다른 info로 여러 번 확장합니다.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

이 패턴은 TLS 1.3이 단일 핸드셰이크 기반 PRK로부터 전체 키 스케줄을
유도하는 방식입니다.

## 알고리즘 — 전문가용 {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

`salt`가 비어 있으면 `HashLen`개의 0 바이트를 솔트로 사용합니다. 출력
길이는 `HashLen`바이트입니다.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i is a single byte
OKM  = T(1) || T(2) || ... || T(N), truncated to L bytes
```

`i`는 1부터 시작하는 1바이트 카운터이며, `N ≤ 255`라는 조건이 출력을
`255 × HashLen`바이트로 제한합니다.

체인 속성(`T(i)`가 `T(i-1)`에 의존함)이 병렬 공격에 의한 약화에 대한
HKDF의 저항성을 부여합니다.

### 왜 단순히 HMAC(PRK, info)를 쓰지 않나요? {#why-not-just-hmac-prk-info}

그 방식은 임의 길이가 아니라 고정된 32바이트 출력만 내기 때문입니다.
HKDF-Expand는 HMAC을 카운터 모드 구조로 감싸 최대 255 × HashLen까지
원하는 길이를 요청할 수 있게 합니다.

### 왜 HMAC(PRK, info || i) 대신 체인된 T(i)를 사용하나요? {#why-chained-t-i-instead-of-hmac-prk-info-i}

체인 구조는 공격자가 초기 출력을 얻은 뒤 이를 이용해 이후 출력을 예측하려는
공격 부류를 무력화합니다. 체인이 있으면 T(3)을 계산하기 위해 먼저 T(1)과
T(2)를 계산해야 하므로 지름길이 존재하지 않습니다.

## 어떤 배리언트를 사용해야 하나요? {#which-variant-should-i-use}

| 구현하려는 프로토콜 | 사용 대상 |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (협상된 TLS 1.3 암호에서 상속) | TLS가 선택한 쪽 |
| Noise 프레임워크 | HKDF-SHA-256 (기본) 또는 -SHA-512 (고보안) |
| Signal 프로토콜 | HKDF-SHA-256 |
| 커스텀 프로토콜, 128비트 보안 목표 | HKDF-SHA-256 |
| 커스텀 프로토콜, 256비트 보안 목표 또는 PQ 대비 | HKDF-SHA-512 |

새로운 설계에서는 **HKDF-SHA-256이 거의 항상 적합합니다**.
HKDF-SHA-512는 출력 예산을 두 배로 늘리고 미래의 공격에 대해 더 큰
보안 여유를 제공하지만, 처리량 비용이 약 2배 듭니다.

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3은 특정 `info` 인코딩을 사용하는 계층을 HKDF-Expand 위에 정의합니다:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

이 `HkdfLabel` 구조체가 `info` 매개변수가 됩니다. `"tls13 "` 접두사는
동일한 HKDF를 사용하는 다른 프로토콜과 TLS 1.3 사이의 도메인 분리를
제공합니다.

Verum의 stdlib는 프리미티브 수준에서 HKDF를 제공하며, TLS 1.3의
`HKDF-Expand-Label` 래퍼(`hkdf_expand_label`)는 인코딩이 TLS 전용이므로
`core.net.tls13.keyschedule.hkdf_label`에 위치합니다. QUIC의 동등한 키
유도(RFC 9001)는 TLS 1.3의 `HKDF-Expand-Label`을 그대로 재사용합니다.

## 성능 {#performance}

HKDF-Expand의 비용은 체인 내 HMAC 호출이 지배합니다. 출력 `HashLen`바이트당
HMAC 한 번이 호출됩니다. 순수 Verum HMAC 참조 구현 기준:

| 출력 크기 | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## 테스트 벡터 — RFC 5869 §A {#test-vectors-rfc-5869-a}

스팟 체크:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## 보안 고려 사항 {#security-considerations}

- **솔트 재사용은 안전합니다** — 논스와 달리 HKDF 솔트는 배포 단위로
  안정적일 수 있으며(일반적으로 그러해야 함), 흔히 `"tls13 key"` 또는
  `"my-app-v1 session"` 같은 프로토콜 식별자를 사용합니다.

- **`info`가 다르면 도메인 간 PRK 재사용이 가능합니다.** HKDF는 한 번
  추출하고 여러 번 확장하도록 특별히 설계되었습니다.

- **IKM은 기반 해시로부터 완전한 보안성을 얻기 위해 `HashLen` × 8비트
  이상의 엔트로피를 가져야 합니다.**

- **출력 자르기(truncating)는 안전합니다** — MAC 태그와 달리 HKDF 출력은
  보안성을 훼손하지 않고 최대치 이하의 임의 길이로 잘라 사용할 수 있습니다
  (출력 바이트들이 암호학적으로 독립적이기 때문입니다).

- **HKDF는 비밀번호 해시가 아닙니다.** IKM이 사용자 비밀번호(낮은
  엔트로피, 10–30비트)라면 대신 PBKDF2 / Argon2 / scrypt를 사용하십시오.
  HKDF는 IKM이 이미 고엔트로피라고 가정합니다.

## 흔한 실수 {#common-mistakes}

1. **모든 곳에 빈 `info` 사용하기.** 동일한 IKM에서 유도된 키의 서로 다른
   사용 사례는 반드시 서로 다른 `info` 값을 가져야 합니다. 그렇지 않으면
   서로 다른 용도에 동일한 키를 유도하게 되어 도메인 분리가 깨집니다.

2. **비밀번호 해싱에 HKDF 사용하기.** HKDF는 느리게 동작하도록 설계되지
   않았습니다. 비밀번호 해싱에는 메모리 집약적이고 비용을 조절할 수 있는
   함수(Argon2id, scrypt)가 필요합니다.

3. **255 × HashLen바이트 초과 요청하기.** 이는 Expand의 1바이트 카운터로
   인한 구조적 상한입니다. 더 많은 바이트가 필요하다면 SHA-512(최대 16 KiB)를
   사용하거나 서로 다른 솔트로 두 번 추출하십시오.

4. **두 번째 extract의 IKM으로 PRK 전달하기.** 이는 HKDF의 설계 방식이
   아닙니다. 대신 한 번 추출하고 여러 번 확장하십시오.

## `pbkdf2` — 비밀번호 기반 KDF (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2`(Ring 1.5)는 저엔트로피 비밀번호와
FIPS 140 / SCRAM 상호 운용성을 위해 세 가지 SHA-2 HMAC 너비 전반에 걸쳐
반복 기반 키 스트레칭을 구현합니다.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| 제약 조건 | 값 | 위반 시 오류 |
|---|---|---|
| `out_len` | `1..=1_048_576` (상한 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256`은 내부적으로 `PreparedHmacSha256`을 사용하여
비밀번호의 내부 및 외부 HMAC 패드를 반복마다 흡수하지 않고 유도당
한 번만 흡수합니다.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B는 HMAC-SHA-256에 대해 600,000회 이상 반복을 권장합니다
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

강제된 최소 반복 하한(`MIN_PBKDF2_ITERATIONS = 100_000`)과 상수 시간
검증을 갖춘 PHC 형식 비밀번호 저장에 대해서는
[`core.security.password_hash`](/ko/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format)를
참고하십시오.

---

## `argon2` — Argon2id 메모리 집약적 KDF (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2`(Ring 5)는 RFC 7693 BLAKE2b, 가변 길이 `H'`,
BlaMka `G`/`P` 압축, 그리고 데이터 비의존적 / 데이터 의존적 하이브리드
블록 인덱싱을 기반으로 순수 Verum RFC 9106 Argon2id(버전 `0x13`)를
구현합니다. 다음 두 가지를 모두 제공합니다:

- **`Argon2idHasher`** — `PasswordHasher`를 구현하는(`core.security.password_hash`에서도 재내보내기됨) OWASP 하한이 적용된 비밀번호 해싱기로, 표준 PHC 문자열(`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`)을 생성하고 검증합니다.
- **`derive_raw`** — 선택적 `secret`(페퍼) 및 `associated_data` 입력을 지원하는 직접 RFC 9106 키 유도 함수입니다.

### 상수 및 명명된 프로필 {#constants-and-named-profiles}

| 상수 / 프로필 | 값 | 비고 |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | 고정된 RFC 9106 버전 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | 기본 비밀번호 해시 솔트는 16바이트(`derive_raw`는 `8..=256` 허용) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | 기본 해시 태그 길이는 32바이트(`derive_raw`는 `4..=64` 허용) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | `validate_params` 및 `Argon2idHasher`에서 강제 |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | `validate_params` 및 `Argon2idHasher`에서 강제 |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | `memory_kib >= 8 * parallelism` 조건과 함께 강제 |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | OWASP sensitive 기본값 (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | 대화형 로그인 프로필 |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | 고보안 오프라인 키 보호 |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | 운영자 지정 | 직접 생성하거나 `Argon2idProfile.custom(m, t, p)`로 생성 |

### API 표면 {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### 빠른 예제 — PHC 비밀번호 해싱 및 원시 키 유도 {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive 기본값: 19 MiB, 2회 반복, 1개 레인, 16바이트 CSPRNG 솔트, 32바이트 태그
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw`는 RFC 9106 §3 명세 범위(`m >= 8 * p`, `t >= 1`, `1 <= p <= 64`,
`8 <= salt.len() <= 256`, `4 <= tag_len <= 64`)를 강제하므로 RFC 9106 테스트
벡터와 커스텀 KDF 호출자가 직접 사용할 수 있습니다. 사용자 비밀번호 저장에는
`hash`와 `verify` 모두에서 더 높은 OWASP 메모리 및 반복 하한을 강제하는
`Argon2idHasher`를 항상 우선 사용하십시오.

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | 순수 Verum Argon2id + BLAKE2b (RFC 9106, Ring 5) |

## 관련 모듈 {#related-modules}

- [`core.mac.hmac`](/ko/docs/stdlib/mac) — HKDF 및 PBKDF2의 기반 PRF.
- [`core.hash.crypto`](/ko/docs/stdlib/hash) — 기반 SHA-2 해시.
- [`core.security.password_hash`](/ko/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — `PasswordHasher` 프로토콜 및 PHC 모듈형 포맷 래퍼.
- [`core.net.tls`](/ko/docs/stdlib/net/tls/) — TLS 1.3 키 스케줄을 위해 HKDF를 사용합니다.

## 참고 자료 {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — 키 재료 유도
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — 비밀번호 검증기 반복 횟수 지침
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — HKDF 보안 증명.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`.
