---
sidebar_position: 1
title: "security — 개요"
description: "Verum의 보안 프리미티브 — 암호화, PKI, 공급망 검증, 런타임 분류 태그, 리전, 권한 게이팅, 워크로드 신원 및 비밀 정보 관리."
status: partial
status_detail: "Ring 1.5(aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5(도메인 보안) 및 Ring 5.5(통합 클라이언트)를 아우릅니다. aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, 인증 프리미티브(jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, x509 하위 모듈(ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store 포함), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa 및 encrypt.rsa_oaep 전반에서 인터프리터 적합성 스위트가 통과하며, kdf.argon2(고속 스위트), sigstore.rekor, util.zeroize 및 webauthn.types에서 실측된 partial 커버리지를 보유합니다. x509 validity_test, zk.stark.verifier 및 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/ko/docs/stdlib/security/overview"
---

# `core.security` — 개요 {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — 통합 순수 Verum 보안 라이브러리**

`core.security` 하위 트리는 Verum의 통합 보안 계층입니다.
병렬 암호화 스택이나 C FFI 심(shim)이 존재하지 않으며, TLS 1.3, QUIC,
SPIFFE, WebAuthn, Sigstore, TUF 및 애플리케이션 수준 토큰이 모두 동일한
순수 Verum 구현 위에 구축됩니다.

신뢰 정책 의존성이 없는 바이트 수준 프리미티브는 이 하위 트리 아래의
Ring 1.5(`core.hash`, `core.mac`, `core.random`, `core.subtle`)에
위치하며, `core.security` 내부의 순수 암호화 알고리즘(`cipher`, `aead`,
`ecc`, `kdf.hkdf`, `kdf.pbkdf2`) 역시 `core.net`과 `core.cog`가 상향
의존성 없이 소비할 수 있도록 Ring 1.5에 위치합니다. 네트워크 클라이언트
(`spiffe.workload_api`, `x509.{crl_client, ocsp_client, verifier}`,
`sigstore`, `tuf`, `oidc`, `transparency_log`, `secrets`)는 `core.net`
위의 Ring 5.5에 위치합니다.

## 설계 원칙 {#design-principles}

### 1. 단일 수평 계층, 중복 제로 {#1-single-horizontal-layer-zero-duplication}

암호화 프리미티브는 한 곳에만 정의되며 프로토콜과 사용자 코드 전반에서
공유됩니다. QUIC이 패킷을 봉인할 때, TLS 1.3 및 애플리케이션 토큰 암호화가
사용하는 것과 동일한 `core.security.aead.chacha20_poly1305`를 호출합니다.

### 2. 고정 크기 키와 논스 {#2-fixed-size-keys-and-nonces}

키와 논스 타입은 고정 크기 바이트 배열입니다. `AesKey128`은 `[Byte; 16]`,
`AesKey256`은 `[Byte; 32]`, `ChaChaKey`는 `[Byte; 32]`이며, AEAD 논스는
`[Byte; 12]`입니다. 크기가 잘못된 키나 논스는 런타임에 조용히 잘리거나
패닉하는 대신 타입 검사 단계에서 실패합니다.

### 3. 구조적 상수 시간 실행 {#3-constant-time-by-construction-with-hardware-accel-for-perf}

이 계층의 프리미티브는 순수 Verum으로 구현되며 소스 수준에서 비밀 값에
의존하는 타이밍 누출을 피하도록 구조화되어 있습니다:

