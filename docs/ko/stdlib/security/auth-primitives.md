---
sidebar_position: 15
title: "인증 프리미티브 (Auth primitives)"
description: "JWT, COSE, TOTP/HOTP, 비밀번호 해싱(Argon2id 및 PBKDF2), 토큰 생성, HPKE 및 머클 트리"
status: partial
status_detail: "Ring 5 (domain) 및 Ring 5.5 (공급망 검증기). core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} 및 x509 하위 모듈 전반에서 인터프리터 적합성 스위트가 통과합니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/ko/docs/stdlib/security/auth-primitives"
---

# `core.security` 인증 프리미티브 {#core-security-auth-primitives}

**Ring 5 (`domain`) — 고수준 인증, 서명, 비밀번호 해싱 및 커밋먼트(commitment) 프리미티브**

저수준 암호화 위에 계층화된 고수준 인증 및 인가 프리미티브입니다. 모든 웹 서비스, 모바일 앱 및 2FA 흐름에서 이 중 하나를 사용하게 됩니다.

## 한눈에 보기 {#at-a-glance}

| 모듈 | 형식 | 주요 용도 |
| ------ | ------ | ----------- |
| `jwt` | JSON 기반 | API 베어러 토큰, OAuth/OIDC |
| `cose` | CBOR 기반 | WebAuthn 패스키, CWT, mDoc |
| `otp` | 숫자 문자열 | 2FA / 이메일 인증 코드 |
| `password_hash` | PHC 문자열 | 사용자 계정 비밀번호 저장 |
| `token` | 텍스트/바이트 | 세션 ID, CSRF 토큰, API 키 |
| `hpke` | 바이너리 봉투 | ECH, MLS, Privacy Pass |
| `merkle` | 해시 트리 | 투명성 로그, Sigstore, TUF |

## 빠른 시작 {#quick-start}

명시적 알고리즘 허용 목록(allow-listing)을 사용하여 컴팩트 HS256 JWT에 서명하고 검증합니다:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### 서명 {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### 검증 {#verify}

`VerifyOptions`는 다섯 개의 설정 필드(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`, `clock_skew_sec`)를 공개로 노출하는 동시에 편리한 생성자도 제공합니다. `VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)`로 생성하며(Unix 에포크 초를 `Int`로 전달), 필요에 따라 `.with_iss(...)`와 `.with_aud(...)`를 체이닝합니다:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

`verify_compact`를 호출하기 전에 검증 키를 선택하기 위해 `header.key_id()` 또는 `header.algorithm()`을 확인해야 할 때는 `decode_header_only(&token)`을 사용하십시오(검증되지 않은 헤더는 절대 신뢰하지 마십시오). 검증된 클레임에는 `parsed.claims()`를 통해 접근합니다. `MAX_JWT_TOKEN_BYTES`(64 KiB)를 초과하는 토큰은 파싱 전에 `JwtError.TokenTooLong`으로 거부됩니다.

### 지원 알고리즘 {#supported-algorithms}

| ID | 종류 | 키 |
| -- | ---- | -- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm`은 JOSE 배리언트(`RS256`..`ES512`, `None`)도 선언합니다. 현재 (`verify_compact`와 `decode_header_only`가 모두 사용하는) `parse_header`는 `"HS256"`, `"HS384"`, `"HS512"`, `"EdDSA"`, `"none"`을 인식하며(`"none"`은 `JwtError.AlgNone`으로, 인식되지 않은 `"RS256"`..`"ES512"` 헤더는 `JwtError.AlgorithmMismatch`로 거부), `sign_compact`는 `None`과 미구현 RSA/ECDSA 배리언트를 `JwtError.WrongKeyKind`로 거부합니다.

### 보안 원칙 {#security-posture}

