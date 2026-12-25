---
title: Các nguyên thủy xác thực
description: "JWT, COSE, TOTP/HOTP, băm mật khẩu, tạo token, cây Merkle"
locale: "vi"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/vi/docs/stdlib/security/auth-primitives"
---

# Các nguyên thủy xác thực `core.security` {#core-security-auth-primitives}

Các nguyên thủy xác thực và ủy quyền cấp cao được xếp tầng bên trên
mật mã cấp thấp. Mọi dịch vụ web, ứng dụng di động và
luồng xác thực 2 yếu tố (2FA) đều tìm đến một trong số các mô-đun này.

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Ký {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Kiểm chứng {#verify}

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

### Các thuật toán được hỗ trợ {#supported-algorithms}

| ID | Loại | Khóa |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Thế trận bảo mật {#security-posture}

- **`"alg":"none"`** bị từ chối vô điều kiện (lỗ hổng vượt qua CVE-2015-2951
  không thể được bật lại).
- **Nhầm lẫn thuật toán** bị chặn bởi kiểu liệt kê `JwtKey` có kiểu rõ ràng —
  một bí mật HMAC không thể truyền vào nơi đang kỳ vọng một
  khóa bất đối xứng.
- **`allowed_algorithms`** là bắt buộc khi kiểm chứng — không tồn tại thiết lập
  ký tự đại diện kiểu "chấp nhận bất cứ thứ gì token khai báo".
- **So sánh chữ ký** thông qua `constant_time_eq`.
- **Cưỡng chế claim** — `exp` / `nbf` với độ lệch đồng hồ có thể cấu hình,
  tùy chọn kiểm tra bằng nhau cho `iss` / `aud`.

## `cose` — Ký đối tượng CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Phong bì ký dựa trên CBOR đằng sau các passkey WebAuthn, CWT
(CBOR Web Token, RFC 8392), bằng lái xe di động mDoc
(ISO 18013-5) và các token ràng buộc OAuth DPoP.

### Sign1 (một người ký) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Kiểm chứng ở phía đối tác.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC một người nhận) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Bố cục trên đường truyền {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Các tiêu đề được bảo vệ ({1: alg, [4: kid]}) được tuần tự hóa qua
`cbor.encode_canonical` để bên kiểm chứng và bên ký thấy các đầu vào
giống nhau từng byte bất kể thứ tự chèn khóa vào ánh xạ CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Tạo + kiểm chứng {#generate-verify}

```verum
// Bí mật dùng chung 32 byte.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Bước 30 giây kinh điển, mã 6 chữ số, SHA-256 (khuyến nghị hơn SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Kiểm chứng với dung sai trôi đồng hồ ±1 bước.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Quá trình kiểm chứng sử dụng `constant_time_eq` — thời gian kiểm tra mã sai
không thể phân biệt được với thời gian kiểm tra mã đúng.

### Mã QR đăng ký {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password sử dụng trực tiếp
URI này thông qua việc quét mã QR.

### Tính đồng đều của chữ số {#digit-uniformity}

`generate_numeric(digits)` sử dụng lấy mẫu loại bỏ (rejection sampling) trên một lần rút
đồng đều 32-bit để loại bỏ sai lệch modulo — mọi chữ số ở mọi
vị trí đều có xác suất ngang nhau, ngay cả đối với các bảng chữ cái có kích thước không phải lũy thừa của 10.

## `password_hash` — Định dạng mô-đun PHC {#passwordhash-phc-modular-format}

Giao thức `PasswordHasher` phơi bày `hash` và `verify`. Hãy chọn
bản triển khai một cách tường minh. Một chuỗi PHC lưu trữ định danh thuật toán,
các tham số, muối và thẻ.

### Hỗ trợ Argon2id {#argon2id-support}

**Verum không thể tạo hoặc kiểm chứng các giá trị băm Argon2id.** Thư viện phơi bày
`Argon2idHasher` và thẩm định cấu hình của nó. Hàm dẫn xuất
trả về `PasswordHashError.UnsupportedBackend` đối với các đầu vào hợp lệ.
Do đó, việc khởi tạo một hasher hoặc thẩm định một hồ sơ cấu hình không nói lên bất cứ điều gì về
tính khả dụng của thuật toán dẫn xuất. Hãy coi lỗi đó là một
thao tác không khả dụng. Việc mật khẩu không khớp sẽ trả về `Result.Ok(false)`.

`Argon2idHasher.from_profile` thẩm định các tham số sau.

| Hồ sơ | Bộ nhớ (KiB) | Vòng lặp | Song song |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Một hồ sơ `Custom` nhận `memory_kib`, `iterations` và `parallelism`.
Trình thẩm định chấp nhận từ 12,288 đến 4,194,304 KiB bộ nhớ, từ 2 đến 2,147,483,647
vòng lặp và từ 1 đến 64 làn (lanes). Bộ nhớ cũng phải đạt tối thiểu 8 KiB trên mỗi
làn. Các giá trị nằm ngoài khoảng sẽ tạo ra `PasswordHashError.WeakParameters`.
Một chuỗi PHC sai định dạng có thể thất bại trong quá trình phân tích cú pháp trước khi phép dẫn xuất chạy.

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

| Giới hạn | Ngưỡng | Hành động khi vi phạm |
| ----- | ----- | ------------ |
| Vòng lặp (sàn) | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Số byte muối | 8 | `WeakParameters` |
| Số byte đầu ra | 16 | `WeakParameters` |
| Vòng lặp (trần) | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

Chọn `Pbkdf2Sha256Hasher` một cách tường minh sẽ sử dụng bản triển khai PBKDF2.
Một thao tác Argon2id không bao giờ tự chuyển đổi thuật toán khi gặp lỗi.

Mọi cấu hình dưới ngưỡng sàn đều bị từ chối tại thời điểm băm — không có
phương án dự phòng âm thầm. Chuỗi PHC mang theo mọi tham số, vì vậy
quá trình kiểm chứng không cần biết thông tin bên ngoài về cách
hasher đã được cấu hình.

## `token` — các token phiên / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Mặc định OWASP — base64 an toàn URL, entropy 256 bit.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Dạng hex thân thiện hơn trong nhật ký.
let api_key = token.generate_hex(16);

// Kiểm tra xác minh với thời gian độc lập với số byte đầu khớp nhau.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Mọi hàm khởi tạo đều đi qua `fill_secure` (CSPRNG); không có
phương án dự phòng PRNG yếu. `MIN_TOKEN_BYTES = 16` kẹp chặt mọi yêu cầu
vô tình tạo token ngắn lên tối thiểu mức entropy 128-bit.

## `hpke` — Mã hóa khóa công khai lai (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Bản triển khai một bộ thuật toán duy nhất — hồ sơ HPKE phổ biến mà mọi
hệ thống triển khai đều hỗ trợ:

| Vai trò | ID | Giá trị |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

Được sử dụng bởi ECH (Encrypted ClientHello, TLS 1.3), nhắn tin MLS,
Privacy Pass, Oblivious DoH.

### Bên gửi {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Bên nhận {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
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
Nó từ chối các độ dài giá trị băm sai định dạng, các gốc bị thay đổi đối với các tiền tố khác rỗng,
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