- 비밀 값에 의존하는 제어 흐름 분기 없음;
- 비밀 값으로 인덱싱되는 메모리 조회 없음(단, AES S-box 테이블 조회는
  예외 — [`cipher`](/ko/docs/stdlib/security/cipher#side-channels) 참조);
- 고정된 반복 경계;
- [`core.subtle.constant_time.constant_time_eq`](/ko/docs/stdlib/subtle)를
  통한 타이밍 안전 비교.

모든 암호화 알고리즘은 외부 C 라이브러리나 별도의 하드웨어 가속 심 없이
VBC 및 네이티브 LLVM 로어링을 통해 직접 컴파일됩니다. 컴파일러가 강제하는
자동 상수 시간 코드 생성 검증은 아직 활성화되어 있지 않습니다.
[`core.subtle`](/ko/docs/stdlib/subtle)을 참조하십시오.

### 4. 표준 준수 {#4-standards-aligned}

구현체는 공개된 표준과 기지 답안(known-answer) 테스트 벡터를 따릅니다
(인터프리터 및 AOT 계층 전반의 알고리즘별 실행 상태는 [런타임 상태](#runtime-status)에
요약되어 있습니다):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (인증서 / 투명성 로그), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## 모듈 맵 {#module-map}

```text
# core.security 아래의 Ring 1.5 바이트 프리미티브:
#   core/hash/    — 체크섬 / 고속 / 암호화 / 레거시 (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305 (stdlib/mac)
#   core/random/  — 보안 CSPRNG vs 결정론적 PRNG (stdlib/random)
#   core/subtle/  — 상수 시간 비교, 제로화(zeroization) (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — AES-128 / AES-256 블록 암호 (Ring 1.5)
│   └── chacha20.vr         — ChaCha20 스트림 암호 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Ed25519 서명 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — BLS12-381 페어링, 집계 및 임계값 서명 (Ring 1.5)
├── sig/
│   └── rsa.vr              — RSASSA-PKCS1-v1_5 및 RSA-PSS 검증 (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — RSA-OAEP 공개 키 암호화 (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — BLS12-381 위의 Halo2 + KZG10 (circuit, srs, prover, verifier, engine)
│   └── stark/              — STARK + FRI 투명 증명 (air, prover, verifier, engine)
├── x509/                   — X.509 DER 인증서, 확장, 체인/경로 검증,
│                             신뢰 저장소, SPKI, SCT, CRL/OCSP 클라이언트 및 검증기 (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) 및 TOTP (RFC 6238)
├── password_hash.vr        — PHC 모듈러 형식 (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — 암호학적 무작위 토큰 (URL 안전, 16진수, 숫자)
├── hpke/                   — 하이브리드 공개 키 암호화 (RFC 9180)
├── merkle.vr               — RFC 6962 이진 머클 트리 및 포함 증명
├── transparency_log.vr     — 추가 전용 투명성 로그, 체크포인트, 일관성 증명 (Ring 5.5)
├── provenance.vr           — DSSE 봉투, in-toto 명세서, SLSA Build L3 증명
├── tuf/                    — The Update Framework (클라이언트, 저장소, 역할 검증; Ring 5.5)
├── sigstore/               — 키리스 서명 검증 (Fulcio, Rekor, 체크포인트; Ring 5.5)
├── webauthn/               — FIDO2 / WebAuthn 등록 및 인증 절차
├── oidc.vr                 — OpenID Connect 검색, JWKS 캐시, 토큰 검증 (Ring 5.5)
├── spiffe/
│   ├── id.vr               — SPIFFE URI 파싱 (Ring 5)
│   ├── svid.vr             — X.509-SVID 및 JWT-SVID 타입 (Ring 5)
│   └── workload_api.vr     — SPIRE Workload API 클라이언트 (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — SecretStore 프로토콜 (Ring 5.5)
│   ├── aws.vr              — AWS Secrets Manager 클라이언트 (Ring 5.5)
│   ├── gcp.vr              — GCP Secret Manager 클라이언트 (Ring 5.5)
│   └── vault.vr            — HashiCorp Vault KV v2 클라이언트 (Ring 5.5)
├── aws_credentials.vr      — 공유 AWS IAM / STS 자격 증명 자료 (Ring 5)
├── permission.vr           — 런타임 권한 라우터 게이팅 (`PermissionScope`, `check_permission`)
├── labels.vr               — 런타임 분류 태그 (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Tofte-Talpin 리전 계산 모델
```

엄브렐러 `core.security`는 `Sha256`, `Sha1`, `Blake3`, `blake3`, `blake3_keyed`,
`blake3_derive_key`, `HmacSha256`, `hmac_sha256`, `hkdf_extract_sha256`,
`hkdf_expand_sha256`, `hkdf_sha256`, `HkdfError`, `constant_time_eq`, 및
`constant_time_compare`를 다시 내보냅니다.

## 보안 모듈 선택하기 {#choosing-a-security-module}

| 필요한 기능 | 모듈 | Ring | 전용 문서 |
| --- | --- | --- | --- |
| 인증 암호화 (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| 키 유도 및 비밀번호 해싱 (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| 디지털 서명 및 키 교환 (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| 양자 내성 KEM 및 서명 (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [양자 내성 암호](./pq) |
| 영지식 증명 (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [영지식 증명](./zk) |
| 토큰, MFA, WebAuthn, HPKE, 머클 및 공급망 (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [인증 프리미티브](./auth-primitives) |
| 워크로드 신원 (SPIFFE / SPIRE SVID) 및 클라우드 비밀 저장소 | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [비밀 정보](./secrets) |
| 런타임 권한 게이트, IFC 분류 태그 및 리전 수명 | `core.security.{permission, labels, regions}` | Ring 5 | [캐퍼빌리티](./capabilities) · [레이블](./labels) · [리전](./regions) |

## 빠른 시작 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## 문서 맵 {#documentation-map}

### 암호화 프리미티브 {#cryptographic-primitives}

- [**`kdf`**](/ko/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC 및 Argon2id
- [**`cipher`**](/ko/docs/stdlib/security/cipher) — AES-128 / AES-256 및 ChaCha20
- [**`aead`**](/ko/docs/stdlib/security/aead) — AES-GCM 및 ChaCha20-Poly1305
- [**`ecc`**](/ko/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF 및 BLS12-381
- [**`pq`**](/ko/docs/stdlib/security/pq) — ML-KEM, ML-DSA 및 SLH-DSA (SPHINCS+)
- [**`zk`**](/ko/docs/stdlib/security/zk) — Halo2 + KZG10 및 STARK + FRI

### 인증, 토큰 및 상위 수준 프리미티브 {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/ko/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE 및 머클 증명

### 이 모듈 아래의 바이트 프리미티브 {#below-this-module-byte-primitives}

- [**`core.hash`**](/ko/docs/stdlib/hash) — 보장 수준별로 묶인 다이제스트: 체크섬 / 고속 / 암호화 / 레거시
- [**`core.mac`**](/ko/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} 및 Poly1305
- [**`core.random`**](/ko/docs/stdlib/random) — 보안 CSPRNG vs 결정론적 PRNG
- [**`core.subtle`**](/ko/docs/stdlib/subtle) — 상수 시간 비교 및 volatile 제로화

### 신원, 비밀 정보 및 정책 {#identity-secrets-and-policy}

- [**`spiffe`**](/ko/docs/stdlib/security/spiffe) — 워크로드 신원 (SPIFFE / SPIRE)
- [**`secrets`**](/ko/docs/stdlib/security/secrets) — AWS, GCP 및 Vault 비밀 백엔드
- [**`capabilities`**](/ko/docs/stdlib/security/capabilities) — `core.security.permission`, 값 수준 캐퍼빌리티 및 컴파일러 어노테이션 경계
- [**`labels`**](/ko/docs/stdlib/security/labels) — 런타임 분류 태그 및 흐름 비교
- [**`regions`**](/ko/docs/stdlib/security/regions) — Tofte-Talpin 리전 계산 모델

## TLS 1.3 / QUIC 암호 스위트 지원 범위 {#tls-1-3-quic-cipher-suite-coverage}

QUIC이 협상하는 모든 TLS 1.3 암호 스위트는 Ring 1.5 프리미티브로부터 직접
구성됩니다:

| 암호 스위트 | 해시 | KDF | AEAD | 키 교환 |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/ko/docs/stdlib/hash) | [`hkdf_sha256`](/ko/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/ko/docs/stdlib/security/aead) | [`x25519`](/ko/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/ko/docs/stdlib/hash) | [`hkdf_sha384`](/ko/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/ko/docs/stdlib/security/aead) | [`x25519`](/ko/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/ko/docs/stdlib/hash) | [`hkdf_sha256`](/ko/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/ko/docs/stdlib/security/aead) | [`x25519`](/ko/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE 역시 `NamedGroup.Secp256r1`을 통해 협상됩니다. 양자 내성 하이브리드 `X25519MLKEM768`은 Ring 5 [`ml_kem`](/ko/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256`을 사용하여 수동으로 구성할 수 있으며, 아직 `core.net.tls13` 협상에는 연결되어 있지 않습니다.)*

## 위협 모델 및 경계 {#threat-model-and-boundaries}

- **종단점 침해.** 프로세스 내 암호화는 침해된 호스트나 프로세스 메모리 덤프로부터
  방어할 수 없습니다. 루트 키는 [`secrets`](/ko/docs/stdlib/security/secrets)를
  통해 외부 KMS/HSM 백엔드에 보관하십시오.
- **물리적 부채널.** 전력, 전자기파(EM) 및 결함 주입 공격은 소프트웨어 범위 밖입니다.
- **일회성 키와 논스.** Poly1305 키 또는 AEAD `(key, nonce)` 쌍을 절대 재사용하지 마십시오.
- **엔트로피 원천.** 암호학적 난수는 반드시
  [`core.random.secure`](/ko/docs/stdlib/random)에서 가져와야 하며,
  `core.random.deterministic`을 사용해서는 안 됩니다.

## 런타임 상태 {#runtime-status}

| 프리미티브 | 상태 | 비고 |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Partial | 순수 Verum; `Sha256.digest`는 인터프리터에서 FIPS 180-4 벡터와 일치합니다. 네이티브 AOT 실행은 고정 배열 표현 제한을 가지며 알고리즘별 별도 검증이 필요합니다. [`core.hash`](/ko/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)를 참조하십시오. |
| SHA-3 / SHAKE | Pure Verum | `Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`을 지원하는 순수 Verum Keccak-f[1600] 스펀지 (ML-KEM, ML-DSA, SLH-DSA와 공유). |
| SHA-1 (레거시) | Interpreter | 순수 Verum (`core.hash.legacy.sha1`); 레거시 프로토콜 상호운용 전용. |
| BLAKE3 | Interpreter | 순수 Verum (`core.hash.crypto.blake3`); 키 없는 모드, 키 지정 모드, KDF 및 XOF 모드. |
| HMAC-SHA-{1, 256, 384, 512} | Partial | 순수 Verum; `hmac_sha256`은 인터프리터에서 RFC 4231 벡터를 통과하며, 네이티브 AOT는 별도 검증이 필요합니다. [HMAC](/ko/docs/stdlib/mac#hmac)을 참조하십시오. |
| HKDF, PBKDF2, Argon2id | Partial / Pure Verum | `hkdf.vr`, `pbkdf2.vr`, `argon2.vr` 전반에 걸친 순수 Verum 구현 (RFC 9106 Argon2id + BLAKE2b); [`kdf`](/ko/docs/stdlib/security/kdf) 참조. |
| AES-128 / AES-256 (블록 암호) | Both tiers | 인터프리터와 AOT에서 FIPS 197 C.1 / C.3 벡터에 대해 검증된 순수 Verum 참조 구현. |
| AES-GCM | Interpreter | 12바이트 논스 경로가 인터프리터에서 검증됨. 네이티브 AOT는 현재 패킹된 바이트 배열 필드 로어링 제한에 걸립니다. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpreter | 인터프리터에서 검증된 순수 Verum RFC 8439 구현. 네이티브 AOT는 패킹 배열 로어링 제한을 공유합니다. |
| Ed25519 / P-256 / ECVRF / X25519 | Pure Verum + X25519 intrinsic | Ed25519, P-256 및 ECVRF는 `core/security/ecc/`의 순수 Verum 구현이며, X25519는 스칼라 곱셈을 `@intrinsic("verum.x25519.scalar_mult")`에 위임하고 인터프리터에서 RFC 7748 벡터를 재현합니다. |
| BLS12-381 | Pure Verum | 순수 Verum CIOS 몽고메리 산술, 타워 `F_{p^2} → F_{p^6} → F_{p^12}`, 최적 Ate 페어링, RFC 9380 SSWU hash-to-curve, 집계 및 Shamir 임계값 결합 (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Partial | 검증(`core/security/sig/rsa.vr`)은 부분 이중 계층 커버리지를 보유하며, OAEP 암호화는 `core/security/encrypt/rsa_oaep.vr`에 있습니다. |
| ML-KEM / ML-DSA / SLH-DSA | Pure Verum | `core/security/pq/` 아래의 FIPS 203, FIPS 204, FIPS 205 순수 Verum 구현. |
| Halo2 + KZG10 & STARK + FRI | Pure Verum | `core/security/zk/halo2/` 및 `core/security/zk/stark/` 아래의 순수 Verum 엔진. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Partial | `core/security/` 아래의 순수 Verum 모듈입니다. `x509` 하위 모듈(`ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store` 포함), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` 및 `provenance`의 인터프리터 적합성 스위트가 통과하며, `sigstore/rekor`, `webauthn/types` 및 `x509/validity_test`는 미검증 상태로 남아 있습니다. |
| Labels / JWT / 인증 프리미티브 | Partial | `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` 및 `regions`의 인터프리터 적합성 스위트가 통과하며, 네이티브 AOT 동등성은 별도 검증이 필요합니다. |

## 함께 보기 {#see-also}

- [보안 가이드](/ko/docs/guides/security) — 애플리케이션 보안 실무
- [CBGR 메모리 안전성](/ko/docs/language/cbgr) — 3계층 참조 모델
- [계약과 검증](/ko/docs/verification/contracts) — 정형 계약 어노테이션
- [`core.net`](/ko/docs/stdlib/net) — TLS 1.3, QUIC 및 HTTP/3 소비자
