---
sidebar_position: 2
title: "보안 (security)"
description: "보안 표준 라이브러리 — 암호화 프리미티브, 런타임 분류 태그, 워크로드 신원, 시크릿 및 리전을 다룹니다."
status: partial
status_detail: "암호화 프리미티브(Argon2id 포함 KDF, 암호, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn(타입, COSE 키, 인증자 데이터, 증명, 등록 및 종단간 Ed25519 인증), 보안 레이블, 역량(capability), 시크릿, 리전, SPIFFE, X.509, TUF, Sigstore 및 상수 시간/제로화(zeroize) 유틸리티는 core-tests/security/* 전반에서 partial 인터프리터 커버리지를 보유합니다. 실제 외부 KMS/OIDC 엔드포인트와 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/ko/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security`는 암호화 구성 요소, 자격 증명, PKI, 공급망 검증,
워크로드 신원, 시크릿 저장소, 런타임 분류 태그 및 리전 기반 격리를
다룹니다:

- **암호화 구성 요소** — KDF(`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), 대칭 암호(`cipher`:
  AES, ChaCha20), AEAD(`aead`: AES-GCM, ChaCha20-Poly1305), 타원 곡선
  암호(`ecc`: Ed25519, X25519, P-256, ECVRF, BLS12-381 페어링), RSA 서명 및
  암호화(`sig`, `encrypt`), 양자 내성 암호(`pq`: ML-KEM, ML-DSA, SPHINCS+),
  HPKE(`hpke`: RFC 9180), 영지식 증명 시스템(`zk`: Halo2 + KZG10,
  STARK + FRI).
- **고수준 인증 및 자격 증명 프리미티브** — JWT(`jwt`, RFC 7519/7515),
  COSE(`cose`, RFC 9052), TOTP/HOTP(`otp`, RFC 4226/6238), PHC 모듈러 형식의 비밀번호 해싱(`password_hash`),
  세션/CSRF/OTP 토큰(`token`), WebAuthn/FIDO2(`webauthn`), OIDC(`oidc`) 및 AWS 자격 증명(`aws_credentials`).
- **무결성, PKI 및 출처 증명(provenance)** — 머클 트리(`merkle`, RFC 6962),
  투명성 로그(`transparency_log`), SLSA/DSSE/in-toto 출처 증명(`provenance`), TUF(`tuf`), Sigstore(`sigstore`),
  X.509(`x509`) 및 RFC 6125 서버 신원 검증.
- **런타임 분류 태그** (`labels`) 및 명시적 흐름 비교.
- **워크로드 신원** (`spiffe` — SPIFFE / SPIRE).
- **시크릿 저장소** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **리전 기반 격리** (`regions`) 및 런타임 기능(capability) 게이팅(`permission`).

## 빠른 시작 {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## 보안 하위 모듈 선택하기 {#choosing-a-security-submodule}

| 목적 | 하위 모듈 | 가이드 |
|---|---|---|
| 키 파생 또는 비밀번호 해싱 | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| 인증된 암호화 (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| 전자 서명 및 키 교환 | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| 웹 / API 토큰 및 인증 | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| 클라우드 시크릿 및 워크로드 신원 | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, 머클 로그, 공급망 | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | 아래에서 다룸 |
| 런타임 레이블, 리전, 권한 | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| 상수 시간 비교 및 제로화 | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="해시, MAC, 난수 생성 및 상수 시간 프리미티브는 Ring 1.5에 있습니다"}
바이트 수준의 다이제스트, MAC, 엔트로피 및 상수 시간/제로화(zeroization)
프리미티브는 `core.security` 아래에 위치하지 **않습니다**. 하위
계층(`core.collections`, `core.encoding`, `core.storage`)이 보안 스택에
의존하지 않고도 사용할 수 있도록 그 아래인 Ring 1.5에 위치합니다:

- [`core.hash`](/ko/docs/stdlib/hash) — 체크섬, 고속 비암호화 해시, SHA-2 / SHA-3 / BLAKE3, 레거시 SHA-1
- [`core.mac`](/ko/docs/stdlib/mac) — HMAC-SHA-2 및 Poly1305
- [`core.random`](/ko/docs/stdlib/random) — 보안 CSPRNG(`core.random.secure`) 및 결정론적 PRNG(`core.random.deterministic`)
- [`core.subtle`](/ko/docs/stdlib/subtle) — 상수 시간 비교 및 휘발성(volatile) 메모리 제로화

`core.security`는 편의를 위해 자주 쓰이는 일부 타입(`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`)을 재내보내기하지만, 이들의 정규 위치는
위의 Ring 1.5 모듈입니다.
:::

전체 구조와 아키텍처 맥락을 보려면
**[보안 개요](/ko/docs/stdlib/security/overview)**부터 시작하십시오.

## 인증서 신원, 경로 및 폐기 {#certificate-identity-paths-and-revocation}

`parse_certificate`는 인증서의 바이트, 서명된 TBSCertificate 및 서명을
유지합니다. `X509Certificate`를 복제하면 불변 파싱 결과를 공유합니다.
`verify_server_identity`는 DNS 이름을 DNS 주체 대체 이름(SAN)과 대조하고,
IP 리터럴을 IP 항목과 대조합니다. IP 주소를 포함한 DNS 항목은 IP 참조를
충족할 수 없습니다.

`build_paths`는 제공된 신뢰 저장소(trust store)의 앵커로 끝나는 후보 체인을
반환합니다. 호출자는 선택된 체인을 검증해야 합니다. `build_ocsp_request`는
리프 일련번호와 발급자의 인코딩된 주체 이름 및 공개 키 비트 문자열의 해시를
인코딩합니다. OCSP 및 CRL 응답 파서는 현재 오류를 반환합니다. 따라서 엄격
실패(hard-fail) 폐기 확인은 가져온 응답으로부터 유효 상태를 확립할 수
없습니다. 손상된(poisoned) CRL 캐시 락은 `CrlOperationError.CachePoisoned`를
반환합니다.

WebAuthn packed 및 FIDO U2F 증명은 형식에 지정된 대로 자격 증명 또는 리프
증명 인증서를 사용하여 서명을 검증합니다. 호출자는 구성된 신뢰 루트를
기준으로 증명 인증서 체인을 검사합니다. Apple 증명은 인증서 논스(nonce) 및
자격 증명 키 바인딩이 지원되지 않으므로 `WebAuthnError.InvalidAttestation`을
반환합니다.

`core.security.x509.SpkiRsaPublicKey`는 SubjectPublicKeyInfo에서 디코딩된
RSA 구성 요소를 나타냅니다. 서명 검증기는 별도의
`core.security.sig.rsa.RsaPublicKey` 타입을 받습니다.

## X.509 객체 식별자 {#x-509-object-identifiers}

`core.security.x509.oid.Oid`는 순서가 있는 `UInt32` 아크(arc) 값 시퀀스를
저장합니다. `Oid.from`은 제공된 슬라이스를 복사합니다. `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display`, `Debug`를 구현하며, 동등성 비교는
전체 시퀀스를 비교하고 `Hash`는 시퀀스 길이와 각 아크를 포함한 표준
`List` 해시를 사용합니다. 별도로 할당되었더라도 아크가 동일한 식별자는
같다고 비교되며 해셔에 동일한 값을 전달합니다. 제네릭 함수는 이러한
프로토콜을 요구할 수 있습니다.

## 출처 증명 값 동등성 {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` 및
`SlsaProvenance`는 `PartialEq`를 구현합니다. 이들은 어노테이션과 빌드
매개변수에 대해 JSON 값 동등성을 사용합니다.

## TUF 역할 서명 {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures`는 `RoleDef` 및 신뢰할 수
있는 키 맵을 기준으로 봉투(envelope)의 `signed` 멤버의 정규 바이트를
검사합니다. 검증에 성공한 각 인가 키 식별자는 한 번씩만 집계됩니다. 반복된
서명이나 역할에 속하지 않는 키는 횟수를 증가시키지 않습니다.
`RoleDef.new(keyids, threshold)`는 임계값이 1 미만이면 `Maybe.None`을
반환합니다. 역할이 임계값에 미달하면 `InsufficientSignatures`가 검증된
횟수와 필요한 임계값을 보고합니다.

Verum TUF 프로파일은 RFC 8785 JSON 정규화 스키마(JCS)를 사용합니다.
`verify_one_signature`는 네 가지 순수 Verum 서명 스킴을 지원합니다:

- `ed25519` — `core.security.ecc.ed25519.Ed25519`를 통한 32바이트 공개
  키(16진수 또는 PEM `PUBLIC KEY` SubjectPublicKeyInfo)와 64바이트 16진수 서명.
- `ecdsa-sha2-nistp256` — `core.security.ecc.p256.P256`를 통한 P-256 공개
  키(16진수 또는 PEM `PUBLIC KEY` SubjectPublicKeyInfo)와 16진수 DER 서명.
- `rsassa-pkcs1v15-sha256` 및 `rsassa-pss-sha256` — 최소 2048비트 모듈러스를
  가진 RSA PEM `PUBLIC KEY`(SubjectPublicKeyInfo)와 16진수 서명(PSS는
  MGF1에 SHA-256을, 솔트는 32바이트를 사용).

인식할 수 없는 스킴 이름은 `UnsupportedScheme`을 반환하고, 키 타입과 스킴
쌍이 일치하지 않으면 `MalformedKey`를 반환합니다.

저수준 `core.security.sig.rsa` 함수는 SHA-256, SHA-384 또는 SHA-512를
사용하여 PKCS#1 v1.5 및 PSS를 검증합니다. `verify_pkcs1_v15` 및
`verify_pss`는 메시지 바이트를 받습니다. 대응하는 `_prehashed` 함수들은
선택한 해시의 정확한 길이와 일치하는 다이제스트를 받습니다. 두 PSS 함수
모두 명시적 솔트 길이를 인자로 받습니다.
[역할 검증](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
및 [RSA 검증](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr)을 참조하십시오.

## 로컬 TUF 저장소 {#local-tuf-repositories}

`TufKey`는 `PartialEq`를 통해 키 타입, 스킴 및 JSON 키 자료를 비교합니다.

`core.security.tuf.repository.LocalRepository`는 `core.io.file.read_async`를
통해 메타데이터와 타겟을 읽습니다. 루트 버전 2를 요청하면 두 스냅샷 모드
모두에서 `metadata/2.root.json`을 읽습니다. 타임스탬프는 항상
`metadata/timestamp.json`을 사용합니다. 일관된 스냅샷(consistent-snapshot)
모드에서는 요청된 버전이 스냅샷, 타겟 및 위임 메타데이터 이름의 접두사로도
붙습니다. `compose_metadata_url`은 HTTP 저장소에 대해 동일한 명명 규칙을
따릅니다. 두 전송 계층 모두 요청된 역할 또는 타겟에 대한 크기 제한을
적용합니다.

운영 체제의 `NotFound` 오류는 메타데이터의 경우 `RepoError.NotFound`로,
타겟의 경우 `RepoError.TargetNotFound`로 변환됩니다. 다른 파일 오류는
`RepoError.IoFailure`로 유지되며, 권한 및 경로 해석 실패는 누락된 콘텐츠로
보고되지 않습니다. 메서드들은 파일시스템 컨텍스트를 필요로 하지 않습니다.

콘텐츠 고정(content-pinned) `root.json` 봉투를 `parse_root_public`에 전달한
다음, 결과 루트를 `trusted_state_new`에 전달하십시오.
`rotate_root(&mut state, bytes)`는 이전 루트 역할과 제안된 루트 역할 아래에서
서명된 페이로드를 검증한 후 정확히 다음 루트 버전을 수락합니다. 실패하면
`state.root_version()`은 계속 이전 버전을 반환합니다.

`update(&mut state, &repository).await`는 타임스탬프, 스냅샷 및 최상위
타겟 메타데이터를 인증합니다. `download_target(&state, &repository, &path)`는
필요에 따라 일치하는 위임(delegation)을 가져옵니다. 각 부모는 자식에 대해
인가된 키, 서명 임계값 및 경로 제한을 제공합니다. 경로는 서명된 글로브(glob)
또는 UTF-8 바이트의 SHA-256 접두사와 일치할 수 있습니다. 클라이언트는
바이트를 반환하기 전에 다운로드한 타겟의 길이와 선언된 해시를 검사합니다.

오프라인 조회의 경우 `cache_delegated_targets`는 신뢰할 수 있는 스냅샷과
지정된 부모를 기준으로 서명된 위임 봉투를 검증합니다. `lookup_target`은 이미
상태에 존재하는 검증된 메타데이터를 사용합니다. 저장소 구현체는 누락된
메타데이터 리비전에 대해 `RepoError.NotFound { role, version }`를 반환할 수
있습니다.

일관된 스냅샷의 경우 `LocalRepository.fetch_target`과 `compose_target_url`
모두 제공된 해시를 타겟의 기본 이름(basename) 앞에 붙입니다. 예를 들어,
논리 경로 `bin/café`는 `bin/<hash>.café`가 됩니다. 일관된 스냅샷이
비활성화되었거나 제공된 해시가 없으면 경로는 `bin/café`로 유지됩니다.

`repo_cache_insert`는 바이트 리스트와 삽입 시각을 저장합니다.
`repo_cache_lookup`은 만료 초를 포함하여 항목이 TTL 내에 있는 동안 독립적인
복사본을 반환합니다. 만료 후, 삽입 타임스탬프 이전, 또는 손상된 락에서
읽으면 `Maybe.None`을 반환합니다. 손상된 캐시를 복구하는 첫 번째 쓰기 작업은
캐시 내용을 새 항목으로 교체합니다.

소스: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr)(저장소, URL 구성 및 `RepoCache`) 및 [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr)(`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets`, `lookup_target`; `parse_root_public`, `rotate_root`, `cache_delegated_targets`는 `core.security.tuf.client`에서 직접 마운트).

## 자격 증명, OIDC 및 투명성 로그 {#credentials-oidc-transparency-log}

세 개의 상위 계층 보안 모듈이 `core.storage`, `core.cog`, `core.security` 전반에 걸쳐 자격 증명, 연합 신원 검증 및 추가 전용(append-only) 감사 가능성을 공유합니다:

| 모듈 | 역할 | 주요 공개 API |
|---|---|---|
| `core.security.aws_credentials` | `core.security.secrets.aws`와 `core.storage.s3.signing`이 공유하는 AWS IAM / STS 자격 증명 자료의 단일 권위 모듈 (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug`는 항상 `AwsCredentials([redacted])`를 출력 |
| `core.security.oidc` | OpenID Connect 디스커버리(`/.well-known/openid-configuration`), TTL 캐시 기반 JWKS 조회 및 RFC 8725 JWT 검증 (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Ed25519 `SignedTreeHead` 커밋먼트 및 일관성 증명을 갖춘 RFC 6962 / RFC 9162 타일 주소 지정 추가 전용 투명성 로그 (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Rekor v2, Fulcio CSR 인증서, DSSE 번들 및 OIDC 신원 바인딩 전반의 키리스(keyless) 코드 서명 및 검증 | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | COSE_Key(Ed25519, EC2, RSA) 및 증명(attestation) 검사를 지원하는 서버 측 WebAuthn Level 3 / FIDO2 CTAP2 신뢰 당사자(relying-party) 등록 및 인증 절차 | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Secrets Manager와 S3 SigV4가 공유하는 마스킹된(redacted) AWS 자격 증명 컨테이너.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // 신뢰할 수 있는 배포(trusted publishing)를 위한 OIDC 검증기 옵션 (발급자 + 대상 정확 일치;
    // OidcAudience는 Single(Text) 및 OneOf(Set<Text>)를 제공합니다).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // X.509 OID 값 동등성 및 해싱.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## 빠른 링크 {#quick-links}

### 기초 프리미티브 (Ring 1.5 — `core.security` 외부) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/ko/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128비트), 레거시 SHA-1
- [`core.mac`](/ko/docs/stdlib/mac) — HMAC-SHA-2 제품군 및 Poly1305
- [`core.random`](/ko/docs/stdlib/random) — OS CSPRNG (`core.random.secure`) 및
  결정론적 PRNG (`core.random.deterministic`)
- [`core.subtle`](/ko/docs/stdlib/subtle) — 상수 시간 비교
  (`constant_time`) 및 휘발성 메모리 제로화 (`zeroize`)

### `core.security`의 암호화 구성 요소 {#cryptographic-constructions-in-core-security}

- [`kdf`](/ko/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) 및 `argon2` (OWASP 2024 프로파일과 PHC 포맷을 지원하는 RFC 9106 Argon2id)
- [`cipher`](/ko/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/ko/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/ko/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), BLS12-381 페어링 + 임계값 서명
- [`pq`](/ko/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ 양자 내성 암호
- [`zk`](/ko/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (양자 내성 안전)
- `hpke` — RFC 9180 하이브리드 공개 키 암호화 (Base 모드:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — ECH, MLS,
  Privacy Pass의 기반 프리미티브
- `sig` / `encrypt` — 레거시 상호운용성을 위한 RSA PKCS#1 v1.5 / PSS 서명
  검증 및 RSA-OAEP 암호화

### 토큰 / 자격 증명 프리미티브 {#token-credential-primitives}

- `jwt` — HS256/384/512 및 EdDSA를 지원하는 JSON Web Tokens (RFC 7519 + 7515);
  `alg:none` 거부, 타입 지정 `JwtKey`로 알고리즘 혼동 차단, 상수 시간 서명 비교
- `cose` — CBOR 객체 서명 및 암호화 (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — WebAuthn 패스키, CWT, mDoc의
  기반 형식
- `webauthn` — FIDO2 / WebAuthn Level 2 신뢰 당사자(relying-party) 검증
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`); COSE 키 디코딩, CBOR 증명 파싱,
  `rpIdHash`/UP/UV/signCount 검증 및 Ed25519/ECDSA/RSA 어설션 검증 지원
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); 기각 샘플링(rejection-sampled)
  균등 분포, ±window 드리프트 방지 검증, `otpauth://` 프로비저닝 URI
