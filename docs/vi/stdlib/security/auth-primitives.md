---
sidebar_position: 15
title: Các nguyên thủy xác thực
description: "JWT, COSE, TOTP/HOTP, băm mật khẩu (Argon2id và PBKDF2), tạo token, HPKE và cây Merkle."
status: partial
status_detail: "Vành 5 (domain) và Vành 5.5 (trình xác minh chuỗi cung ứng). Các bộ kiểm thử tuân thủ trên trình thông dịch đạt trên core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} và các mô-đun con x509; mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/vi/docs/stdlib/security/auth-primitives"
---

# Các nguyên thủy xác thực `core.security` {#core-security-auth-primitives}

**Vành 5 (`domain`) — Các nguyên thủy xác thực, ký số, băm mật khẩu và cam kết cấp cao**

Các nguyên thủy xác thực và phân quyền cấp cao được xếp tầng bên trên
mật mã cấp thấp. Mọi dịch vụ web, ứng dụng di động và luồng xác thực
hai yếu tố (2FA) đều tìm đến một trong số các mô-đun này.

## Tổng quan nhanh {#at-a-glance}

| Mô-đun | Định dạng | Công dụng điển hình |
| ------ | ------ | ----------- |
| `jwt` | Dựa trên JSON | Bearer token cho API, OAuth/OIDC |
| `cose` | Dựa trên CBOR | Passkey WebAuthn, CWT, mDoc |
| `otp` | Chuỗi chữ số | Mã 2FA / mã xác minh email |
| `password_hash` | Chuỗi PHC | Lưu trữ mật khẩu tài khoản người dùng |
| `token` | Văn bản/byte | ID phiên, token CSRF, khóa API |
| `hpke` | Phong bì nhị phân | ECH, MLS, Privacy Pass |
| `merkle` | Cây băm | Nhật ký minh bạch, Sigstore, TUF |

## Bắt đầu nhanh {#quick-start}

Ký và kiểm chứng một JWT HS256 dạng gọn với danh sách thuật toán được phép tường minh:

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

### Ký {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Kiểm chứng {#verify}

`VerifyOptions` phơi bày công khai năm trường cấu hình của nó
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) bên cạnh các hàm khởi tạo tiện dụng: hãy khởi tạo bằng
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
truyền số giây kỷ nguyên Unix dưới dạng `Int` — và nối chuỗi `.with_iss(...)`
cùng `.with_aud(...)` khi cần:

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

Dùng `decode_header_only(&token)` khi bạn cần kiểm tra `header.key_id()`
hoặc `header.algorithm()` để chọn khóa kiểm chứng trước khi gọi
`verify_compact` (không bao giờ tin cậy một tiêu đề chưa được kiểm chứng). Truy cập
các claim đã kiểm chứng qua `parsed.claims()`. Các token vượt quá `MAX_JWT_TOKEN_BYTES`
(64 KiB) bị từ chối với `JwtError.TokenTooLong` trước khi phân tích cú pháp.

### Các thuật toán được hỗ trợ {#supported-algorithms}

