---
sidebar_position: 7
title: ecc — 타원 곡선 암호
description: "Ed25519 서명, X25519 ECDH, NIST P-256 ECDSA/ECDH, ECVRF (RFC 9381) 및 BLS12-381 페어링 친화 임계값 서명."
status: unverified
status_detail: "Ring 1.5 (바이트 프리미티브). 순수 Verum Ed25519, NIST P-256, X25519, ECVRF 및 BLS12-381 구현을 제공합니다. core-tests/security/ecc/*의 적합성 스위트는 인벤토리에서 아직 미검증(unverified) 상태이며, X25519는 인터프리터에서 RFC 7748 벡터를 재현하고 BLS12-381은 Tier 1 AOT에서 네이티브로 실행됩니다."
locale: "ko"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/ko/docs/stdlib/security/ecc"
---

# `core.security.ecc` — 타원 곡선 암호 {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — 순수 Verum 타원 곡선 서명, 키 교환, VRF 및 페어링**

:::info{title="순수 Verum 곡선 구현"}

`core.security.ecc`는 C/C++ 심(shim)과 미등록 인트린직 없이 **Ed25519**(RFC 8032),
**NIST P-256**(FIPS 186-5), **ECVRF**(RFC 9381) 및 **BLS12-381**(IETF
draft-05 서명, 페어링 및 임계값 집계)의 순수 Verum 구현과 등록된
`verum.x25519.scalar_mult` VBC 인트린직을 기반으로 하는 **X25519**(RFC 7748)를
제공합니다. 순수 Verum BLS12-381 점 압축 해제, 최적 Ate 페어링, 다중 페어링 및
쌍선형성(bilinearity)은 문서화된 OS ABI 외의 libc 없이 Tier 1 AOT에서
네이티브로 실행됩니다.

:::

이 모듈은 다섯 가지 곡선 인터페이스를 선언합니다.

| 프리미티브 | 곡선 | 사용 사례 |
|---|---|---|
| **`ed25519`** | Edwards25519 | 기본 현대 서명 스킴 — SSH, Signal, WireGuard, 최신 TLS 1.3 인증서, EdDSA JWT. 작고(공개키 32 B / 서명 64 B), 빠르며, 결정론적입니다. |
| **`x25519`** | Curve25519 (Montgomery) | 기본 ECDH 프리미티브 — TLS 1.3 / QUIC 키 교환, X3DH 스타일 삼중 DH 흐름. PQ 하이브리드 `X25519MLKEM768`을 위해 `pq.ml_kem`과 결합됩니다. |
| **`p256`** | NIST P-256 (secp256r1) | FIPS 검증 배포, JWS ES256, TLS ECDSA 스위트. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | 검증 가능한 랜덤 함수(VRF) — 리더 선출, 추첨(sortition), 복권, NSEC5. Ed25519 키 쌍을 재사용합니다. |
| **`bls12_381`** | BLS12-381 (페어링 친화) | 임계값 + 다중 서명 + 집계 서명, ZK 페어링 백엔드(Halo2 / KZG10). Eth2 PoS, Drand, Filecoin, Zcash Sapling, Algorand compact certs, Chia에서 채택. |

## 빠른 시작 {#quick-start}