- `password_hash` — PBKDF2-HMAC-SHA256 백엔드를 사용하는 PHC 모듈러 형식;
  10만 회 반복 하한선, 상수 시간 검증
- `token` — 128비트 엔트로피 하한선을 가진 CSPRNG 기반 세션/CSRF/OTP 토큰
  (URL 안전 base64, hex, 숫자)
- `merkle` — RFC 6962 CT 스타일 머클 트리; 홀수 리프 승격(CVE-2012-2459 안전)을
  포함한 포함 증명

`password_hash`, `otp` 및 `token`은 운영 체제 CSPRNG가 뒷받침하는
`core.random.secure`(`fill_secure` / `fill_secure_array`)를 통해 새로운 솔트,
시크릿 및 무작위 바이트를 조달합니다.

### 신원, 시크릿, 정책 {#identity-secrets-policy}

- [`spiffe`](/ko/docs/stdlib/security/spiffe) — 워크로드 신원
- [`secrets`](/ko/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/ko/docs/stdlib/security/labels) — 런타임 태그 및 흐름 비교
- [`regions`](/ko/docs/stdlib/security/regions) — 리전 기반 격리
- [`capabilities`](/ko/docs/stdlib/security/capabilities) — 기능(capability) 제한 및 어노테이션 한계

## 시작하기 {#where-to-start}