| ID | Loại | Khóa |
| -- | ---- | ---- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` cũng khai báo các biến thể JOSE (`RS256`..`ES512`, `None`);
hiện tại `parse_header` (được dùng bởi cả `verify_compact` và
`decode_header_only`) nhận diện `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` và `"none"` (từ chối `"none"` bằng `JwtError.AlgNone`
và các tiêu đề `"RS256"`..`"ES512"` không được nhận diện bằng
`JwtError.AlgorithmMismatch`), trong khi `sign_compact` từ chối `None` và
các biến thể RSA/ECDSA chưa được triển khai bằng `JwtError.WrongKeyKind`.

### Thế trận bảo mật {#security-posture}

- **`"alg":"none"`** bị từ chối vô điều kiện (`JwtError.AlgNone`).
- **Nhầm lẫn thuật toán** bị chặn bởi enum `JwtKey` có kiểu rõ ràng —
  một bí mật HMAC không thể truyền vào nơi kỳ vọng một khóa bất đối xứng.
- **`allowed_algorithms`** là bắt buộc khi kiểm chứng — không cho phép chấp nhận
  thuật toán bằng ký tự đại diện.
- **So sánh chữ ký** thông qua `constant_time_eq`.
- **Cưỡng chế claim** — `exp` / `nbf` với `clock_skew_sec` cấu hình được
  đối chiếu với kỷ nguyên Unix `now_unix: Int`, cộng với kiểm tra bằng nhau tùy chọn
  cho `iss` / `aud`.

## `cose` — Ký đối tượng CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Phong bì ký dựa trên CBOR đứng sau passkey WebAuthn, CWT
(CBOR Web Token, RFC 8392), bằng lái xe di động mDoc
(ISO 18013-5) và các token ràng buộc OAuth DPoP. Các trường của `CoseHeaders` là
riêng tư; khởi tạo tiêu đề qua `CoseHeaders.new(alg)` và gắn thêm
key ID tùy chọn bằng `.with_kid(kid_bytes)`.

### Sign1 (một người ký) {#sign1-single-signer}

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

### Mac0 (MAC một người nhận) {#mac0-single-recipient-mac}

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

### Bố cục trên đường truyền {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Các tiêu đề được bảo vệ (`{1: alg, [4: kid]}`) được tuần tự hóa qua
`core.encoding.cbor.encode_canonical` để bên kiểm chứng và bên ký thấy các đầu vào
giống nhau từng byte bất kể thứ tự chèn khóa trong ánh xạ CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Tạo + kiểm chứng {#generate-verify}

`totp` và `totp_verify` nhận số giây kỷ nguyên Unix dưới dạng `UInt64` (không phải
`Instant.now()`). `step_sec == 0` trả về `OtpError.InvalidStep`, và
`totp_verify` từ chối cửa sổ trôi âm hoặc cửa sổ vượt quá
`MAX_TOTP_WINDOW` (`100` bước).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // Bí mật dùng chung CSPRNG 32 byte (kẹp >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Bước 30 giây, mã 6 chữ số, HMAC-SHA-256 (khuyến nghị hơn SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Kiểm chứng với dung sai trôi đồng hồ ±1 bước (so sánh thời gian hằng)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### Mã QR đăng ký {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP và 1Password sử dụng trực tiếp
URI này thông qua quét mã QR. `OtpHash.Sha1` khả dụng để tương thích với các
trình xác thực cũ bên cạnh `OtpHash.Sha256` và `OtpHash.Sha512`.

## `password_hash` — Định dạng mô-đun PHC {#passwordhash-phc-modular-format}

Giao thức `PasswordHasher` phơi bày `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
và `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Mỗi chuỗi PHC mang định danh thuật toán, các tham số đã thẩm định, muối và thẻ,
và phép kiểm chứng so sánh thẻ trong thời gian hằng.

### Hỗ trợ Argon2id {#argon2id-support}

**Argon2id** (phiên bản `0x13`) theo RFC 9106 thuần Verum dựa trên BLAKE2b
RFC 7693 được triển khai trong `core.security.kdf.argon2` và tái xuất bởi
`core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Để dẫn xuất khóa thô
kèm bí mật tùy chọn (pepper) và dữ liệu liên kết, hãy gọi
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Mặc định OWASP Sensitive: 19,456 KiB, 2 vòng lặp, 1 làn, muối 16 B, thẻ 32 B
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` thẩm định các tham số hồ sơ đối chiếu
với mức sàn OWASP và tạo một hasher với muối CSPRNG 16 byte và thẻ 32 byte:

| Hồ sơ | Bộ nhớ (KiB) | Vòng lặp | Song song |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (hoặc
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) được thẩm định theo
cùng các giới hạn: bộ nhớ `12_288..=4_194_304` KiB, `2..=2_147_483_647` vòng lặp,
`1..=64` làn và `memory_kib >= 8 * parallelism`. Các giá trị nằm ngoài khoảng
trả về `PasswordHashError.WeakParameters`. Xem
[`core.security.kdf`](/vi/docs/stdlib/security/kdf) để biết `derive_raw` và
đầy đủ các hằng số tham số.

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

| Giới hạn | Ngưỡng | Hành động khi ngoài khoảng |
| ----- | ----- | -------------------- |
| Sàn số vòng lặp | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Trần số vòng lặp | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (được cưỡng chế khi `verify` PHC; `pbkdf2_hmac_sha256` ánh xạ vi phạm mức trần khi `hash` sang `EncodingError`) |
| Số byte muối | `>= 8` (mặc định `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Số byte đầu ra | `>= 16` (mặc định `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` và `Pbkdf2Sha256Hasher` không bao giờ âm thầm hạ cấp hay
chuyển đổi thuật toán: một chuỗi PHC có định danh thuật toán khác
trả về `PasswordHashError.UnsupportedBackend` khi số lượng phân đoạn
khớp nhau, hoặc `PasswordHashError.MalformedHash` khi số lượng phân đoạn `$`
khác nhau (`6` phân đoạn cho Argon2id so với `5` phân đoạn cho PBKDF2-SHA256).

## `token` — các token phiên / CSRF / xác minh số {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Mặc định OWASP — Base64 an toàn URL, entropy 256 bit (32 byte)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Token hex chữ thường (entropy 128 bit = 16 byte)
let api_key = generate_hex(16);

// Mã xác minh thập phân phân bố đều (lấy mẫu loại bỏ để khử sai lệch modulo)
let email_code = generate_numeric(6);

// So sánh thời gian hằng
let ok = compare_tokens(&incoming, &stored_in_db);
```

Mọi hàm khởi tạo đều lấy nguồn từ `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` kẹp các yêu cầu độ dài byte ngắn lên tối thiểu 128 bit
entropy. `generate_numeric(digits)` dùng lấy mẫu loại bỏ trên một lần rút
đồng đều 32 bit để mọi chữ số thập phân ở mọi vị trí có xác suất bằng nhau
mà không bị sai lệch modulo.

## `hpke` — Mã hóa khóa công khai lai (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Bản triển khai một bộ thuật toán duy nhất — hồ sơ HPKE phổ biến mà mọi
hệ thống triển khai đều hỗ trợ:

| Vai trò | ID | Giá trị |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

Được sử dụng bởi ECH (Encrypted ClientHello, TLS 1.3), nhắn tin MLS,
Privacy Pass và Oblivious DoH.

### Bên gửi {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Bên nhận {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Số thứ tự tăng đơn điệu; việc tràn quay vòng là lỗi nghiêm trọng
theo RFC 9180 §5.2. Bản rõ không bao giờ bị lộ khi thao tác mở AEAD
thất bại.

## `merkle` — Cây Merkle nhị phân (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Mỗi nút lá cam kết với các byte gốc và vị trí của nó. Bên kiểm chứng sử dụng
gốc đã xác thực và kích thước cây để kiểm tra một chứng minh bao gồm (inclusion proof).

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Để truyền một chứng minh, hãy gọi `proof.into_siblings()`. Kết quả chứa các
giá trị băm SHA-256 32 byte của các nút anh em theo thứ tự từ lá lên gốc. Tái tạo lại chứng minh
bằng `InclusionProof.from_siblings(siblings)` và kiểm chứng nó đối chiếu với
gốc đã xác thực, kích thước cây, chỉ mục nút lá và các byte nút lá gốc. Một
nút anh em thừa hoặc thiếu sẽ khiến việc kiểm chứng thất bại.

Đối với nhật ký chỉ nối thêm (append-only log), `core.security.transparency_log.consistency_proof`
tạo ra một đường dẫn giữa hai kích thước tiền tố, bao gồm cả một đầu cây lịch sử.
`verify_consistency` kiểm tra đường dẫn đó đối chiếu với cả hai đầu cây được cung cấp.
Nó từ chối các độ dài giá trị băm sai định dạng, các gốc bị thay đổi đối với các tiền tố khác rỗng
và các nút anh em thừa. Hãy kiểm chứng chữ ký của từng đầu cây bằng khóa nhà vận hành
kỳ vọng trước khi tin cậy nó. [RFC 9162, chứng minh tính nhất quán Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Băm tách biệt miền {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Các byte tiền tố 0x00 / 0x01 ngăn chặn xung đột tiền ảnh thứ hai (second-preimage)
giữa các nút lá và các nút nội bộ (Halevi-Krawczyk 1997).

Đối với các mục Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
chấp nhận một giá trị băm lá dạng hex 64 ký tự với một tiền tố ID cây
dạng hex 16 ký tự tùy chọn. Phương thức `decode_body` của nó trả về các byte đã giải mã khi giá trị băm lá
của chúng khớp. Để xác lập tính bao gồm, hãy kiểm chứng đường dẫn kiểm toán đối chiếu với một
điểm kiểm tra (checkpoint) đã xác thực.

### Xử lý nút lá lẻ {#odd-leaf-handling}

Khi một tầng có số lượng mục lẻ, mục cuối cùng được
thăng hạng nguyên vẹn lên tầng tiếp theo — khớp với RFC 6962 và
tránh lỗ hổng xung đột nhân đôi CVE-2012-2459 của họ Bitcoin
nơi hai cây khác nhau có thể băm ra cùng một gốc.

## Phản hồi Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` nhận một lát cắt byte
chứa phản hồi Fulcio v2. Nó chấp nhận một biến thể SCT nhúng hoặc tách rời
và trả về từng chứng chỉ PEM dưới dạng DER, theo đúng thứ tự được cung cấp.
Biến thể tách rời cũng trả về các byte `signedCertificateTimestamp` đã giải mã
trong `scts_raw`. Các dấu thời gian nhúng vẫn nằm lại trong chứng chỉ. Trình phân tích
kiểm tra giới hạn 256 KiB, UTF-8, các khóa JSON trùng lặp và nhãn cũng như số lượng
các khối PEM trong từng phần tử mảng. Một `P256PublicKey` cung cấp mã hóa SEC 1 của nó thông qua
`into_bytes()`. Các hàm hỗ trợ khóa công khai Fulcio và bằng chứng sở hữu trả về một
`Result` để bên gọi có thể lan truyền lỗi thao tác khóa P-256.

`core.security.sigstore.rekor.parse_log_entry_response` nhận một danh sách byte
chứa một mục Rekor v1 duy nhất. Nó kiểm tra UUID đối chiếu với phần thân đã giải mã
chính xác và giữ lại phần thân Base64 gốc cùng dấu thời gian mục đã ký (SET).
Nó giải mã hashedrekord 0.0.1, intoto 0.0.2 và dsse 0.0.1. Các loại
và phiên bản khác mang theo JSON gốc của chúng trong `EntryBody.Raw`. Giá trị băm rút gọn đã phân tích
cung cấp thuật toán và chuỗi thập lục phân thông qua `algorithm()` và `hex()`.
`EntryBody` triển khai `PartialEq`. Biến thể `Raw` của nó so sánh JSON được bảo toàn
theo cấu trúc.

`core.security.sigstore.rekor.verify_inclusion_proof` kiểm tra tính thành viên tại
chỉ mục cục bộ theo phân mảnh (shard-local index) của chứng minh. Mục đó cũng mang theo chỉ mục
nhật ký ảo đã ký của nó. Hãy xác thực điểm kiểm tra (checkpoint) và SET để sử dụng kết quả làm
bằng chứng nhật ký đã ký.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
khởi tạo một điểm kiểm tra Rekor từ siêu dữ liệu phân mảnh đã xác thực. Một nhật ký không phân mảnh
bắt đầu từ không. Một chứng minh tại vị trí 2 trong một phân mảnh bắt đầu từ 1000 phải
đi kèm một mục đã ký tại chỉ mục 1002. Trình kiểm chứng yêu cầu cùng một nhật ký,
kích thước cây và gốc, kiểm chứng dấu thời gian mục đã ký và tính toán lại
đường dẫn Merkle. Các giá trị băm không hợp lệ và các khoảng chỉ mục không biểu diễn được trả về `None`.

`IdentityMatcher.matches(subject)` kiểm tra một chủ thể chính xác, một mẫu glob hoặc một tên miền.
Dấu `?` trong mẫu glob khớp một giá trị vô hướng Unicode. Một tên miền khớp máy chủ của một
URI chủ thể HTTP hoặc HTTPS, hoặc tên miền của một chủ thể email. Thông tin người dùng URL,
đường dẫn, truy vấn và phân đoạn không cung cấp tên máy chủ. Phần mở rộng nhà phát hành OIDC
hiện tại của Fulcio mã hóa một DER UTF8String. Khi một chứng chỉ
cũng mang phần mở rộng nhà phát hành kế thừa, văn bản của chúng phải khớp nhau.

Tạo các đầu vào cho trình kiểm chứng bằng `ExpectedIdentity.new(issuer, matcher)` và
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Một `RekorClientConfig.new(base_url, public_key, log_id_hex)` nhận khóa P-256
và định danh nhật ký từ siêu dữ liệu tin cậy của bên gọi và kiểm tra
mã hóa định danh 32 byte. ID nhật ký và SET sử dụng chính xác các byte đã ghi nhận.

Một `X509Certificate` đã phân tích phơi bày các byte gốc thông qua các lát cắt
bất biến. `der_bytes()` trả về toàn bộ chứng chỉ, `tbs_der_bytes()`
trả về toàn bộ TBSCertificate mã hóa DER mà nhà phát hành đã ký, và
`signature_bytes()` trả về các octet chữ ký sau số đếm bit chưa dùng của BIT STRING.
Mỗi lát cắt mượn từ chứng chỉ của nó. Các trình kiểm chứng có thể so sánh
hoặc băm các byte gốc mà không cần mã hóa lại chứng chỉ.

`validate_chain` nhận chứng chỉ thực thể cuối (end-entity) trước tiên, theo sau là các
chứng chỉ trung gian và tùy chọn điểm neo tin cậy. Một đường dẫn rỗng hoặc một đường dẫn
chỉ chứa điểm neo tin cậy sẽ trả về `ChainError.EmptyChain`.
`TrustStore.contains` so sánh tên chủ thể đã mã hóa và khóa công khai.
Một nhà phát hành không xác định, một chứng chỉ lá trước cửa sổ hiệu lực và một chứng chỉ lá hết hạn
tạo ra các lỗi tách biệt.

Các ràng buộc tên DNS sử dụng các trường `GeneralSubtrees` được phép và bị loại trừ
trong chứng chỉ. Việc đối khớp không phân biệt chữ hoa/thường theo ASCII và tôn trọng
ranh giới nhãn tên miền. Một cây con bị loại trừ cũng loại trừ các hậu duệ của nó.
Các chữ ký chứng chỉ Ed25519 được kiểm chứng trực tiếp thông qua bản triển khai RFC 8032
thuần Verum trong `core.security.ecc.ed25519` (số học GF(2^255 − 19) kiểu ref10
với các bước kiểm tra mã hóa chuẩn tắc nghiêm ngặt và điểm bậc nhỏ),
mà không cần bất kỳ thư viện ngoài hay hàm nội tại máy chủ riêng biệt nào.

## Đọc thêm {#further-reading}

- [`hash`](/vi/docs/stdlib/hash) — các nguyên thủy SHA / CRC /
  dấu vân tay phi mật mã nền tảng.
- [`ecc`](/vi/docs/stdlib/security/ecc) — các đường cong Ed25519 / X25519 / P-256
  mà các nguyên thủy này xây dựng trên đó.
- [encoding/cbor](/vi/docs/stdlib/encoding) + [encoding/jcs](/vi/docs/stdlib/encoding)
  — các tầng tuần tự hóa mà JSON ký bằng COSE + JCS chạy trên đó.
