---
title: "인증 프리미티브 (Auth primitives)"
description: "JWT, COSE, TOTP/HOTP, 비밀번호 해싱, 토큰 생성, 머클 트리"
locale: "ko"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/ko/docs/stdlib/security/auth-primitives"
---

# `core.security` 인증 프리미티브 {#core-security-auth-primitives}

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### 서명 {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### 검증 {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### 지원 알고리즘 {#supported-algorithms}

| ID | 종류 | 키 |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### 보안 태세 {#security-posture}

- **`"alg":"none"`**은 무조건 거부됩니다(CVE-2015-2951 우회를 다시 활성화할 수 없음).
- **알고리즘 혼동(Algorithm confusion)**은 타입 지정 `JwtKey` 열거형에 의해 차단됩니다 — 비대칭 키가 예상되는 곳에 HMAC 시크릿을 전달할 수 없습니다.
- **`allowed_algorithms`**는 검증 시 필수입니다 — "토큰이 주장하는 알고리즘을 무엇이든 수락하는" 와일드카드 방식은 허용되지 않습니다.
- **서명 비교**는 `constant_time_eq`를 통해 수행됩니다.
- **클레임 강제** — 설정 가능한 클록 스큐(clock skew)를 포함한 `exp` / `nbf` 검사, 선택적 `iss` / `aud` 동등성 검사.

## `cose` — CBOR 객체 서명 (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

WebAuthn 패스키, CWT(CBOR Web Token, RFC 8392), mDoc 모바일 운전면허증(ISO 18013-5) 및 OAuth DPoP 바인딩 토큰의 기반이 되는 CBOR 기반 서명 봉투입니다.

### Sign1 (단일 서명자) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// 피어 측에서 검증.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (단일 수신자 MAC) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### 와이어 레이아웃 {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

보호된 헤더(`{1: alg, [4: kid]}`)는 `cbor.encode_canonical`을 통해 직렬화되므로, CBOR 맵 키 삽입 순서와 무관하게 검증자와 서명자가 바이트 단위로 동일한 입력을 보게 됩니다.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### 생성 및 검증 {#generate-verify}

