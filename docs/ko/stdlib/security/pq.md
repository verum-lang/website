---
sidebar_position: 8
title: "pq — 양자 내성 암호 (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — 양자 내성 KEM 및 전자서명."
status: partial
status_detail: "Ring 5(도메인). 순수 Verum 기반 FIPS 203 ML-KEM, FIPS 204 ML-DSA 및 FIPS 205 SLH-DSA 구현입니다. core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus}가 인터프리터에서 통과하며, 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/ko/docs/stdlib/security/pq"
---

# `core.security.pq` — 양자 내성 암호 {#core-security-pq-post-quantum-cryptography}

**Ring 5 (`domain`) — 순수 Verum NIST 양자 내성 키 캡슐화 및 전자서명**

:::info{title="순수 Verum 구현"}

세 가지 NIST 양자 내성 표준 모두 — **ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204) 및 **SLH-DSA / SPHINCS+** (FIPS 205, SHA-2 및 SHAKE 매개변수 세트 전체 12종) — 는 외부 C/C++ 심과 미등록 런타임 인트린직 전혀 없이, Verum의 SHA-2, SHA-3, SHAKE 및 CSPRNG 모듈 위에 `core/security/pq/` 내부에서 순수 Verum으로 직접 구현됩니다.

:::


## 빠른 시작 {#quick-start}

순수 Verum으로 결정론적 FIPS 203 ML-KEM-768 키 생성, 캡슐화 및 역캡슐화 왕복을 실행합니다:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## 왜 지금 양자 내성인가? {#why-post-quantum-now}

고전적인 공개 키 암호화(RSA, ECDH, ECDSA)는 정수 소인수분해와 이산 로그 문제의 난이도에 의해 보호됩니다. 충분히 큰 양자 컴퓨터에서 실행되는 **쇼어 알고리즘(Shor's algorithm)**은 두 문제를 모두 다항 시간 내에 해결합니다. 오늘날 그러한 양자 컴퓨터는 존재하지 않지만, 다음과 같은 현실적 위협이 있습니다:

- "지금 기록하고, 나중에 복호화(Record now, decrypt later)" — 오늘날의 TLS 핸드셰이크를 기록해 둔 공격자는 양자 컴퓨터가 등장하자마자 이를 복호화할 수 있습니다. 기밀 유지 수명이 긴 데이터(의료 기록, 국가 기밀)는 이미 *오늘날* 위험에 처해 있습니다.
- NIST는 2024년 8월 세 가지 PQ 표준을 최종 확정했습니다. 브라우저와 주요 CDN은 이미 이를 프로덕션에 배포했습니다:
  - Chrome 131+ (기본값 X25519MLKEM768).
  - Cloudflare (HTTPS 트래픽 전반에 걸친 광범위한 배포).
  - Apple iMessage (PQ3 롤아웃).

Verum은 2024년 8월에 최종 확정된 세 가지 NIST PQ 표준을 모두 기본 제공합니다:

| 표준 | 목적 | 역할 |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, 구 Kyber) | 키 캡슐화 메커니즘 | 고전 ECDH 대체 / 하이브리드 |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, 구 Dilithium) | 전자서명 | 고전 RSA / ECDSA 대체 |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, 구 SPHINCS+) | 전자서명 | ML-DSA의 대수적 구조 해독에 대한 대비책 — 보안이 오직 해시 충돌 저항성에만 기반함 |

## 언제 PQ 암호화가 필요한가? {#when-do-i-need-pq-crypto}

지금 당장 "지금 수집하고, 나중에 복호화(harvest-now-decrypt-later)" 공격에 대한 보호가 필요한 프로토콜을 위해서는 `core.security.ecc.x25519`, `core.security.pq.ml_kem` 및 `core.security.kdf.hkdf`를 사용하여 **하이브리드** `X25519 + ML-KEM-768` 키 교환을 구성하십시오(참고: `core.net.tls` / `core.net.tls13`은 현재 고전적인 `X25519`와 `Secp256r1`을 협상하며, 아직 TLS 1.3 핸드셰이크에 `X25519MLKEM768`을 연결하지 않았습니다).

하이브리드란 X25519와 ML-KEM-768을 동시에 실행하고 두 공유 비밀을 HKDF를 통해 결합하는 것을 의미합니다. 두 스킴 중 **어느 하나라도** 안전하다면 전체가 안전합니다 — 다음 두 가지 모두에 대한 이중 안전장치(belt-and-braces) 역할을 합니다:

- ML-KEM에 대한 고전적 해독(PQ 스킴은 비교적 새롭고 연구 기간이 짧음).
- X25519에 대한 양자 해독(장기적 위협).

인증서 / 소프트웨어 업데이트의 서명에 대해서는 생태계가 여전히 전환 중입니다. ML-DSA는 FIPS 승인을 받았지만 오늘날 이를 사용하는 X.509 체인은 매우 적습니다(인증서 압축 / 크기가 배포의 걸림돌입니다). 양측을 모두 제어할 수 있는 내부 서비스 간 인증에 사용하고, 공개 PKI의 경우 CA 생태계가 따라올 때까지 도입을 유보하십시오.

## 아키텍처: 순수 Verum {#architecture-pure-verum}

세 가지 양자 내성 모듈은 모두 C/C++ 중간 계층이나 외부 FFI 의존성 없이 순수 Verum으로 직접 구현됩니다:

- `core/security/pq/ml_kem.vr` — `core.hash.crypto.sha3`(`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) 및 `core.random.secure` 기반의 NTT 다항식 연산을 포함한 FIPS 203 ML-KEM-512/768/1024.
- `core/security/pq/ml_dsa.vr` — NTT 연산, 거부 샘플링(rejection sampling), 헤지드/결정론적 서명 및 컨텍스트 바인딩 서명/검증을 포함한 FIPS 204 ML-DSA-44/65/87.
- `core/security/pq/sphincs_plus.vr` — 엄격히 반복적이고 재귀가 없는 트리해시(treehash) 구성을 사용하는 전체 12개 매개변수 세트(SHA-2 및 SHAKE, `s`/`f`)에 걸친 FIPS 205 SLH-DSA.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### ML-KEM이란 무엇인가? {#what-is-ml-kem}

**키 캡슐화 메커니즘(KEM, Key Encapsulation Mechanism)**은 공개 키 암호화의 2메시지 변형입니다:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss`는 공유 비밀입니다(ML-KEM의 경우 32바이트). 한 차례의 PK 교환과 한 차례의 CT 교환이 끝나면 양측 모두 `ss`를 보유하게 됩니다. ECDH와 달리 이는 비대칭적이며, 오직 `sk_A`의 보유자만이 역캡슐화(decapsulate)할 수 있습니다.

### 매개변수 세트 {#parameter-sets}

FIPS 203 §8은 세 가지 매개변수 세트를 정의합니다:

| 배리언트 | NIST 등급 | 보안 강도 | PK | SK | CT | 용도 |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Category 1 | ~128비트 | 800 B | 1632 B | 768 B | 크기 제약 환경 |
| ML-KEM-768 | Category 3 | ~192비트 | 1184 B | 2400 B | 1088 B | **권장 기본값** (TLS) |
| ML-KEM-1024 | Category 5 | ~256비트 | 1568 B | 3168 B | 1568 B | 높은 보안 여유 |

TLS 1.3 / QUIC 하이브리드 `X25519MLKEM768`은 보안 여유와 핸드셰이크 대역폭 간의 균형을 맞추기 위해 중간 배리언트를 사용합니다.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // 길이 상수
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // 연산
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // 길이 = variant.public_key_len()
    public secret_key: List<Byte>,    // 길이 = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // 길이 = variant.ciphertext_len()
    public shared_secret: List<Byte>, // 길이는 항상 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// 결정론적 FIPS 203 내부 진입점 (기지 답안 테스트용):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

배리언트 헬퍼 메서드:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // 항상 32
}
```

### 오류 {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // 드묾 — 잘못된 형식의 입력에서만 발생
```

참고: 올바른 배포 환경에서 **역캡슐화는 실제로 유효하지 않은 암호문에 대해 절대 실패하지 않습니다**. ML-KEM은 Fujisaki-Okamoto 변환을 통해 IND-CCA2 안전성을 갖춥니다. 공격자의 암호문은 피어가 사용하게 될 결정론적 "암묵적 거부(implicit-rejection)" 공유 비밀을 생성하며, 이는 관찰 가능한 오류가 아닌 하위 단계의 인증 불일치로 이어집니다. 이는 선택 암호문 오라클(chosen-ciphertext oracle) 공격으로부터 보호합니다.