- **`"alg":"none"`** 은 무조건 거부됩니다(`JwtError.AlgNone`).
- **알고리즘 혼동(Algorithm confusion)** 은 타입 지정 `JwtKey` 열거형에 의해 차단됩니다 — 비대칭 키가 기대되는 곳에 HMAC 비밀을 전달할 수 없습니다.
- 검증 시 **`allowed_algorithms`** 는 필수입니다 — 와일드카드 알고리즘 허용은 금지됩니다.
- **서명 비교**는 `constant_time_eq`를 통해 수행됩니다.
- **클레임 강제** — Unix 에포크 `now_unix: Int`를 기준으로 설정 가능한 `clock_skew_sec`를 적용한 `exp` / `nbf` 검사 및 선택적 `iss` / `aud` 동등성 검사를 수행합니다.

## `cose` — CBOR 객체 서명 (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

WebAuthn 패스키, CWT(CBOR Web Token, RFC 8392), mDoc 모바일 운전면허증(ISO 18013-5) 및 OAuth DPoP 바인딩 토큰의 기반이 되는 CBOR 기반 서명 봉투입니다. `CoseHeaders` 필드는 비공개이므로 `CoseHeaders.new(alg)`로 헤더를 생성하고 `.with_kid(kid_bytes)`로 선택적 키 ID를 붙이십시오.

### Sign1 (단일 서명자) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (단일 수신자 MAC) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### 와이어 레이아웃 {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

보호된 헤더(`{1: alg, [4: kid]}`)는 `core.encoding.cbor.encode_canonical`을 통해 직렬화되므로, CBOR 맵 키 삽입 순서와 무관하게 검증자와 서명자 모두 바이트 단위로 동일한 입력을 보게 됩니다.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### 생성 + 검증 {#generate-verify}

`totp`와 `totp_verify`는 Unix 에포크 초를 `UInt64`로 받습니다(`Instant.now()`가 아님). `step_sec == 0`이면 `OtpError.InvalidStep`을 반환하며, `totp_verify`는 음수 오차 윈도우나 `MAX_TOTP_WINDOW`(`100` 스텝)를 초과하는 윈도우를 거부합니다.

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32바이트 CSPRNG 공유 비밀 (>= MIN_SECRET_BYTES = 20으로 고정됨)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30초 스텝, 6자리 코드, HMAC-SHA-256 (SHA-1보다 권장됨)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // ±1 스텝 시계 오차 허용치로 검증 (상수 시간 비교)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### 등록용 QR {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP, 1Password는 QR 스캔을 통해 이 URI를 직접 소비합니다. `OtpHash.Sha1`은 `OtpHash.Sha256` 및 `OtpHash.Sha512`와 함께 레거시 인증기 호환성을 위해 제공됩니다.

## `password_hash` — PHC 모듈형 포맷 {#passwordhash-phc-modular-format}

`PasswordHasher` 프로토콜은 `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`와 `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`를 노출합니다. 각 PHC 문자열은 알고리즘 식별자, 검증된 매개변수, 솔트 및 태그를 포함하며, 검증은 상수 시간으로 태그를 비교합니다.

### Argon2id 지원 {#argon2id-support}