32바이트 시드에서 Ed25519 공개 키를 유도하고, RFC 8032에 따라 결정론적으로 메시지에 서명한 뒤, 변조 시 인증이 실패하는지 검증합니다:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519`는 GF(2^255 − 19) 위에서 순수 Verum으로 결정론적 Ed25519 서명과 엄격한 RFC 8032 §5.1.7 검증을 구현합니다. SSH, JWT(`EdDSA`), COSE, X.509 인증서 및 릴리스 서명을 위한 기본 현대 서명 방식입니다.

### API 표면 {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| 항목 | 시그니처 | 비고 |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | `core.random.secure`에서 32바이트 추출 |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | 결정론적 공개 키 유도 (`SHA-512(seed)`, 클램핑, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | 정확한 32바이트 시드 길이에 대해 슬라이스 입력 검증 |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | 결정론적 RFC 8032 §5.1.6 서명 (서명 시 RNG 미사용) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | 고정 배열 또는 `List<Byte>`를 반환하는 슬라이스 기반 서명 |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | 엄격한 RFC 8032 검증 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | 슬라이스 기반 엄격한 검증 |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | 64바이트 `seed \|\| public_key` 상호운용 레이아웃 생성 |

### 엄격한 검증 시맨틱 {#strict-validation-semantics}

`verify`와 `verify_slices`는 서명 방정식을 확인하기 전에 비정규(non-canonical) 인코딩과 저위수(small-order) 점을 거부합니다:

- 스칼라 `S >= L`이면 `Ed25519Error.Malformed`를 반환합니다.
- 비정규 압축 공개 키나 `R` 인코딩, 또는 모든 저위수 공개 키 / `R`은 `Ed25519Error.Malformed`를 반환합니다.
- 서명 불일치는 값에 독립적인(value-blind) `Ed25519Error.VerificationFailed`를 반환합니다(내부 세부 정보 미노출).

### 빠른 예제 — Ed25519 서명 및 검증 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256`은 8×32비트 CIOS 몽고메리 산술, Renes–Costello–Batina 완전 사영 덧셈, RFC 6979 결정론적 ECDSA 서명, 비결정론적 ECDSA 서명, ECDH 키 합의 및 X.509 / TLS / Sigstore 상호운용을 위한 ASN.1 DER `ECDSA-Sig-Value` 변환을 순수 Verum으로 NIST P-256(`secp256r1`)에 구현합니다.