### 빠른 시작 — 전체 PQ-KEM 왕복 {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice가 키 쌍을 생성합니다.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice가 alice.public_key를 공개하고 Bob이 이를 가져옵니다.
    // … 네트워크 전송 …

    // 3. Bob이 Alice의 PK를 대상으로 캡슐화합니다.
    //    Bob은 전송할 암호문과 보관할 공유 비밀을 얻습니다.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … bob_enc.ciphertext를 Alice에게 전송 …

    // 4. Alice가 자신의 비밀 키로 역캡슐화합니다.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### X25519를 사용한 PQ-하이브리드 KEX {#pq-hybrid-kex-with-x25519}

표준 TLS 1.3 / QUIC 패턴입니다:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// 클라이언트는 고전 공유값과 PQ 공유값을 모두 알립니다.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// 네트워크로 전송되는 클라이언트의 `key_share` = ecdh_pk || pq_kp.public_key

// 서버가 수신하여 캡슐화한 뒤 두 공유값을 모두 돌려보냅니다:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// 결합: "하이브리드" 공유 비밀은 ecdh_ss || pq_ss이며, 그 후 HKDF를 적용합니다.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

하이브리드 양자 내성 키 합의가 필요한 애플리케이션은 `X25519`, `ml_kem` 및 `hkdf_sha256` 위에서 이 구성을 직접 연결할 수 있습니다(`core.net.tls`의 내장 TLS 1.3 핸드셰이크는 현재 `X25519`와 `Secp256r1`을 협상합니다).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### ML-DSA란 무엇인가? {#what-is-ml-dsa}

전자서명 스킴입니다. Alice는 자신의 비밀 키로 메시지에 서명하고, 그녀의 공개 키를 보유한 누구나 서명을 검증할 수 있습니다. ECDH/ML-KEM(두 당사자 간의 공유 비밀)과 달리, 서명은 *공개 검증 가능성*을 갖습니다.

### 매개변수 세트 {#parameter-sets-1}

FIPS 204 §3.6:

| 배리언트 | NIST 등급 | 보안 강도 | PK | SK | 서명 | 용도 |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Category 2 | ~128비트 | 1312 B | 2560 B | 2420 B | 크기 제약 환경 |
| ML-DSA-65 | Category 3 | ~192비트 | 1952 B | 4032 B | 3309 B | **권장 기본값** |
| ML-DSA-87 | Category 5 | ~256비트 | 2592 B | 4896 B | 4627 B | 높은 보안 여유 |

서명은 고전 방식(ECDSA P-256 서명 = 64바이트)보다 훨씬 큽니다. 인증서 체인이 눈에 띄는 대역폭 비용이 되며, 이것이 오늘날 공개 PKI 도입의 주된 걸림돌입니다.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // 상수
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // 연산
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

`ml_dsa_verify`가 `Result<Bool, PqError>`를 반환한다는 점에 유의하십시오:

- `Result.Ok(true)` — 서명이 유효함.
- `Result.Ok(false)` — 서명이 유효하지 않음(잘못된 서명 길이 또는 255바이트를 초과하는 컨텍스트 포함).
- `Result.Err(PqError.InvalidKeyLength { ... })` — 잘못된 공개 키 길이.

### 빠른 예제 {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // 서명자
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // 검증자 (이미 kp.public_key를 보유한 별도의 당사자)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### 헤지드 서명 {#hedged-signing}

FIPS 204 §6은 **결정론적(deterministic)** 서명과 **헤지드(hedged)** 서명을 모두 정의합니다. Verum의 `ml_dsa_sign`은 헤지드 서명을 사용합니다. 각 서명은 메시지 해시와 결합된 새로운 무작위성을 런타임 CSPRNG에서 샘플링합니다. 이는 두 모드의 보안 속성을 모두 유지하면서 결정론적 서명에 대한 결함 주입 공격을 방어합니다.

---


## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### SPHINCS+란 무엇인가 {#what-is-sphincs}

*무상태 해시 기반(stateless hash-based)* 전자서명 스킴입니다. 보안은 오직 기반 해시 함수의 **충돌 저항성 + 제2 역상 저항성(second-preimage-resistance)**에만 의존하며, 그 외에는 아무것도 요구하지 않습니다. 대수적 구조도, 격자 가정도, 정수론적 문제도 없습니다.