```verum
// 32바이트 공유 시크릿.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// 고전적인 30초 간격, 6자리 코드, SHA-256 (SHA-1보다 권장됨).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// ±1 스텝 클록 드리프트 허용 오차로 검증.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

검증은 `constant_time_eq`를 사용하므로, 잘못된 코드의 처리 시간이 올바른 코드의 처리 시간과 구별되지 않습니다.

### 등록용 QR {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password는 QR 코드 스캔을 통해 이 URI를 직접 인식합니다.

### 자릿수 균등 분포 {#digit-uniformity}

`generate_numeric(digits)`는 모듈로 편향(modulo-bias)을 제거하기 위해 32비트 균등 추출에 대해 기각 샘플링(rejection sampling)을 사용하므로, 10의 거듭제곱이 아닌 알파벳에서도 모든 위치의 모든 숫자가 동일한 확률로 선택됩니다.

## `password_hash` — PHC 모듈러 형식 {#passwordhash-phc-modular-format}

`PasswordHasher` 프로토콜은 `hash`와 `verify`를 노출합니다. 구현체는 명시적으로 선택하십시오. PHC 문자열은 알고리즘 식별자, 매개변수, 솔트 및 태그를 저장합니다.

### Argon2id 지원 {#argon2id-support}

**Verum은 Argon2id 해시를 생성하거나 검증할 수 없습니다.** 라이브러리는 `Argon2idHasher`를 노출하고 그 구성을 검증합니다. 파생 함수는 유효한 입력에 대해 `PasswordHashError.UnsupportedBackend`를 반환합니다. 따라서 해셔를 생성하거나 프로파일을 검증하는 것만으로는 파생 알고리즘의 사용 가능 여부를 알 수 없습니다. 이 오류는 사용 불가능한 연산으로 취급하십시오. 비밀번호 불일치의 경우에는 `Result.Ok(false)`가 반환됩니다.

`Argon2idHasher.from_profile`은 다음 매개변수를 검증합니다.

| 프로파일 | 메모리 (KiB) | 반복 횟수 | 병렬도 |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

`Custom` 프로파일은 `memory_kib`, `iterations` 및 `parallelism`을 받습니다. 검증기는 12,288~4,194,304 KiB의 메모리, 2~2,147,483,647회의 반복 횟수, 1~64개의 레인을 허용합니다. 또한 메모리는 레인당 최소 8 KiB 이상이어야 합니다. 범위를 벗어난 값은 `PasswordHashError.WeakParameters`를 생성합니다. 잘못된 형식의 PHC 문자열은 파생이 실행되기 전 파싱 단계에서 실패할 수 있습니다.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| 경계 | 하한/상한 | 기준 미달/초과 시 동작 |
| ----- | ----- | ------------ |
| 반복 횟수 | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| 솔트 바이트 | 8 | `WeakParameters` |
| 출력 바이트 | 16 | `WeakParameters` |
| 반복 횟수 상한 | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

`Pbkdf2Sha256Hasher`를 명시적으로 선택하면 PBKDF2 구현을 사용합니다. Argon2id 연산은 오류가 발생하더라도 절대 다른 알고리즘으로 전환하지 않습니다.

하한 기준에 미달하는 모든 구성은 해시 시점에 거부되며, 조용한 폴백(silent fallback)은 없습니다. PHC 문자열 자체가 모든 매개변수를 포함하고 있으므로 검증 시 해셔가 어떤 매개변수로 구성되었는지에 대한 부채널 정보가 필요하지 않습니다.

## `token` — 세션 / CSRF / OTP 토큰 {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// OWASP 기본값 — URL 안전 base64, 256비트 엔트로피.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 16진수는 로그에서 다루기 더 편리합니다.
let api_key = token.generate_hex(16);

// 선행 바이트 일치 여부와 무관한 시간 내에 수행되는 검증 확인.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

모든 생성자는 `fill_secure`(CSPRNG)를 거치며, 약한 PRNG 폴백은 없습니다. `MIN_TOKEN_BYTES = 16`은 실수로 짧은 토큰을 요청하더라도 최소 128비트 엔트로피로 보정합니다.

## `hpke` — 하이브리드 공개 키 암호화 (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

단일 스위트 구현 — 모든 배포 환경이 지원하는 공통 HPKE 프로파일입니다:

| 역할 | ID | 값 |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

ECH(Encrypted ClientHello, TLS 1.3), MLS 메시징, Privacy Pass, Oblivious DoH에서 사용됩니다.

### 송신자 {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 수신자 {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

시퀀스 번호는 단조 증가하며, RFC 9180 §5.2에 따라 래핑(wrap-around) 발생 시 치명적 오류로 처리됩니다. AEAD 개봉에 실패한 경우 평문은 절대 노출되지 않습니다.

## `merkle` — 이진 머클 트리 (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

각 리프는 원본 바이트와 위치에 대해 커밋(commit)합니다. 검증자는 인증된 루트와 트리 크기를 사용하여 포함 증명(inclusion proof)을 검사합니다.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

증명을 전송하려면 `proof.into_siblings()`를 호출하십시오. 결과에는 리프에서 루트 순서로 정렬된 32바이트 SHA-256 형제 해시들이 담깁니다. `InclusionProof.from_siblings(siblings)`로 증명을 재구성하고, 인증된 루트, 트리 크기, 리프 인덱스 및 원본 리프 바이트를 기준으로 검증하십시오. 형제 해시가 추가되거나 누락되면 검증에 실패합니다.

추가 전용 로그의 경우 `core.security.transparency_log.consistency_proof`가 과거의 헤드를 포함하여 두 접두사 크기 사이의 경로를 생성합니다. `verify_consistency`는 제공된 두 트리 헤드에 대해 해당 경로를 검사합니다. 잘못된 해시 길이, 비어 있지 않은 접두사에 대해 변경된 루트 및 추가 형제 해시를 거부합니다. 결과를 신뢰하기 전에 각 헤드의 서명을 예상 운영자 키로 검증하십시오. [RFC 9162, 머클 일관성 증명](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### 도메인 분리 해싱 {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

0x00 / 0x01 접두사 바이트는 리프와 내부 노드 간의 제2 역상(second-preimage) 충돌을 방지합니다(Halevi-Krawczyk 1997).

Rekor v1 항목의 경우 `core.security.sigstore.entry_id.RekorEntryId.parse`는 선택적인 16자 16진수 트리 ID 접두사가 붙은 64자 16진수 리프 해시를 허용합니다. `decode_body` 메서드는 리프 해시가 일치할 때 디코딩된 바이트를 반환합니다. 포함 여부를 입증하려면 인증된 체크포인트를 기준으로 감사 경로(audit path)를 검증하십시오.

### 홀수 리프 처리 {#odd-leaf-handling}

레벨의 항목 수가 홀수일 때 마지막 항목은 변경 없이 다음 레벨로 승격됩니다. 이는 RFC 6962와 일치하며, 서로 다른 두 트리가 동일한 루트로 해싱될 수 있었던 비트코인 계열의 CVE-2012-2459 중복 충돌을 방지합니다.

## Sigstore 응답 {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response`는 Fulcio v2 응답이 담긴 바이트 슬라이스를 받습니다. 내장(embedded) 또는 분리(detached) SCT 배리언트 중 하나를 수락하고 각 PEM 인증서를 제공된 순서대로 DER 형식으로 반환합니다. 분리 배리언트는 디코딩된 `signedCertificateTimestamp` 바이트도 `scts_raw`로 반환합니다. 내장 타임스탬프는 인증서 내부에 유지됩니다. 파서는 256 KiB 제한, UTF-8, 중복 JSON 키 및 각 배열 요소 내 PEM 블록의 레이블과 개수를 검사합니다. `P256PublicKey`는 `into_bytes()`를 통해 SEC 1 인코딩을 제공합니다. Fulcio 공개 키 및 소유 증명(proof-of-possession) 헬퍼는 호출자가 P-256 키 연산 실패를 전파할 수 있도록 `Result`를 반환합니다.

