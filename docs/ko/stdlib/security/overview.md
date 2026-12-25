---
sidebar_position: 1
title: "security — 개요"
description: "Verum의 보안 프리미티브 — 암호화, 런타임 분류 태그, 리전, 기능 권한, 신원, 비밀 정보. 통합 산업 표준 라이브러리입니다."
locale: "ko"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/ko/docs/stdlib/security/overview"
---

# `core.security` — 개요 {#core-security-overview}

`core.security` 하위 트리는 Verum의 통합 보안 계층입니다.
여기에는 런타임 분류 태그와 명시적 흐름 비교가 포함되며, 애플리케이션은 이러한 비교를 어떻게 적용할지 결정합니다. 병렬 암호화 스택이나 우회성 FFI 래퍼는 존재하지 않습니다 — TLS, QUIC, SPIFFE, gRPC 토큰 및 애플리케이션 수준 AEAD 토큰 아래에 있는 계층은 **동일한 코드**입니다.

## 설계 원칙 {#design-principles}

### 1. 단일 수평 계층, 중복 제로 {#1-single-horizontal-layer-zero-duplication}

핵심 아키텍처 결정은 암호화 프리미티브가 `core.security`에 단 한 번만 정의되고 모든 프로토콜에서 이를 소비한다는 것입니다. QUIC 패킷에 AEAD가 필요할 때 TLS 1.3 레코드 계층이 사용하는 것과 동일한 `aead.chacha20_poly1305`를 호출하며, 애플리케이션 자체가 쿠키를 봉인할 때도 동일한 함수를 사용할 수 있습니다.

"이번 한 번의 사용 사례"만을 위해 다른 암호화 라이브러리를 래핑하고 싶어진다면 이는 버그입니다. 이슈를 등록해 주시기 바랍니다.

### 2. 정제 타입이 적용된 키와 논스 {#2-refinement-typed-keys-and-nonces}

모든 키와 논스 타입은 고정 크기 바이트 배열입니다. `AesKey128`은 `[Byte; 16]`, `AesKey256`은 `[Byte; 32]`, `ChaChaKey`는 `[Byte; 32]`이며, 모든 AEAD 논스는 `[Byte; 12]`입니다(RFC 8446 / RFC 9001 관례). 잘못된 크기의 키나 논스는 런타임 조건이 아니라 **타입 오류**입니다. 다른 생태계의 암호화 API를 괴롭히는 논스 재사용 버그는 구조적으로 작성하기 어렵게 설계되어 있습니다.

### 3. 구조적 상수 시간 실행 {#3-constant-time-by-construction-with-hardware-accel-for-perf}

이 계층의 모든 프리미티브는 순수 Verum으로 구현되며 알고리즘 수준에서 상수 시간 실행을 목표로 설계되었습니다:

- 비밀 데이터에 의존하는 데이터 분기 없음;
- 비밀 바이트로 인덱싱되는 메모리 접근 없음(S-box 조회를 사용하는 AES는 예외로 명시됨 — [`cipher`](/ko/docs/stdlib/security/cipher#side-channels) 참조);
- 고정 횟수 반복;
- [`core.subtle.constant_time.constant_time_eq`](/ko/docs/stdlib/subtle)를 통한 상수 시간 비교.

모든 암호화 알고리즘은 외부 C 라이브러리나 별도의 하드웨어 가속 심(shim) 없이 VBC(Verum 바이트코드) 및 네이티브 LLVM 로어링을 통해 직접 컴파일됩니다.

### 4. 프로덕션 우선, 표준 준수 {#4-production-first-standards-aligned}

알고리즘 표준은 예상 동작과 테스트 벡터를 정의합니다. Verum에서 이러한 벡터와 일치하려면 특정 API와 백엔드의 성공적인 실행이 필요합니다. 알려진 제한 사항은 [런타임 상태](#runtime-status)를 참조하십시오.

- FIPS 180-4 (SHA-2 계열)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA 양자 내성)
- RFC 2104 (HMAC), 4231 (HMAC 테스트 벡터)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — 검증 가능한 랜덤 함수)
- IETF draft-irtf-cfrg-bls-signature (BLS12-381 서명 + 임계치 집계)
- IETF draft-irtf-cfrg-pairing-friendly-curves (BLS12-381 매개변수 고정)
- BLAKE3 명세 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Halo2 명세 (Zcash Foundation, Bowe / Grigg / Hopwood 2019 기반)
- Ben-Sasson 등 STARK + FRI (2018)

## 모듈 맵 {#module-map}

아래 트리는 `core/security/`와 정확히 매핑됩니다 — 모든 파일 이름은 전용 문서 페이지로 연결됩니다.

```
# 다이제스트, MAC, 엔트로피 및 상수 시간 프리미티브는 여기에 위치하지 않습니다: 이들은
# 바이트에 대한 연산이며 `core`에만 의존하므로, 블룸 필터가 암호화 스택에 의존하지
# 않고도 해시를 얻을 수 있도록 이 모듈 아래에 위치합니다.
#
#   core/hash/    — 체크섬 / 고속 / 암호화 / 레거시    (참조: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                      (참조: stdlib/mac)
#   core/random/  — 보안 vs 결정론적                    (참조: stdlib/random)
#   core/subtle/  — 상수 시간 비교, 영점화(zeroization) (참조: stdlib/subtle)
#
# 아래에 남은 것들은 신뢰에 대해 실질적으로 추론하는 구성 요소입니다.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — AES-128 / AES-256 블록 암호
│   └── chacha20.vr     — ChaCha20 스트림 암호
├── aead/
│   ├── aes_gcm.vr      — AES-128-GCM / AES-256-GCM AEAD
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 AEAD
├── ecc/
│   ├── ed25519.vr      — Ed25519 서명 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — BLS12-381 페어링 곡선, 임계치 + 집계 서명
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12개 매개변수 세트
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (BLS12-381 기반 Plonk 스타일)
│   │   ├── circuit.vr  —   회로 DSL (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   범용 SRS + 세레머니
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (양자 내성, 투명 설정)
│       ├── air.vr      —   AIR DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — SPIFFE URI 파싱
│   ├── svid.vr         — X.509-SVID + JWT-SVID 타입
│   └── workload_api.vr — SPIRE 클라이언트
├── secrets/
│   ├── core_protocol.vr — 비밀 저장소 백엔드 추상화
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — 런타임 분류 태그
└── regions.vr          — 리전 기반 격리
```

## 문서 맵 {#documentation-map}

### 암호화 프리미티브 {#cryptographic-primitives}

- [**`kdf`**](/ko/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/ko/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/ko/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/ko/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (페어링 + 임계치 서명)
- [**`pq`**](/ko/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ 양자 내성
- [**`zk`**](/ko/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) 및 STARK + FRI (양자 내성)

### 이 모듈 아래 — 보안 정책이 아닌 바이트 프리미티브 {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/ko/docs/stdlib/hash) — 보장 수준별로 분류된 다이제스트: 체크섬 / 고속 / 암호화 / 레거시
- [**`core.mac`**](/ko/docs/stdlib/mac) — HMAC-SHA 계열 + Poly1305
- [**`core.random`**](/ko/docs/stdlib/random) — 보안 (CSPRNG) vs 결정론적 (재현 가능)
- [**`core.subtle`**](/ko/docs/stdlib/subtle) — 상수 시간 비교, 영점화

### 신원, 비밀 정보, 정책 {#identity-secrets-policy}

- [**`spiffe`**](/ko/docs/stdlib/security/spiffe) — 워크로드 신원 (SPIFFE/SPIRE)
- [**`secrets`**](/ko/docs/stdlib/security/secrets) — 클라우드 / Vault 비밀 저장소 백엔드
- [**`labels`**](/ko/docs/stdlib/security/labels) — 런타임 태그 및 흐름 비교
- [**`regions`**](/ko/docs/stdlib/security/regions) — 리전 기반 격리
- [**`capabilities`**](/ko/docs/stdlib/security/capabilities) — 기능 권한 제한 및 어노테이션 한계

## TLS 1.3 / QUIC 암호 스위트 지원 범위 {#tls-1-3-quic-cipher-suite-coverage}

이 매트릭스는 "단일 수평 계층"이라는 주장의 구체적인 근거입니다. QUIC이 협상하는 모든 TLS 1.3 암호 스위트는 이 하위 트리의 모듈만으로 구현할 수 있습니다.

| 암호 스위트 | 해시 | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/ko/docs/stdlib/hash) | [`hkdf_sha256`](/ko/docs/stdlib/security/kdf) | [`aes_gcm-128`](/ko/docs/stdlib/security/aead) | [`x25519`](/ko/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/ko/docs/stdlib/hash) | [`hkdf_sha384`](/ko/docs/stdlib/security/kdf) | [`aes_gcm-256`](/ko/docs/stdlib/security/aead) | [`x25519`](/ko/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/ko/docs/stdlib/hash) | [`hkdf_sha256`](/ko/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/ko/docs/stdlib/security/aead) | [`x25519`](/ko/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (PQ 하이브리드) | — | — | — | [`x25519`](/ko/docs/stdlib/security/ecc) + [`ml_kem-768`](/ko/docs/stdlib/security/pq) |

:::caution{title="이 매트릭스가 주장하는 바, 그리고 주장하지 않는 바"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` 및 `STARK`는 외부 C 심이나 미등록 인트린직 없이 순수 Verum으로 구현됩니다. 종단 간 프로토콜 적합성은 여전히 알고리즘 및 실행 티어별로 별도 검증이 필요합니다. 프리미티브별 티어 상태는 아래 표를 참조하십시오.

:::

## 위협 모델과 이 계층이 다루지 않는 영역 {#threat-model-and-what-the-layer-does-not-cover}

- **엔드포인트 침해.** 프로세스가 이미 침해된 경우, 이 라이브러리의 어떤 기능도 키 탈취를 방지하지 못합니다. 고가치 키에는 하드웨어 기반 키 저장소([`secrets`](/ko/docs/stdlib/security/secrets)를 통한 플랫폼 KMS, HSM)를 사용하십시오.

- **물리적 부채널.** 전력 분석, 전자기 방사, 음향 공격은 범위 밖입니다. 이러한 공격에 대한 내성이 필요하다면 TEE(Intel SGX / TDX, AMD SEV-SNP, ARM CCA) 내부에서 비밀 정보를 실행하십시오. 이 라이브러리의 상수 시간 규율은 *타이밍* 부채널로부터만 보호합니다.

- **암호학적 해독.** 프리미티브가 해독되면 라이브러리의 완화 조치는 컴파일 타임 지원 중단(deprecation) 경고를 발생시키고 마이그레이션 경로를 제공하는 것입니다.
  공개 설정을 가진 하위 프로토콜(TLS 1.3 암호 스위트 협상)은 해독된 프리미티브를 기본값에서 제거하되 명시적 옵트인(opt-in) 플래그 아래에서는 계속 사용할 수 있도록 유지합니다.

- **일회용 키 오용.** Poly1305의 보안은 MAC 키가 **정확히 한 번만** 사용되는지에 달려 있습니다. [`aead`](/ko/docs/stdlib/security/aead) 구조는 모든 메시지마다 ChaCha20으로부터 새로운 Poly1305 키를 파생합니다 — 맞춤형 스킴을 구축할 때도 동일한 패턴을 따르십시오.

- **취약한 RNG.** 이 라이브러리의 모든 무작위성은 플랫폼 CSPRNG(`getrandom(2)`, `arc4random_buf`, `BCryptGenRandom`)에서 나옵니다. 감사받은 CSPRNG에서 유래한 것이 아니라면 자체적인 "무작위" 바이트를 공급하지 마십시오.

## 다른 Verum 문서와의 관계 {#relationship-to-other-verum-docs}

- **[guides/security](/ko/docs/guides/security)** — 실무자를 위한 고수준 가이드: Verum이 구조적으로 방지하는 것과 프로그래머의 규율이 필요한 것.
- **[language/cbgr](/ko/docs/language/cbgr)** — 메모리 안전성.
- **[verification/contracts](/ko/docs/verification/contracts)** — 암호화 함수에 대한 정형 계약(상수 시간 정제 및 논스 비재사용 불변식).
- **[stdlib/net](/ko/docs/stdlib/net)** — TLS 1.3 레코드 계층, QUIC, HTTP/3가 모두 여기의 프리미티브를 소비합니다.

## 런타임 상태 {#runtime-status}

| 프리미티브 | 상태 | 비고 |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | 부분 지원 | 순수 Verum 구현. `Sha256.digest`는 인터프리터에서 FIPS 180-4 테스트 벡터와 일치합니다. 네이티브 AOT 다이제스트 실행은 여전히 고정 배열 표현 제한 사항이 있으며 알고리즘별 별도 검증이 필요합니다. [`core.hash`](/ko/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) 참조. |
| SHA-3 / SHAKE | 순수 Verum | SHA3-256/384/512 및 SHAKE128/256을 지원하는 순수 Verum Keccak-f[1600] 스펀지(ML-KEM, ML-DSA 및 SLH-DSA와 공유). |
| SHA-1 (레거시) | 인터프리터 | 순수 Verum. 인터프리터에서 기지 답안 벡터(`abc` → `a9993e36…`)와 일치합니다. 네이티브 AOT 실행은 여전히 고정 바이트 배열 필드 로어링에 의해 제한됩니다. |
| BLAKE3 | 인터프리터 | 순수 Verum. 인터프리터에서 기지 답안 벡터(`abc` → `6437b3ac…`)와 일치합니다. 네이티브 AOT 실행은 여전히 고정 바이트 배열 필드 로어링에 의해 제한됩니다. |
| HMAC-SHA-{256,384,512} | 부분 지원 | 순수 Verum. `hmac_sha256`은 인터프리터에서 RFC 4231 테스트 벡터를 통과합니다. 네이티브 AOT 실행은 별도 검증이 필요합니다. [HMAC](/ko/docs/stdlib/mac#hmac) 참조. |
| HKDF-SHA-{256,384,512} | 부분 지원 | 순수 Verum. `hkdf_sha256`은 인터프리터에서 종단 간 실행됩니다. 네이티브 AOT 실행은 별도 검증이 필요합니다. [HKDF](/ko/docs/stdlib/security/kdf) 참조. |
| AES-128 (블록 암호) | 양쪽 티어 지원 | Tier 0 및 Tier 1 AOT 모두에서 FIPS-197 C.1 벡터에 대해 검증된 순수 Verum 참조 구현(키 `2b7e151628aed2a6abf7158809cf4f3c`, 평문 `3243f6a8885a308d313198a2e0370734`, 암호문 `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (블록 암호) | 양쪽 티어 지원 | Tier 0 및 Tier 1 AOT 모두에서 FIPS-197 C.3 벡터에 대해 검증된 순수 Verum 구현(키 `000102…1f`, 평문 `00112233445566778899aabbccddeeff`, 암호문 `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | 인터프리터 | TLS/QUIC에서 사용하는 12바이트 IV 경로가 인터프리터에서 통과합니다. 네이티브 AOT는 패킹된 바이트 배열 필드 참조를 통해 GHASH 서브키를 읽을 때 `gcm_encrypt_common` 내부에서 폴트가 발생합니다. |
| ChaCha20 | 인터프리터 | 인터프리터에서 검증된 순수 Verum RFC 8439 암호. 네이티브 AOT는 반환된 패킹된 `[Byte; 64]` 블록을 인덱싱할 때 폴트가 발생합니다. |
| Poly1305 | 인터프리터 | 인터프리터에서 검증된 5 × 26비트 림(limb). 네이티브 AOT는 `Poly1305.update` 내부에서 패킹된 `[Byte; N]` 버퍼 필드를 읽을 때 폴트가 발생합니다. |
| ChaCha20-Poly1305 AEAD | 인터프리터 | 인터프리터에서 검증된 순수 Verum RFC 8439 AEAD. 네이티브 AOT는 위의 ChaCha20 및 Poly1305 패킹 배열 로어링 제한을 공유합니다. |
| X25519 | 인터프리터 | 공개 키 파생 및 키 합의가 소스 및 직렬화된 바이트코드에서 RFC 7748 벡터를 재현합니다. 네이티브 스칼라 연산은 몽고메리 래더(Montgomery ladder)를 구현하지만, 공개 메서드의 네이티브 빌드는 여전히 고정 배열 로어링 한계에 부딪힐 수 있습니다. |
| ML-KEM | 순수 Verum | NTT 연산과 암묵적 거부 역캡슐화를 갖춘 SHA-3 / SHAKE 기반 순수 Verum(`core/security/pq/ml_kem.vr`)으로 구현된 FIPS 203 ML-KEM-512 / 768 / 1024. |
| ML-DSA | 순수 Verum | 헤지드 서명 및 검증을 갖춘 순수 Verum(`core/security/pq/ml_dsa.vr`)으로 구현된 FIPS 204 ML-DSA-44 / 65 / 87. |
| SLH-DSA (SPHINCS+) | 순수 Verum | 반복적 트리해시(treehash)를 갖춘 순수 Verum(`core/security/pq/sphincs_plus.vr`)으로 구현된 FIPS 205 전체 12개 매개변수 세트(SHA-2 및 SHAKE, `s`/`f`). |
| BLS12-381 | 순수 Verum | 32비트 림 CIOS 몽고메리 연산, 타워 `F_{p^2} -> F_{p^6} -> F_{p^12}`, 점 압축 해제, 최적 Ate 페어링, 다중 페어링, 쌍선형성, RFC 9380 SSWU 해시-투-커브, IETF draft-05 서명, 집계 및 임계치 샤미르 결합(`core/security/ecc/bls12_381.vr`). 문서화된 OS ABI 외에 libc 없이 Tier 1 AOT 및 Tier 0에서 네이티브로 실행됩니다. |
| Halo2 + KZG10 & STARK + FRI | 순수 Verum | BLS12-381 기반 순수 Verum Plonkish + KZG10 엔진(`core/security/zk/halo2/engine.vr`) 및 Goldilocks/BabyBear/Mersenne31/사용자 정의 체 기반 STARK + FRI 엔진(`core/security/zk/stark/engine.vr`). |
| Ed25519 | 순수 Verum | `core/security/ecc/ed25519.vr`의 RFC 8032 서명(ECVRF와 공유). |
| P-256 (ECDSA + ECDHE) | 순수 Verum | `core/security/ecc/p256.vr`의 FIPS 186-4 NIST P-256 곡선 연산, ECDH 및 ECDSA. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | 순수 Verum | 순수 Verum으로 구현된 검증(`core/security/sig/rsa.vr`) 및 OAEP 암호화(`core/security/encrypt/rsa_oaep.vr`). |
| AES-GCM-SIV | 부분 지원 | 논스 오용 내성 AEAD. |

## 인용 {#citations}

논문이나 감사 보고서에서 이 라이브러리를 인용할 때는 다음을 사용하십시오:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

구현은 다음 표준을 따릅니다:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