이로 인해 SPHINCS+는 현재 사용 가능한 가장 보수적인 PQ 선택지입니다. 알려진 양자 알고리즘(Grover 및 Brassard의 변형)은 공격의 작업량을 모든 해시 기반 프리미티브가 직면하는 동일한 하한선인 일반 O(2^(n/2)) 작업량으로 제한합니다. 격자 암호 해독이 예상보다 빠르게 발전하여 ML-DSA가 무너지더라도, SPHINCS+는 동일한 실패 모드를 공유하지 않는 폴백(fallback)입니다.

### ML-DSA와의 트레이드오프 {#trade-offs-vs-ml-dsa}

| 속성 | SPHINCS+ | ML-DSA |
|---|---|---|
| 공개 키 | 32–64 B | 1.3–2.6 KB |
| 비밀 키 | 64–128 B | 2.5–4.9 KB |
| 서명 | 7.8–49.9 KB | 2.4–4.6 KB |
| 서명 처리량 | 느림 (~3–100 ms) | 빠름 (~0.5–2 ms) |
| 검증 처리량 | 빠름 (~30–200 µs) | 빠름 (~50–200 µs) |
| 보안 가정 | 오직 해시 충돌 저항성 | 격자 (M-LWE / M-SIS) |

대부분의 프로덕션 배포에서는 ML-DSA를 주 서명으로 사용하고 SPHINCS+를 대비책(hedge)으로 함께 사용합니다 — 예를 들어 두 스킴으로 교차 서명하는 X.509 하이브리드 인증서가 있습니다. 애플리케이션은 합집합을 신뢰할 수 있으므로, 공격자는 두 스킴을 모두 깨뜨려야 합니다.

### 12개 매개변수 세트 {#twelve-parameter-sets}

12개의 표준화된 매개변수 세트 (FIPS 205 §10.1 Table 2):

* **해시 계열** — SHA-2 또는 SHAKE.
* **보안 수준** — 128 / 192 / 256비트 PQ.
* **배리언트** — `s` (작은 서명, 느린 서명 생성) 또는 `f` (빠른 서명 생성, 큰 서명).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

배리언트별 크기 접근자는 ML-DSA와 동일한 형태를 따릅니다:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 또는 5
    public fn is_fast(&self) -> Bool;          // `f` 배리언트인 경우 true
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### 헤지드 서명 (기본값) {#hedged-signing-default}

`slh_dsa_sign`은 FIPS 205 Alg. 19/22에 따른 헤지드 방식입니다. `core.random.secure.secure_random_bytes(n)`에서 새로운 `n`바이트 무작위성(`opt_rand`)을 추출하여 `PRF_msg(SK.prf, opt_rand, M')`에 직접 입력합니다. CSPRNG가 `n`바이트 미만을 반환하면 `PK.seed`(결정론적 모드)로 폴백합니다 — 서명은 여전히 유효하며, 잃는 것은 결함 주입 내성뿐입니다. 결정론적(`slh_dsa_sign_deterministic`) 및 컨텍스트 바인딩(`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`) 진입점도 함께 내보냅니다.

### 어떤 배리언트를 언제 선택할지 {#when-to-choose-which-variant}

| 시나리오 | 권장 배리언트 |
|---|---|
| 매우 작은 온체인 공개 키 예산; 1회 서명 | `SlhDsaSha2_128s` |
| 고처리량 로그 스트리밍을 위한 빠른 서명 | `SlhDsaSha2_128f` |
| 최상위 256비트 PQ 하한선; 1회 서명 후 다회 검증 | `SlhDsaSha2_256s` |
| 전체 SHAKE 기반 암호화 스택 | 대응하는 `SlhDsaShake_*` |

---

## 보안 고려 사항 {#security-considerations}

### ML-KEM의 암묵적 거부 {#implicit-rejection-in-ml-kem}

ML-KEM의 `decapsulate`는 올바른 길이를 가진 적법한 형식의 입력에 대해 깔끔한 "유효하지 않은 암호문" 오류를 **절대** 반환하지 않습니다. 쓰레기 암호문을 제출한 공격자는 sk 없이는 예측할 수 없는 결정론적 공유 비밀 — 구체적으로 `Hash(sk, ct)` — 을 돌려받습니다.

이것이 Fujisaki-Okamoto 변환의 핵심 속성입니다. "잘못된" 공유 비밀을 하위 단계에서 사용하면 역캡슐화로부터 멀리 떨어진 지점에서 인증 실패가 발생하므로 공격자가 얻을 수 있는 정보가 없습니다.