### API 표면 {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B 압축 또는 65 B 비압축 SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // 고정 폭 r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| 범주 | `P256` / `P256PublicKey` 메서드 | 비고 |
|---|---|---|
| 키 생성 및 가져오기 | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | `[1, n - 1]` 범위의 비밀 스칼라를 검증하고 곡선 밖의 점이나 항등원 SEC 1 점을 거부합니다. `public_key`는 65바이트 비압축 SEC 1 (`0x04 \|\| x \|\| y`)을 방출합니다 |
| ECDH 키 합의 | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | 32바이트 빅 엔디안 공유 `x`-좌표를 반환합니다. 대칭 키로 사용하기 전에 HKDF를 거치십시오 |
| 결정론적 ECDSA (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | HMAC-SHA-256 DRBG를 통해 논스 `k`를 결정론적으로 파생합니다(논스 재사용으로 인한 키 복구 위험 제거) |
| 무작위화 ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | 서명마다 새로운 CSPRNG 논스 `k`를 추출합니다 |
| ECDSA 검증 | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | 엄격한 FIPS 186-5 §6.4.2 범위 검사(`r, s` ∈ `[1, n - 1]`) 및 값에 독립적인 `VerificationFailed` 반환 |
| ASN.1 DER 상호운용 | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | 고정 폭 `r \|\| s`와 엄격한 DER `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) 간 상호 변환 |

### 빠른 예제 — P-256 ECDSA, DER 인코딩 및 ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // X.509 / TLS용 결정론적 RFC 6979 ECDSA + DER 왕복 변환
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // ECDH 키 합의
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### ECDH란 무엇이며 왜 필요한가요? {#what-is-ecdh-and-why-do-we-need-it}

두 당사자가 네트워크를 통해 비밀을 전송하지 않고도 공유 비밀에 합의하고자
합니다. 고전적 해법은
[디피-헬만 키 교환(Diffie–Hellman key exchange)](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange)입니다.

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         양쪽 모두 S = g^(ab) 를 얻음
```

네트워크를 감청하는 공격자는 `A`와 `B`를 볼 수 있지만, `S`를 유도하려면
`g^a`로부터 `a`를 계산해야 합니다(어렵다고 알려진 **이산 로그 문제**).

디피-헬만 구조는 이산 로그가 어려운 모든 군(group)에서 작동합니다.
**타원 곡선 디피-헬만(ECDH)**은 소수 모듈로의 정수 대신 타원 곡선 위의
점들의 군을 사용하므로, 동일한 보안 수준에서 키 크기가 훨씬 작습니다(32바이트
대 ~400바이트).

### 왜 Curve25519인가요? {#why-curve25519}

Daniel J. Bernstein은 2005년에 오늘날 가장 널리 배포된 ECC 곡선으로 자리 잡게
만든 몇 가지 뛰어난 설계 선택과 함께 Curve25519를 고안했습니다:

1. **방정식:** 소수 체 `2^255 - 19` 위의 `y^2 = x^3 + 486662 x^2 + x`
   (따라서 "25519").
2. **몽고메리 형식(Montgomery form) + 몽고메리 사다리(Montgomery ladder)** —
   주된 알고리즘 구조가 분기 없이 자연스럽게 상수 시간으로 실행됩니다.
   타이밍 부채널을 피하기 위해 특별한 주의를 기울일 필요가 없습니다.
3. **모든 스칼라가 유효함** — 무작위 32바이트 스칼라가 유효 범위에 속하는지
   검사할 필요가 없습니다. 클램핑(clamp)만 하고 바로 사용하면 됩니다.
4. **소수 위수 부분군(prime-order subgroup) 공격 없음** — 작은 부분군의
   점들은 정확히 전부 0인 공유 비밀로 매핑되는 "저위수 점(low-order points)"이며,
   RFC 8446 / RFC 7748은 이를 거부하도록 권고합니다(Verum 라이브러리는
   이를 자동으로 수행합니다).
5. **소프트웨어에서 빠름.** 하드웨어 가속 없이도 P-256 또는 P-384보다
   약 50–100배 빠릅니다. 모바일/임베디드에 적합합니다.

채택 현황: TLS 1.3 기본값(RFC 8446), QUIC(RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi 등 사실상
거의 모든 현대 보안 프로토콜에서 사용됩니다.

### 양자 후(Post-quantum) 맥락 {#post-quantum-context}

고전적 ECDH는 양자 컴퓨터에서 쇼어(Shor) 알고리즘에 의해 깨집니다.
오늘날 TLS 1.3 / QUIC의 PQ 하이브리드 해법은 **결합** 키 교환인
`X25519MLKEM768`입니다(Chrome 131+, Cloudflare HTTPS의 약 36%, Apple iMessage).
X25519와 ML-KEM-768을 동시에 실행한 다음 두 공유 비밀을 KDF로 함께 결합합니다.
둘 중 **어느 하나라도** 안전하면 교환 전체가 안전합니다 — ML-KEM에 대한
고전적 해독과 ECDH에 대한 양자 해독 모두에 대비한 이중 안전장치입니다.

하이브리드 구성을 위해서는 X25519 스칼라 곱셈과 ML-KEM 키 캡슐화가 모두
필요합니다. Verum은 두 인터페이스를 별도로 선언합니다.
[ML-KEM 레퍼런스](/ko/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // 타입
    X25519SecretKey,        // [Byte; 32] — 클램핑된 스칼라
    X25519PublicKey,        // [Byte; 32] — u-좌표
    X25519SharedSecret,     // [Byte; 32] — DH 결과
    X25519Error,
    // 크기
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — RFC 7748 기저점 (u=9)
    // 연산
    X25519,                 // 네임스페이스 타입
};

public type X25519Error is
    | AllZeroOutput         // 피어가 저위수 점을 전송함 (공격!)
    | BackendNotReady;      // 인트린직 백엔드 누락 (빌드 오류)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

세 가지 32바이트 타입은 모두 API 시그니처에서 비밀 키, 공개 키, 공유
비밀을 명확하게 구분하는 시맨틱 `[Byte; 32]` 타입 별칭입니다.

## 빠른 시작 — 전체 ECDH 교환 {#quick-start-full-ecdh-exchange}

### 양쪽 종단 설정하기 {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (로컬)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (로컬)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- 네트워크 교환: Alice는 alice_pk를 Bob에게, Bob은 bob_pk를 Alice에게 전송 ---

// Alice가 공유 비밀 계산
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob이 공유 비밀 계산
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### 공유 비밀 사용하기 — 항상 HKDF를 거치기 {#using-the-shared-secret-always-via-hkdf}

원시 공유 비밀은 AEAD 키로 직접 사용하기에 안전하지 **않습니다**.
균일하게 분포된 세션 키를 얻기 위해 항상 HKDF를 거치십시오:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... mac_key, nonce_iv도 비슷하게 유도 ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

이것이 TLS 1.3의 "early secret" → "handshake secret" → "master secret"
체인의 기본 형태입니다.

### 결정론적 테스트 벡터 {#deterministic-test-vectors}

재현 가능한 테스트를 위해 클램핑된 스칼라를 직접 제공할 수 있습니다:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes는 클램핑을 자동으로 적용합니다
```

이는 RFC 7748 §6.1의 `alice` 스칼라입니다. 결정론적 왕복 테스트를 위해
같은 RFC의 Bob 스칼라와 짝지어 사용하십시오.

---

## 알고리즘 세부 사항 — 전문가용 {#algorithm-details-for-professionals}

### 스칼라 클램핑 (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519는 스칼라가 다음을 만족할 것을 요구합니다:

```
scalar[0]  &= 248     // 하위 3비트 지우기
scalar[31] &= 127     // 최상위 비트 지우기
scalar[31] |=  64     // 두 번째로 높은 비트 설정
```

효과:

1. 최상위 비트가 고정됩니다 → 비밀 스칼라와 무관하게 몽고메리 사다리의
   반복 횟수가 일정합니다. 상수 시간 실행에 핵심적입니다.
2. 하위 3비트를 지우면 스칼라가 보조 인자(cofactor, 8)의 배수가 됩니다 →
   작은 위수의 트위스트 성분(twist component)에서 오는 기여를 제거합니다.
3. 비트 254를 설정하면 스칼라 ≥ 2^254가 보장됩니다 → 약한 스칼라에 대한
   일련의 공격을 차단합니다.

`secret_key_from_bytes`와 `generate_secret_key`는 이 클램핑을 자동으로
적용합니다. 호출자는 클램핑되지 않은 스칼라를 절대 보지 않습니다.

### 몽고메리 사다리 (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

몽고메리 곡선 위에서의 스칼라 곱셈 `k * P`는 **몽고메리 사다리**를
사용합니다:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

실제 구현에서는 두 분기를 단일 상수 시간 코드 경로로 통합하기 위해
**조건부 스왑(conditional swap, `cswap`)**을 사용합니다. 이것이 Curve25519를
안전하게 구현하기 쉬운 것으로 유명하게 만든 이유입니다.

X25519 API는 Curve25519 스칼라 곱셈을 VBC(Verum 바이트코드) 인트린직
레지스트리에 등록된 `verum.x25519.scalar_mult`에 위임하며, 이는 공개 키
유도와 ECDH 모두를 뒷받침합니다.

### 기저점 {#base-point}

RFC 7748 기저점은 `u = 9`입니다. `public_key(sk)`를 계산하면 기저점에
대해 사다리를 실행합니다:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # 몽고메리 표현
```

`BASE_POINT`는 여러 공개 키를 일괄 검증하는 등 `sk * G`를 명시적으로
수행해야 하는 경우를 위해 `[Byte; 32]`(9의 리틀 엔디안 표현)로 공개
노출됩니다.

### 전부 0인 출력 거부 {#all-zero-output-rejection}

피어가 "저위수 점"(Curve25519 위의 작은 위수를 가진 12개 점 중 하나)을
전송하면, 공유 비밀 `sk * peer_pk`는 **전부 0인 점**이 됩니다. 이는 다음
경우에 발생할 수 있습니다:

- **우연히** — 엉망인 구현이 쓰레기 키를 생성하는 경우.
- **악의적으로** — TLS 핸드셰이크의 특정 공격 시나리오에서
  `전부 0인 공유 비밀`은 공격자가 세션 키를 알려진 값으로 강제할 수 있게
  합니다.

RFC 8446 §7.4.2와 RFC 7748 §6.1은 모두 전부 0인 공유 비밀을 거부하도록
명시합니다. Verum의 `diffie_hellman`은 이를 자동으로 수행하고
`Result.Err(X25519Error.AllZeroOutput)`을 반환합니다. 호출자는 이 오류를 치명적인
핸드셰이크 실패로 처리해야 합니다.

### 크기와 변환 {#sizes-and-conversions}

와이어 상에서 세 타입 모두 `[Byte; 32]`입니다:

- **비밀 키**: 클램핑된 스칼라, 리틀 엔디안 바이트. 절대 공개하지 마십시오.
- **공개 키**: `sk * G`의 u-좌표(Montgomery-X). 평문으로 전송해도 안전합니다.
- **공유 비밀**: `sk * peer_pk`의 u-좌표. 사용 전에 HKDF를 거치십시오.

### 기여 속성(Contributory property) — `AllZeroOutput`이 중요한 이유 {#contributory-property-why-allzerooutput-matters}

RFC 7748은 `X25519(k, u)`가 `k * u`의 u-좌표임을 규정합니다. "퇴화된"
u 값에 대해 이를 거부해야 하는지는 규정하지 않습니다. RFC는 이 선택을
"기여적(contributory)" 대 "비기여적(non-contributory)"으로 부릅니다:

- **기여적** (TLS 1.3 / QUIC의 방식): 전부 0인 출력을 거부합니다.
  양 당사자 모두가 비밀에 비자명하게 기여할 것을 요구합니다.
- **비기여적** (Signal의 방식): 전부 0인 출력을 수락하고 그로부터 추가
  키를 유도합니다. 이를 통해 한 참가자가 일방적으로 공유 비밀을 결정할 수
  있습니다.

TLS 1.3에 필요한 동작이 기여적 방식이므로 Verum은 이를 기본값으로 채택합니다.
비기여적 동작(Signal, 일부 X3DH 배리언트)이 필요하다면 `AllZeroOutput`을
잡아서 계속 진행하십시오.

---

## 보안 고려 사항 {#security-considerations}

`X25519.generate_secret_key()`는 운영체제로부터 고정 배열을 채웁니다.
두 X25519 비밀 키 생성자 모두 첫 번째 바이트의 하위 3비트를 지우고,
마지막 바이트의 최상위 비트를 지우며, 그다음으로 높은 비트를 설정합니다.
`X25519.diffie_hellman`은 스칼라 곱셈 후 32바이트 전체를 검사하여
전부 0인 결과에 대해 `X25519Error.AllZeroOutput`을 반환합니다.

### 직접 처리해야 할 사항 {#what-you-must-handle}

- **비밀 키 보관.** 클램핑된 32바이트 스칼라는 장기 키만큼 민감합니다.
  안전한 키 저장소에 보관하고, 드롭 시 메모리를 0으로 지우십시오
  (`core.subtle.zeroize.secure_zero`에 대해서는 [`core.subtle`](/ko/docs/stdlib/subtle) 참조).
- **하위 KDF.** 원시 `X25519SharedSecret`을 AEAD 키로 직접 사용하지
  마십시오. 프로토콜별 솔트와 info 컨텍스트를 사용해 HKDF를 거치십시오
  ([`kdf`](/ko/docs/stdlib/security/kdf) 참조).
- **재전송 방지.** ECDH 단독으로는 재전송(replay)을 방지하지 못합니다.
  논스 또는 시퀀스 번호와 함께 사용하십시오.
- **인증.** 임시-임시(ephemeral-ephemeral) ECDH는 완전 순방향 비밀성(PFS)을
  제공하지만 인증은 제공하지 않습니다. 올바른 피어와 통신하고 있는지
  확인해야 한다면 서명(Ed25519 또는 ML-DSA)과 결합하십시오.

### 저위수 점 공격 상세 {#low-order-point-attack-in-detail}

피어가 다음을 전송하는 경우:

- 항등원 점 (`u = 0`),
- 2-, 4-, 또는 8-토션(torsion) 점의 `y`-좌표, 또는
- [Curve25519](https://cr.yp.to/ecdh.html)에 나열된 9개의 특정
  "소위수(small-order)" u-좌표 중 하나,

비밀 키와 무관하게 `sk * peer_pk`는 항상 항등원과 같아집니다. 즉,
모든 참가자에 대해 공유 비밀이 동일해지므로 공격자가 그 값을 알게 됩니다.

Verum의 `diffie_hellman`은 결과를 계산한 뒤 전부 0인 패턴과 비교하여
핸드셰이크가 안전하게 실패하도록 `AllZeroOutput`을 반환합니다.

### 인증되지 않은 DH — 빠진 절반 {#unauthenticated-dh-the-missing-half}

X25519는 **기밀성**(공격자가 공유 비밀을 알 수 없음)은 제공하지만
**인증**(공격자가 중간자 공격으로 피어인 척할 수 있음)은 제공하지 않습니다.
실제 프로토콜은 ECDH를 다음과 결합합니다:

- **인증서로 서명된 임시 키** (`CertificateVerify`가 포함된 TLS 1.3).
- **사전 공유 신원 키** (Signal, Noise).
- **TOFU / 지문 검증** (SSH known-hosts).

`X25519` 프리미티브 단독으로는 더 큰 인증 스택의 한 계층일 뿐입니다.
양쪽이 이미 인증된 채널을 확보한 경우가 아니라면 단독으로 사용하지
마십시오.

---

## 테스트 벡터 — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

이 값들은 RFC 7748에서 가져온 것이며 스칼라 곱셈에 대해 기대되는 결과를
제공합니다. 사용 가능한 클램핑 연산은 별도로 검증할 수 있습니다.

---

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/ecc/ed25519.vr`   | 순수 Verum Ed25519 서명 (RFC 8032) |
| `core/security/ecc/p256.vr`      | 순수 Verum NIST P-256 ECDH & ECDSA (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 몽고메리 사다리 ECDH (RFC 7748) |
| `core/security/ecc/vrf.vr`       | RFC 9381에 따른 순수 Verum ECVRF-EDWARDS25519-SHA512-TAI |
| `core/security/ecc/bls12_381.vr` | 순수 Verum BLS12-381 군 연산, 최적 Ate 페어링, IETF 서명 & 임계값 |

## 관련 모듈 {#related-modules}

- [`core.security.pq.ml_kem`](/ko/docs/stdlib/security/pq) — PQ 하이브리드
  `X25519MLKEM768`을 위해 X25519와 짝지어 사용합니다.
- [`core.security.kdf.hkdf`](/ko/docs/stdlib/security/kdf) — 공유 비밀을
  항상 HKDF를 통해 후처리하십시오.
- [`core.subtle`](/ko/docs/stdlib/subtle) — 스칼라 메모리를 지우기 위한
  `core.subtle.zeroize.secure_zero`, 공개 키 비교 시 사용할 `core.subtle.constant_time.constant_time_eq`.
- [`core.net.tls`](/ko/docs/stdlib/net/tls/) — TLS 1.3 핸드셰이크
  `key_share`에서 X25519를 사용합니다.

## 참고 자료 {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — TLS 1.3 `key_share`
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — 검증된 체 산술 합성에 관한 연구
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — 이산 로그 기반 암호에 대한 권고 사항

---

## ECVRF — 검증 가능한 랜덤 함수 (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF는 "검증 가능한" 의사난수 함수입니다. 비밀 키 보유자는 임의의 입력에
대해 고유한 출력과 정당성 *증명(proof)*을 생성하며, 공개 키를 가진
누구나 그 증명을 검사할 수 있습니다. 출력은 공개 키에 대해서도 위조
불가능하며 의사난수적입니다.

### VRF가 사용되는 곳 {#where-vrfs-are-used}

* **공정한 리더 선출** — 라운드 시드에 대한 VRF로 블록 제안자를
  선출합니다. 리더십은 검증 가능하지만 사전에 예측할 수 없습니다.
* 지분 가중 위원회에서의 **추첨(sortition)** (Algorand, drand).
* **DNS 열거 방지** — NSEC5는 영역 레코드의 존재 집합을 숨기기 위해
  VRF를 사용합니다.
* **복권 / VRF-NFT 분배** — 증명 가능하게 공정한 온체인 난수성.

### 암호 스위트 {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — Edwards25519 군 +
SHA-512 해시 + try-and-increment hash-to-curve. 이는 `core.security.ecc.vrf`가
제공하는 표준 ECVRF 암호 스위트입니다.

### 와이어 크기 {#wire-sizes}

| 객체 | 크기 |
|--------|------|
| 비밀 키 (= Ed25519 시드) | 32 B |
| 공개 키 | 32 B |
| 증명 π (Γ‖c‖s = 32+16+32) | 80 B |
| 출력 β (표준 Γ 인코딩의 SHA-512) | 64 B |

### Ed25519와의 키 재사용 {#key-reuse-with-ed25519}

32바이트 `sk`는 비트 단위로 Ed25519 시드와 **동일**하며, 32바이트 `pk`는
비트 단위로 Ed25519 공개 키와 **동일**합니다. 도메인 분리는 모든 내부
해시에 접두사로 붙는 ECVRF 스위트 태그(`0x03`)로부터 얻어지므로, 단일
계정 키가 교차 프로토콜 위조 없이 두 프로토콜 모두에 사용될 수 있습니다
(RFC 9381 §3은 이러한 이중 사용을 승인합니다).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// 증명(Prove) — 결정론적임; 동일한 (sk, alpha) → 동일한 (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — 의사난수)

// 검증(Verify) — 엄격 모드 거부(s ≥ L, 곡선 밖의 Γ, 저위수 pk)는
// 타입이 지정된 VrfError로 반환됩니다.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// [0, modulus) 범위의 숫자 추첨 — 거부 샘플링을 통해 편향 없음.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### 결정론성 {#determinism}

Ed25519 서명과 마찬가지로 ECVRF 증명은 **완전히 결정론적**입니다.
증명 시점에 새로운 난수를 사용하지 않습니다. 결정론적 논스는
SHA-512를 통해 `sk`와 `alpha`로부터 유도됩니다(RFC 9381 §5.4.2.2).

### 참고 자료 {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* IRTF CFRG 초안 이력 — `draft-irtf-cfrg-vrf-15` (정오표 반영 후 RFC 9381로 제정).

---

## BLS12-381 — 페어링 친화 임계값 서명 {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381은 짧은 서명과 임계값/집계 합성을 모두 필요로 하는 현대
프로토콜(Eth2 PoS, Drand, Filecoin, Zcash Sapling/Orchard, Algorand
compact certificates, Chia)에서 채택된 페어링 친화 타원 곡선입니다.

### 곡선 요약 {#curve-summary}

* p ≈ 2³⁸¹인 소수 체 𝔽_p (~128비트 고전 보안).
* G1: 위수 r ≈ 2²⁵⁵인 E(𝔽_p)의 소수 위수 부분군. 압축 점: **48 B**.
* G2: 동일한 위수 r인 E'(𝔽_p²)의 소수 위수 부분군. 압축 점: **96 B**.
* GT: 𝔽_p¹²의 r차 단위근. 페어링 대상군. **576 B** (12 × 48 B).
* 페어링 e: G1 × G2 → GT (최적 Ate, ~64비트 Miller 루프).

### 두 가지 암호 스위트 {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // G1 공개키 (48 B), G2 서명 (96 B) — Eth2 / Drand 기본값
    | MinSig;   // G2 공개키 (96 B), G1 서명 (48 B) — Filecoin StorageMarket
```

IETF 초안은 두 스위트를 모두 고정합니다. `MinPk`는 임계값 + 다중 서명
검증자 BFT의 표준입니다(모든 현대 검증자 집합 체인이 이를 사용합니다).
`MinSig`는 개별 서명이 지배적인 곳에서 표준입니다.

집계 내에서 스위트를 섞으면 런타임에 `BlsError.AggregateMismatch`가
발생합니다 — 이는 대부분의 프로덕션 BLS 버그를 방지하는 핵심 규칙입니다.

### API 표면 {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// 키 생성.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// 서명 + 검증.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// 다중 서명(모두가 동일한 m에 서명). 먼저 PoP 필요.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// 집계 검증(각 서명자가 각자의 메시지를 가짐).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError`는 `Display`, `Debug`, `PartialEq`, `Eq`를 구현하므로 여덟 가지 오류 배리언트 모두에 대해 직접 동치 단언(`==` / `!=`)과 포맷팅된 진단을 사용할 수 있습니다.

### 임계값 (t-of-n Shamir) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// ≥ t개의 공유분을 그룹 공개 키 아래의 완전한 서명으로 결합합니다.
// 서로 다른 공유분 ID에 대해 𝔽_r에서 라그랑주 보간 수행.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash-to-curve {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)`와 `G2Point.hash_to_curve(msg, dst)`는
RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256을 구현합니다. DST 태그는
IETF draft §4.2.3에 따라 `BlsCipherSuite.dst()`에 의해 고정됩니다.

### 순수 Verum 구현 {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr`은 FFI, C/C++ 심, 미등록 인트린직이
전혀 없는 완전한 **100% 순수 Verum** 구현입니다:

- **체 & 타워 산술**: `UInt64` 기반 32비트 림(limb) CIOS 몽고메리 산술(`F_p`에 12림, `F_r`에 8림) 및 전체 확장 타워 `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **군 연산 & 부분군 검사**: 완전 사영 `E_1` / `E_2` 덧셈 공식, 빠른 `G1` / `G2` 부분군 멤버십 검사, 그리고 11-아이소제니(11-isogeny) / 3-아이소제니 맵과 보조 인자 제거(cofactor clearing)를 포함한 RFC 9380 SSWU hash-to-curve.
- **페어링 & 서명**: 최적 최종 지수화(optimal final exponentiation)를 갖춘 최적 Ate 페어링(`pairing`)과 다중 페어링(`multi_pairing`), IETF draft-05 BLS 서명/검증, 소유 증명(`prove_possession` / `verify_possession`), 서명 및 공개 키 집계, `t`-of-`n` Shamir 임계값 복원(`threshold_combine`).
- **네이티브 Tier 1 AOT 실행**: 점 압축 해제(`G1Point.from_compressed` / `G2Point.from_compressed`), 최적 Ate 페어링, 다중 페어링, 쌍선형성은 문서화된 OS ABI 외의 libc 없이 Tier 0뿐만 아니라 Tier 1 AOT에서도 네이티브로 실행됩니다.

### 참고 자료 {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — IETF BLS Signatures
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — BLS12-381 파라미터 고정
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Hashing to Elliptic Curves
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — 악성 키(rogue-key) 방지 기법