`core.security.sigstore.rekor.parse_log_entry_response`는 단일 Rekor v1 항목이 담긴 바이트 리스트를 받습니다. 정확히 디코딩된 본문과 대조하여 UUID를 확인하고 원본 Base64 본문 및 서명된 항목 타임스탬프(SET)를 유지합니다. hashedrekord 0.0.1, intoto 0.0.2 및 dsse 0.0.1을 디코딩합니다. 기타 종류 및 버전은 원본 JSON을 `EntryBody.Raw`에 보관합니다. 파싱된 다이제스트는 `algorithm()`과 `hex()`를 통해 알고리즘과 16진수 문자열을 제공합니다. `EntryBody`는 `PartialEq`를 구현하며, `Raw` 배리언트는 보존된 JSON을 구조적으로 비교합니다.

`core.security.sigstore.rekor.verify_inclusion_proof`는 증명의 샤드 로컬(shard-local) 인덱스에서 멤버십을 검사합니다. 항목은 또한 서명된 가상 로그 인덱스도 포함합니다. 결과를 서명된 로그 증거로 사용하려면 체크포인트와 SET를 인증하십시오.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`는 인증된 샤드 메타데이터로부터 Rekor 체크포인트를 생성합니다. 샤딩되지 않은 로그는 0에서 시작합니다. 1000에서 시작하는 샤드의 위치 2에 있는 증명은 인덱스 1002의 서명된 항목과 함께 제공되어야 합니다. 검증기는 동일한 로그, 트리 크기 및 루트를 요구하고, 서명된 항목 타임스탬프를 검증하며, 머클 경로를 재계산합니다. 유효하지 않은 해시와 표현 불가능한 인덱스 범위는 `None`을 반환합니다.

`IdentityMatcher.matches(subject)`는 정확한 주체, 글로브(glob) 또는 도메인을 테스트합니다. 글로브의 `?`는 하나의 유니코드 스칼라와 일치합니다. 도메인은 HTTP 또는 HTTPS 주체 URI의 호스트나 이메일 주체의 도메인과 일치합니다. URL 사용자 정보, 경로, 쿼리 및 프래그먼트는 호스트를 제공하지 않습니다. Fulcio의 현재 OIDC 발급자 확장은 하나의 DER UTF8String을 인코딩합니다. 인증서에 레거시 발급자 확장도 포함된 경우 두 텍스트가 일치해야 합니다.

`ExpectedIdentity.new(issuer, matcher)` 및 `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`로 검증기 입력을 생성하십시오. `RekorClientConfig.new(base_url, public_key, log_id_hex)`는 호출자의 신뢰할 수 있는 메타데이터에서 P-256 키와 로그 식별자를 받아 32바이트 식별자 인코딩을 검사합니다. 로그 ID와 SET는 기록된 정확한 바이트를 사용합니다.

파싱된 `X509Certificate`는 불변 슬라이스를 통해 원본 바이트를 노출합니다. `der_bytes()`는 전체 인증서를, `tbs_der_bytes()`는 발급자가 서명한 완전한 DER 인코딩 TBSCertificate를, `signature_bytes()`는 BIT STRING의 미사용 비트 수 이후의 서명 옥텟을 반환합니다. 각 슬라이스는 해당 인증서를 빌립니다(borrow). 검증자는 인증서를 다시 인코딩하지 않고도 원본 바이트를 비교하거나 해싱할 수 있습니다.

`validate_chain`은 리프(end-entity) 인증서를 첫 번째로 받고, 이어서 중간 인증서들과 선택적으로 신뢰 앵커를 받습니다. 빈 경로나 신뢰 앵커만 포함된 경로는 `ChainError.EmptyChain`을 반환합니다. `TrustStore.contains`는 인코딩된 주체 이름과 공개 키를 비교합니다. 알 수 없는 발급자, 유효 기간 시작 전 리프 및 만료된 리프는 각각 구별되는 오류를 생성합니다.

DNS 이름 제약 조건은 인증서의 허용(permitted) 및 제외(excluded) `GeneralSubtrees` 필드를 사용합니다. 일치는 ASCII 대소문자를 구분하지 않으며 레이블 경계를 준수합니다. 제외된 하위 트리는 그 하위 항목도 제외합니다. Ed25519 인증서 서명은 외부 라이브러리나 별도의 호스트 인트린직 없이 `core.security.ecc.ed25519`의 순수 Verum RFC 8032 구현(엄격한 정규 인코딩 및 작은 위수(small-order) 검사를 포함한 ref10 스타일 GF(2^255 − 19) 연산)을 통해 직접 검증됩니다.

## 더 읽어보기 {#further-reading}

- [`hash`](/ko/docs/stdlib/hash) — 기반 SHA / CRC / 비암호화 지문 프리미티브.
- [`ecc`](/ko/docs/stdlib/security/ecc) — 이 프리미티브들이 기반으로 하는 Ed25519 / X25519 / P-256 곡선.
- [encoding/cbor](/ko/docs/stdlib/encoding) + [encoding/jcs](/ko/docs/stdlib/encoding) — COSE와 JCS 서명 JSON이 실행되는 직렬화 계층.