RFC 7693 BLAKE2b를 기반으로 한 순수 Verum RFC 9106 **Argon2id**(버전 `0x13`)는 `core.security.kdf.argon2`에 구현되어 있으며 `core.security.password_hash`에서 재내보냅니다(`Argon2idHasher`, `Argon2idProfile`, `Argon2idParams`, `params_from_profile`, `validate_params`, `ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). 선택적 비밀(pepper)과 연관 데이터를 사용하는 원시 키 파생에는 `core.security.kdf.argon2.derive_raw`를 호출하십시오.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive 기본값: 19,456 KiB, 2회 반복, 1개 레인, 16 B 솔트, 32 B 태그
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)`은 OWASP 하한선에 대해 프로파일 매개변수를 검증하고 16바이트 CSPRNG 솔트와 32바이트 태그를 사용하는 해셔를 생성합니다:

| 프로파일 | 메모리 (KiB) | 반복 횟수 | 병렬 처리(Lane) |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (또는 `Argon2idProfile.custom(memory_kib, iterations, parallelism)`)는 동일한 경계에 대해 검증됩니다: 메모리 `12_288..=4_194_304` KiB, 반복 `2..=2_147_483_647`회, 레인 `1..=64`개, 그리고 `memory_kib >= 8 * parallelism`. 범위를 벗어난 값은 `PasswordHashError.WeakParameters`를 반환합니다. `derive_raw` 및 전체 매개변수 상수는 [`core.security.kdf`](/ko/docs/stdlib/security/kdf)를 참고하십시오.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| 경계 | 제한 | 범위 초과 시 동작 |
| ----- | ----- | -------------------- |
| 반복 횟수 하한 | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| 반복 횟수 상한 | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (PHC `verify` 중에 적용되며, `hash` 중 상한 위반은 `pbkdf2_hmac_sha256`에서 `EncodingError`로 매핑됨) |
| 솔트 바이트 | `>= 8` (기본값 `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| 출력 바이트 | `>= 16` (기본값 `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher`와 `Pbkdf2Sha256Hasher`는 알고리즘을 조용히 다운그레이드하거나 전환하지 않습니다: 다른 알고리즘 식별자를 가진 PHC 문자열은 세그먼트 개수가 일치할 경우 `PasswordHashError.UnsupportedBackend`를 반환하고, `$`-세그먼트 개수가 다를 경우(Argon2id의 경우 `6`개 세그먼트, PBKDF2-SHA256의 경우 `5`개 세그먼트) `PasswordHashError.MalformedHash`를 반환합니다.

## `token` — 세션 / CSRF / 숫자 인증 토큰 {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// OWASP 기본값 — URL 안전 Base64, 256비트 엔트로피 (32바이트)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 소문자 16진수 토큰 (128비트 엔트로피 = 16바이트)
let api_key = generate_hex(16);

// 균등 분포 십진 인증 코드 (모듈로 편향 제거를 위해 기각 샘플링 사용)
let email_code = generate_numeric(6);

// 상수 시간 비교
let ok = compare_tokens(&incoming, &stored_in_db);
```

모든 생성자는 `core.random.secure`(CSPRNG)에서 난수를 추출합니다. `MIN_TOKEN_BYTES = 16`은 짧은 바이트 길이 요청을 최소 128비트의 엔트로피로 고정합니다. `generate_numeric(digits)`는 32비트 균등 추출에 대한 기각 샘플링을 사용하므로 모든 위치의 모든 십진 숫자가 모듈로 편향 없이 동일한 확률을 가집니다.

## `hpke` — 하이브리드 공개 키 암호화 (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

단일 스위트 구현 — 모든 배포 환경에서 지원하는 공통 HPKE 프로파일입니다:

| 역할 | ID | 값 |
| ---- | -- | --- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

ECH(Encrypted ClientHello, TLS 1.3), MLS 메시징, Privacy Pass 및 Oblivious DoH에서 사용됩니다.

### 송신자 {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 수신자 {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

시퀀스 번호는 단조 증가하며, RFC 9180 §5.2에 따라 래핑(wrap-around) 발생 시 치명적 오류로 처리됩니다. AEAD 열기(open) 실패 시 평문은 절대 노출되지 않습니다.

## `merkle` — 이진 머클 트리 (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

각 리프는 자신의 원본 바이트와 위치에 커밋합니다. 검증자는 인증된 루트와 트리 크기를 사용하여 포함 증명(inclusion proof)을 검사합니다.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

증명을 전송하려면 `proof.into_siblings()`를 호출하십시오. 결과에는 리프-투-루트 순서의 32바이트 SHA-256 형제 해시가 포함됩니다. `InclusionProof.from_siblings(siblings)`로 증명을 재구성하고 인증된 루트, 트리 크기, 리프 인덱스 및 원본 리프 바이트에 대해 검증하십시오. 형제가 추가되거나 누락되면 검증에 실패합니다.

추가 전용(append-only) 로그의 경우 `core.security.transparency_log.consistency_proof`가 과거 헤드를 포함한 두 접두사 크기 사이의 경로를 생성합니다. `verify_consistency`는 제공된 두 트리 헤드에 대해 해당 경로를 검사합니다. 잘못된 해시 길이, 비어 있지 않은 접두사에 대해 변경된 루트 및 추가 형제를 거부합니다. 신뢰하기 전에 예상 운영자 키로 각 헤드의 서명을 검증하십시오. [RFC 9162, 머클 일관성 증명](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### 도메인 분리 해싱 {#domain-separated-hashing}

```text
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

0x00 / 0x01 접두사 바이트는 리프와 내부 노드 간의 제2 역상 충돌(second-preimage collision)을 방지합니다(Halevi-Krawczyk 1997).

Rekor v1 항목의 경우 `core.security.sigstore.entry_id.RekorEntryId.parse`는 선택적 16자 16진수 트리 ID 접두사가 붙은 64자 16진수 리프 해시를 수락합니다. `decode_body` 메서드는 리프 해시가 일치할 때 디코딩된 바이트를 반환합니다. 포함 여부를 입증하려면 인증된 체크포인트에 대해 감사 경로를 검증하십시오.

### 홀수 리프 처리 {#odd-leaf-handling}

레벨의 항목 수가 홀수일 때 마지막 항목은 변경 없이 다음 레벨로 승격됩니다 — 이는 RFC 6962와 일치하며, 서로 다른 두 트리가 동일한 루트로 해싱될 수 있었던 비트코인 계열의 CVE-2012-2459 중복 충돌을 방지합니다.

## Sigstore 응답 {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response`는 Fulcio v2 응답이 담긴 바이트 슬라이스를 받습니다. 내장(embedded) 또는 분리(detached) SCT 배리언트 하나를 수락하고 각 PEM 인증서를 제공된 순서대로 DER로 반환합니다. 분리 배리언트는 디코딩된 `signedCertificateTimestamp` 바이트도 `scts_raw`에 반환합니다. 내장 타임스탬프는 인증서 안에 그대로 남습니다. 파서는 256 KiB 제한, UTF-8, 중복 JSON 키 및 각 배열 요소 내 PEM 블록의 레이블과 개수를 검사합니다. `P256PublicKey`는 `into_bytes()`를 통해 SEC 1 인코딩을 제공합니다. Fulcio 공개 키 및 소유 증명(proof-of-possession) 헬퍼는 호출자가 P-256 키 연산 실패를 전파할 수 있도록 `Result`를 반환합니다.

`core.security.sigstore.rekor.parse_log_entry_response`는 단일 Rekor v1 항목을 담은 바이트 리스트를 받습니다. 정확한 디코딩 본문에 대해 UUID를 확인하고 원본 Base64 본문과 서명된 항목 타임스탬프(SET)를 유지합니다. `hashedrekord 0.0.1`, `intoto 0.0.2` 및 `dsse 0.0.1`을 디코딩합니다. 기타 종류와 버전은 원본 JSON을 `EntryBody.Raw`에 보관합니다. 파싱된 다이제스트는 `algorithm()`과 `hex()`를 통해 알고리즘과 16진수 문자열을 제공합니다. `EntryBody`는 `PartialEq`를 구현하며, `Raw` 배리언트는 보존된 JSON을 구조적으로 비교합니다.

`core.security.sigstore.rekor.verify_inclusion_proof`는 증명의 샤드 로컬 인덱스에서 멤버십을 검사합니다. 항목에는 서명된 가상 로그 인덱스도 함께 담겨 있습니다. 결과를 서명된 로그 증거로 사용하려면 체크포인트와 SET를 인증하십시오.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`는 인증된 샤드 메타데이터로부터 Rekor 체크포인트를 생성합니다. 샤딩되지 않은 로그는 0에서 시작합니다. 1000에서 시작하는 샤드의 위치 2에 있는 증명은 인덱스 1002의 서명된 항목과 함께해야 합니다. 검증자는 동일한 로그, 트리 크기 및 루트를 요구하며, 서명된 항목 타임스탬프를 검증하고 머클 경로를 재계산합니다. 유효하지 않은 해시와 표현 불가능한 인덱스 범위는 `None`을 반환합니다.

`IdentityMatcher.matches(subject)`는 정확한 주체, 글로브(glob) 또는 도메인을 테스트합니다. 글로브의 `?`는 하나의 유니코드 스칼라와 일치합니다. 도메인은 HTTP 또는 HTTPS 주체 URI의 호스트나 이메일 주체의 도메인과 일치합니다. URL 사용자 정보, 경로, 쿼리 및 프래그먼트는 호스트를 제공하지 않습니다. Fulcio의 현재 OIDC 발급자 확장은 하나의 DER UTF8String을 인코딩합니다. 인증서가 레거시 발급자 확장도 함께 지닌 경우 두 텍스트는 반드시 일치해야 합니다.

`ExpectedIdentity.new(issuer, matcher)`와 `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`로 검증자 입력을 생성하십시오. `RekorClientConfig.new(base_url, public_key, log_id_hex)`는 호출자의 신뢰할 수 있는 메타데이터에서 P-256 키와 로그 식별자를 가져와 32바이트 식별자 인코딩을 검사합니다. 로그 ID와 SET는 기록된 정확한 바이트를 사용합니다.

파싱된 `X509Certificate`는 불변 슬라이스를 통해 원본 바이트를 노출합니다. `der_bytes()`는 전체 인증서를, `tbs_der_bytes()`는 발급자가 서명한 완전한 DER 인코딩 TBSCertificate를, `signature_bytes()`는 BIT STRING의 미사용 비트 수 뒤에 오는 서명 옥텟을 반환합니다. 각 슬라이스는 자신의 인증서를 대여합니다. 검증자는 인증서를 다시 인코딩하지 않고도 원본 바이트를 비교하거나 해싱할 수 있습니다.

`validate_chain`은 말단 엔티티(end-entity) 인증서를 먼저 받고, 그 뒤에 중간 인증서들과 선택적으로 신뢰 앵커(trust anchor)를 받습니다. 빈 경로이거나 신뢰할 수 있는 앵커만 포함된 경로는 `ChainError.EmptyChain`을 반환합니다. `TrustStore.contains`는 인코딩된 주체 이름과 공개 키를 비교합니다. 알 수 없는 발급자, 유효 기간 이전의 리프 인증서 및 만료된 리프 인증서는 서로 다른 오류를 생성합니다.

DNS 이름 제약은 인증서의 허용 및 제외된 `GeneralSubtrees` 필드를 사용합니다. 매칭은 ASCII 대소문자를 구분하지 않으며 레이블 경계를 준수합니다. 제외된 하위 트리는 그 하위 항목도 제외합니다. Ed25519 인증서 서명은 외부 라이브러리나 별도의 호스트 인트린직 없이 `core.security.ecc.ed25519`의 순수 Verum RFC 8032 구현(엄격한 정식 인코딩 및 소차수(small-order) 검사를 갖춘 ref10 스타일 $\text{GF}(2^{255} - 19)$ 산술)을 통해 직접 검증됩니다.

## 더 읽을거리 {#further-reading}

- [`hash`](/ko/docs/stdlib/hash) — 기반이 되는 SHA / CRC / 비암호화 지문 프리미티브.
- [`ecc`](/ko/docs/stdlib/security/ecc) — 이 프리미티브들이 구축되는 Ed25519 / X25519 / P-256 곡선.
- [encoding/cbor](/ko/docs/stdlib/encoding) + [encoding/jcs](/ko/docs/stdlib/encoding) — COSE + JCS 서명 JSON이 실행되는 직렬화 계층.