- **암호화가 처음이신가요?** 아키텍처 맥락과 위협 모델을 파악하기 위해 먼저
  [개요](/ko/docs/stdlib/security/overview)를 읽은 다음, 필요한 프리미티브의
  빠른 시작 가이드를 따르십시오.
- **TLS / QUIC를 구축하시나요?**
  [`aead`](/ko/docs/stdlib/security/aead),
  [`kdf`](/ko/docs/stdlib/security/kdf),
  [`ecc`](/ko/docs/stdlib/security/ecc) 및
  [`pq`](/ko/docs/stdlib/security/pq)를 사용하게 됩니다. 대부분의 TLS 작업은
  이들을 기반 프리미티브로 사용하는 [`core.net.tls`](/ko/docs/stdlib/net)
  내부에서 이루어집니다.
- **PII / 규제 대상 데이터를 다루시나요?**
  [`labels`](/ko/docs/stdlib/security/labels)는 런타임 태그와 그 한계를
  설명합니다. 애플리케이션은 로그, 응답 및 기타 출력 경계에서 자체 정책을
  강제해야 합니다.
- **Kubernetes에서 실행하시나요?**
  [`spiffe`](/ko/docs/stdlib/security/spiffe)는 SPIRE를 통해 워크로드 신원을
  제공하며, [`secrets`](/ko/docs/stdlib/security/secrets)는 Vault / 클라우드
  시크릿을 제공합니다.

## 관련 가이드 {#related-guides}

- [보안 실무자 가이드](/ko/docs/guides/security) — Verum이 구조적으로 방지하는
  것과 프로그래머의 규율이 필요한 영역을 다룹니다.