프로토콜은 반환된 공유 비밀을 계속 사용하여 정상적인 AEAD 인증이 실패하도록 두어야 합니다. "잘못 보이는" 암호문을 조기에 거부하는 특수 처리를 **하지 마십시오** — 이는 정보를 유출합니다.

### 키 저장 {#key-storage}

- ML-KEM 비밀 키는 1.6–3.2 KiB로, 32바이트 ECDH 스칼라 같은 단일 밀집 값이 아닙니다. 신중하게 저장하고 다른 키와 일부를 섞지 마십시오.
- ML-DSA 비밀 키는 2.5–4.9 KiB입니다.
- 드롭 시 메모리를 지우고, 장기 키에는 하드웨어 키 저장소를 우선 사용하십시오.

### 부채널 {#side-channels}

- 세 스킴 모두 순수 Verum에서 상수 시간 규율로 구현됩니다. 격자 및 해시 트리 연산은 비밀 비트에 따른 분기를 피합니다.
- 다항식 곱셈(핫 패스)은 본질적으로 상수 시간인 수론 변환(NTT, number-theoretic transforms)을 사용합니다.
- 비밀 비트로 인덱싱되는 테이블이 전혀 없습니다.

### 고전 암호와의 하이브리드 — 권장 {#hybrid-with-classical-recommended}

두 PQ 스킴 모두 RSA / ECC만큼 수십 년간의 암호 해독 검증을 거치지 않았습니다. 업계 및 학계의 합의(NIST, IETF, Chrome, Cloudflare 등)는 당분간 **하이브리드**를 배포하는 것입니다. ML-KEM의 해독법이 발견되더라도 고전적인 X25519 경로가 핸드셰이크를 안전하게 유지해 줍니다.

프로토콜에 하이브리드 키 교환이 필요할 때마다 `X25519` + `ml_kem` + `hkdf_sha256`을 조합해 사용하십시오(`core.net.tls`는 현재 고전적인 `X25519`와 `Secp256r1`을 협상합니다).

### 서명 재전송 공격 {#signature-replay}

ML-DSA는 누가 메시지에 서명했는지에 대한 *부인 방지(non-repudiation)*를 제공하지만 재전송 방지(replay prevention)는 제공하지 않습니다. 재전송이 우려되는 경우 서명된 메시지에 항상 고유 식별자(논스, 타임스탬프, 시퀀스 번호)를 포함하십시오.

---

## 성능 특성 {#performance-characteristics}

세 가지 스킴 모두 외부 C 라이브러리 없이 순수 Verum NTT, SHA-2 및 SHA-3/SHAKE 구현을 통해 실행됩니다. 네이티브 코드에서 ML-KEM 연산은 밀리초 미만이며(X25519 ECDH보다 몇 배 느림), ML-DSA 서명은 거부 샘플링 루프로 인해 지연 시간의 변동성이 있습니다. SLH-DSA `f` 배리언트는 서명 크기가 커지는 대신 서명 지연 시간을 최적화하고, `s` 배리언트는 서명 크기를 최소화합니다.

## 테스트 벡터 {#test-vectors}

공개된 NIST ACVP 기지답안(known-answer) 벡터는 ML-KEM, ML-DSA 및 SLH-DSA를 다룹니다:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

적합성 테스트 디렉터리는 `core-tests/security/pq/ml_kem`, `core-tests/security/pq/ml_dsa` 및 `core-tests/security/pq/sphincs_plus` 아래에 있습니다(인터프리터에서 통과하며, 네이티브 AOT 동등성은 별도로 추적됩니다).

---

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12개 매개변수 세트 |
| `core/security/pq/mod.vr`          | 공개 재내보내기(re-exports) |

## 관련 모듈 {#related-modules}

- [`core.security.ecc.x25519`](/ko/docs/stdlib/security/ecc) — PQ-하이브리드 KEX를 위해 ML-KEM과 쌍으로 사용합니다.
- [`core.security.kdf.hkdf`](/ko/docs/stdlib/security/kdf) — HKDF를 통해 하이브리드 공유 비밀을 결합합니다.
- [`core.net.tls`](/ko/docs/stdlib/net/tls/) — TLS 1.3 전송 계층(현재 `X25519`와 `Secp256r1`을 협상합니다).

## 참고 문헌 {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — TLS 하이브리드 설계
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
