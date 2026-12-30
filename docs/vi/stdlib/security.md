---
sidebar_position: 2
title: security
description: "Thư viện chuẩn bảo mật — các nguyên thủy mật mã, thẻ phân loại thời điểm chạy, định danh khối lượng công việc, bí mật và vùng cô lập."
status: partial
status_detail: "Các nguyên thủy mật mã (KDF bao gồm Argon2id, bộ mã hóa, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (kiểu dữ liệu, khóa COSE, dữ liệu trình xác thực, chứng thực, đăng ký và xác thực Ed25519 đầu-cuối), nhãn bảo mật, quyền năng, bí mật, vùng cô lập, SPIFFE, X.509, TUF, Sigstore và các tiện ích thời gian hằng số/zeroize có độ bao phủ trình thông dịch một phần trên core-tests/security/*; các điểm cuối KMS/OIDC bên ngoài trực tiếp và tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/vi/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` bao quát các cấu trúc mật mã, thông tin xác thực, PKI,
kiểm chứng chuỗi cung ứng, định danh khối lượng công việc, kho lưu trữ bí mật, thẻ
phân loại thời điểm chạy và cô lập dựa trên vùng:

- **Các cấu trúc mật mã** — Các hàm dẫn xuất khóa KDF (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), mã hóa
  đối xứng (`cipher`: AES, ChaCha20), mã hóa xác thực AEAD (`aead`: AES-GCM,
  ChaCha20-Poly1305), mật mã đường cong elliptic (`ecc`: Ed25519,
  X25519, P-256, ECVRF, ghép cặp BLS12-381), chữ ký và mã hóa RSA
  (`sig`, `encrypt`), mật mã hậu lượng tử (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180), và hệ thống chứng minh không lộ thông tin
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **Các nguyên thủy xác thực và thông tin đăng nhập cấp cao** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), băm mật khẩu với định dạng mô-đun
  PHC (`password_hash`), token phiên/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) và thông tin xác thực AWS (`aws_credentials`).
- **Tính toàn vẹn, PKI và nguồn gốc (provenance)** — Cây Merkle (`merkle`, RFC 6962),
  nhật ký minh bạch (`transparency_log`), nguồn gốc SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`), Sigstore (`sigstore`) và
  kiểm chứng định danh máy chủ X.509 (`x509`) + RFC 6125.
- **Thẻ phân loại thời điểm chạy** (`labels`) và các phép so sánh luồng tường minh.
- **Định danh khối lượng công việc** (`spiffe` — SPIFFE / SPIRE).
- **Kho lưu trữ bí mật** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Cô lập dựa trên vùng** (`regions`) và kiểm soát quyền năng thời điểm chạy
  (`permission`).

## Khởi đầu nhanh {#quick-start}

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

## Chọn mô-đun con bảo mật {#choosing-a-security-submodule}

| Mục tiêu | Mô-đun con | Hướng dẫn |
|---|---|---|
| Dẫn xuất khóa hoặc băm mật khẩu | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Mã hóa xác thực (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Chữ ký số & trao đổi khóa | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Token web / API & xác thực | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Bí mật đám mây & định danh workload | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, nhật ký Merkle, chuỗi cung ứng | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Trình bày bên dưới |
| Nhãn thời điểm chạy, vùng cô lập, quyền hạn | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| So sánh thời gian hằng số & xóa trắng bộ nhớ | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="Hàm băm, MAC, số ngẫu nhiên và các nguyên thủy thời gian hằng số nằm ở Ring 1.5"}
Các nguyên thủy cấp byte cho hàm băm rút gọn (digest), MAC, entropy và thao tác thời gian hằng số/xóa trắng bộ nhớ
**không** nằm trong `core.security`. Chúng nằm bên dưới ở Ring 1.5 để các tầng thấp hơn
(`core.collections`, `core.encoding`, `core.storage`) có thể sử dụng chúng
mà không phải phụ thuộc vào ngăn xếp bảo mật:

- [`core.hash`](/vi/docs/stdlib/hash) — mã kiểm tổng, hàm băm nhanh phi mật mã, SHA-2 / SHA-3 / BLAKE3, SHA-1 kế thừa
- [`core.mac`](/vi/docs/stdlib/mac) — HMAC-SHA-2 và Poly1305
- [`core.random`](/vi/docs/stdlib/random) — CSPRNG an toàn (`core.random.secure`) và PRNG tất định (`core.random.deterministic`)
- [`core.subtle`](/vi/docs/stdlib/subtle) — so sánh thời gian hằng số và xóa trắng bộ nhớ khả biến (volatile)

`core.security` tái xuất một số kiểu tần suất cao được chọn lọc (`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`) để thuận tiện, nhưng vị trí chuẩn tắc của chúng
là các mô-đun Ring 1.5 nêu trên.
:::

Để xem bản đồ đầy đủ và bối cảnh kiến trúc, hãy bắt đầu tại
**[tổng quan bảo mật](/vi/docs/stdlib/security/overview)**.

## Định danh chứng chỉ, đường dẫn và thu hồi {#certificate-identity-paths-and-revocation}

`parse_certificate` lưu giữ các byte của chứng chỉ, TBSCertificate đã ký
và chữ ký. Việc sao chép (clone) một `X509Certificate` dùng chung kết quả phân tích
bất biến của nó. `verify_server_identity` đối khớp tên DNS với
các tên thay thế chủ thể (SAN) dạng DNS và các giá trị IP trực tiếp với các mục IP. Một mục DNS
chứa địa chỉ IP không thể thỏa mãn một tham chiếu IP.

`build_paths` trả về các chuỗi ứng viên kết thúc tại một điểm neo (anchor) từ kho
tin cậy được cung cấp. Bên gọi phải thẩm định chuỗi đã chọn. `build_ocsp_request`
mã hóa số sê-ri của chứng chỉ lá và các giá trị băm của tên chủ thể đã mã hóa
cùng chuỗi bit khóa công khai của tổ chức cấp phát. Các trình phân tích phản hồi OCSP và CRL hiện
trả về lỗi. Do đó, việc kiểm tra thu hồi bắt buộc thất bại cứng (hard-fail) không thể xác lập
trạng thái hợp lệ từ một phản hồi đã tải về. Một khóa bộ nhớ đệm CRL bị nhiễm độc (poisoned lock) trả về
`CrlOperationError.CachePoisoned`.

Các chứng thực WebAuthn packed và FIDO U2F kiểm chứng chữ ký bằng cách sử dụng
thông tin xác thực hoặc chứng chỉ chứng thực lá, theo quy định của định dạng.
Bên gọi kiểm tra chuỗi chứng chỉ chứng thực đối chiếu với các gốc tin cậy
đã cấu hình của mình. Chứng thực của Apple trả về `WebAuthnError.InvalidAttestation`
do nonce chứng chỉ và việc gắn kết khóa thông tin xác thực của nó chưa được hỗ trợ.

`core.security.x509.SpkiRsaPublicKey` biểu diễn các thành phần RSA được giải mã
từ SubjectPublicKeyInfo. Trình kiểm chứng chữ ký nhận kiểu
`core.security.sig.rsa.RsaPublicKey` riêng biệt.

## Định danh đối tượng X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` lưu trữ một dãy có thứ tự các giá trị cung (arc)
`UInt32`. `Oid.from` sao chép lát cắt (slice) được cung cấp. Nó triển khai `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display`, và `Debug`; phép so sánh bằng kiểm tra
toàn bộ dãy và `Hash` sử dụng hàm băm `List` chuẩn tắc, bao gồm độ dài dãy và
từng cung. Các định danh được cấp phát riêng lẻ có các cung bằng nhau sẽ so sánh
bằng nhau và đưa cùng các giá trị vào trình băm. Các hàm tổng quát có thể yêu cầu
các giao thức này.

## Tính bằng nhau theo giá trị của nguồn gốc {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` và
`SlsaProvenance` triển khai `PartialEq`. Chúng sử dụng tính bằng nhau theo giá trị JSON
cho các chú thích (annotations) và tham số biên dịch (build parameters).

## Chữ ký vai trò TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` kiểm tra các byte
chuẩn tắc của thành phần `signed` trong phong bì đối chiếu với một `RoleDef` và một bản đồ
khóa tin cậy. Mỗi định danh khóa được ủy quyền chỉ tính một lần sau khi kiểm chứng
thành công. Các chữ ký lặp lại và các khóa nằm ngoài vai trò không làm tăng
số đếm. `RoleDef.new(keyids, threshold)` trả về `Maybe.None` cho một
ngưỡng nhỏ hơn một. Khi một vai trò không đạt đủ chữ ký, `InsufficientSignatures`
báo cáo số lượng đã kiểm chứng và ngưỡng yêu cầu.

Hồ sơ TUF của Verum sử dụng Lược đồ Chuẩn tắc hóa JSON RFC 8785 (JCS).
`verify_one_signature` hỗ trợ bốn lược đồ chữ ký thuần Verum:

- `ed25519` — khóa công khai 32 byte (dạng hex hoặc PEM `PUBLIC KEY` SubjectPublicKeyInfo)
  và chữ ký thập lục phân 64 byte thông qua `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — khóa công khai P-256 (dạng hex hoặc PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) và chữ ký DER thập lục phân thông qua
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` và `rsassa-pss-sha256` — khóa RSA PEM `PUBLIC KEY`
  (SubjectPublicKeyInfo) với mô-đun tối thiểu 2048 bit và chữ ký thập lục phân
  (PSS sử dụng SHA-256 cho MGF1 và muối 32 byte).

Các tên lược đồ không được nhận diện trả về `UnsupportedScheme`, và các cặp loại khóa /
lược đồ không khớp trả về `MalformedKey`.

Các hàm `core.security.sig.rsa` cấp thấp hơn kiểm chứng PKCS#1 v1.5 và
PSS với SHA-256, SHA-384 hoặc SHA-512. `verify_pkcs1_v15` và `verify_pss`
nhận các byte thông điệp. Các phiên bản `_prehashed` tương ứng của chúng nhận một giá trị băm rút gọn có đúng
độ dài của hàm băm đã chọn. Cả hai hàm PSS đều nhận một độ dài muối tường minh.
[Kiểm chứng vai trò](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
và [kiểm chứng RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Kho lưu trữ TUF cục bộ {#local-tuf-repositories}

`TufKey` so sánh loại khóa, lược đồ và dữ liệu khóa JSON của nó thông qua
`PartialEq`.

`core.security.tuf.repository.LocalRepository` đọc siêu dữ liệu và mục tiêu thông qua
`core.io.file.read_async`. Một yêu cầu cho root phiên bản 2 đọc
`metadata/2.root.json` trong bất kỳ chế độ snapshot nào. Timestamp luôn sử dụng
`metadata/timestamp.json`. Trong chế độ consistent-snapshot, một phiên bản được yêu cầu
cũng thêm tiền tố vào tên của siêu dữ liệu snapshot, targets và delegated.
`compose_metadata_url` tuân theo cùng các quy tắc đặt tên cho các kho lưu trữ HTTP.
Cả hai tầng vận chuyển đều áp dụng giới hạn kích thước cho vai trò hoặc mục tiêu được yêu cầu.

Một lỗi `NotFound` của hệ điều hành trở thành `RepoError.NotFound` đối với siêu dữ liệu
hoặc `RepoError.TargetNotFound` đối với mục tiêu. Các lỗi tệp khác vẫn là
`RepoError.IoFailure`; các lỗi quyền truy cập và phân giải đường dẫn không bị báo cáo
là thiếu nội dung. Các phương thức này không yêu cầu ngữ cảnh hệ thống tệp.

Truyền một phong bì `root.json` đã ghim nội dung vào `parse_root_public`, sau đó truyền
root kết quả vào `trusted_state_new`. `rotate_root(&mut state, bytes)`
chỉ chấp nhận đúng phiên bản root kế tiếp sau khi kiểm chứng payload đã ký
dưới vai trò của root trước đó và vai trò của root được đề xuất. Khi thất bại,
`state.root_version()` tiếp tục trả về phiên bản trước đó.

`update(&mut state, &repository).await` xác thực siêu dữ liệu timestamp, snapshot
và targets cấp cao nhất. `download_target(&state, &repository, &path)`
tải về các ủy quyền (delegations) khớp khi cần thiết. Mỗi nút cha cung cấp các khóa
được ủy quyền, ngưỡng chữ ký và các ràng buộc đường dẫn cho nút con của nó. Một đường dẫn có thể
khớp một mẫu glob đã ký hoặc một tiền tố SHA-256 của các byte UTF-8 của nó. Máy khách
kiểm tra độ dài và các giá trị băm đã khai báo của mục tiêu tải về trước khi trả về
các byte của nó.

Đối với tra cứu ngoại tuyến, `cache_delegated_targets` kiểm chứng một phong bì ủy quyền
đã ký đối chiếu với snapshot tin cậy và nút cha được đặt tên của nó. `lookup_target`
sử dụng siêu dữ liệu đã kiểm chứng vốn đã có mặt trong trạng thái. Các triển khai kho lưu trữ
có thể trả về `RepoError.NotFound { role, version }` cho một
phiên bản siêu dữ liệu bị thiếu.

Đối với một consistent snapshot, cả `LocalRepository.fetch_target` và
`compose_target_url` đều thêm tiền tố giá trị băm được cung cấp vào tên gốc của mục tiêu.
Ví dụ, đường dẫn logic `bin/café` trở thành `bin/<hash>.café`. Khi
tắt consistent snapshot hoặc không có giá trị băm được cung cấp, đường dẫn vẫn giữ nguyên là
`bin/café`.

`repo_cache_insert` lưu trữ một danh sách byte và thời điểm chèn của nó.
`repo_cache_lookup` trả về một bản sao độc lập khi mục đó còn trong
TTL của nó, bao gồm cả giây hết hạn. Một lần đọc sau khi hết hạn, trước
dấu thời gian chèn, hoặc từ một khóa bị nhiễm độc sẽ trả về `Maybe.None`. Bên ghi đầu tiên
phục hồi một bộ nhớ đệm bị nhiễm độc sẽ thay thế nội dung của nó bằng mục mới.

Mã nguồn: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (kho lưu trữ, ghép URL và `RepoCache`) và [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` và `lookup_target`; `mount` trực tiếp `parse_root_public`, `rotate_root` và `cache_delegated_targets` từ `core.security.tuf.client`).

## Thông tin xác thực, OIDC và nhật ký minh bạch {#credentials-oidc-transparency-log}

Ba mô-đun bảo mật tầng cao hơn chia sẻ thông tin xác thực, kiểm chứng định danh liên kết và khả năng kiểm toán chỉ-nối-thêm (append-only) trên `core.storage`, `core.cog` và `core.security`:

| Mô-đun | Vai trò | Bề mặt công khai chính |
|---|---|---|
| `core.security.aws_credentials` | Nguồn thẩm quyền duy nhất cho dữ liệu thông tin xác thực AWS IAM / STS dùng chung bởi `core.security.secrets.aws` và `core.storage.s3.signing` (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` luôn hiển thị `AwsCredentials([redacted])` |
| `core.security.oidc` | Khám phá OpenID Connect (`/.well-known/openid-configuration`), tải JWKS có bộ nhớ đệm theo TTL, và thẩm định JWT theo RFC 8725 (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Nhật ký minh bạch chỉ-nối-thêm định địa chỉ theo ô (tile) chuẩn RFC 6962 / RFC 9162 với cam kết `SignedTreeHead` Ed25519 và bằng chứng nhất quán (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Ký mã không khóa và kiểm chứng trên Rekor v2, chứng chỉ CSR của Fulcio, gói DSSE và liên kết định danh OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Quy trình đăng ký và xác thực phía máy chủ của bên tin cậy (relying party) theo chuẩn WebAuthn Level 3 / FIDO2 CTAP2 với kiểm tra COSE_Key (Ed25519, EC2, RSA) và chứng thực | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Bộ chứa thông tin xác thực AWS đã được che thông tin nhạy cảm, dùng chung bởi Secrets Manager và S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Tùy chọn trình kiểm chứng OIDC cho xuất bản tin cậy (khớp chính xác issuer + audience;
    // OidcAudience cung cấp Single(Text) và OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Tính bằng nhau theo giá trị và hàm băm của X.509 OID.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Liên kết nhanh {#quick-links}

### Các nguyên thủy nền tảng (Ring 1.5 — bên ngoài `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/vi/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128-bit), SHA-1 kế thừa
- [`core.mac`](/vi/docs/stdlib/mac) — họ HMAC-SHA-2 + Poly1305
- [`core.random`](/vi/docs/stdlib/random) — CSPRNG của hệ điều hành (`core.random.secure`) +
  các PRNG tất định (`core.random.deterministic`)
- [`core.subtle`](/vi/docs/stdlib/subtle) — so sánh thời gian hằng số
  (`constant_time`) + xóa trắng bộ nhớ khả biến (`zeroize`)

### Các cấu trúc mật mã trong `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/vi/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512), và `argon2` (RFC 9106 Argon2id với cấu hình OWASP 2024 và định dạng PHC)
- [`cipher`](/vi/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/vi/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/vi/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), ghép cặp BLS12-381 + chữ ký ngưỡng
- [`pq`](/vi/docs/stdlib/security/pq) — hậu lượng tử ML-KEM + ML-DSA + SPHINCS+
- [`zk`](/vi/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (an toàn hậu lượng tử)
- `hpke` — Mã hóa khóa công khai lai RFC 9180 (Chế độ Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — nguyên thủy
  đằng sau ECH, MLS, Privacy Pass
- `sig` / `encrypt` — kiểm chứng chữ ký RSA PKCS#1 v1.5 / PSS và
  mã hóa RSA-OAEP để tương thích với hệ thống cũ

### Các nguyên thủy token / thông tin xác thực {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) với HS256/384/512
  và EdDSA; `alg:none` bị từ chối, nhầm lẫn thuật toán bị chặn bởi
  `JwtKey` có kiểu, so sánh chữ ký thời gian hằng số
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — định dạng đằng sau passkey WebAuthn,
  CWT, mDoc
- `webauthn` — kiểm chứng phía tin cậy (relying-party) FIDO2 / WebAuthn Level 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) với giải mã khóa COSE, phân tích chứng thực
  CBOR, cưỡng chế `rpIdHash`/UP/UV/signCount và kiểm chứng khẳng định
  Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); lấy mẫu loại bỏ (rejection-sampled)
  đồng đều, kiểm chứng chống trôi đồng hồ ±window, URI cấp phát otpauth://
- `password_hash` — định dạng mô-đun PHC với backend PBKDF2-HMAC-SHA256;
  ngưỡng sàn 100k vòng lặp, kiểm chứng thời gian hằng số
- `token` — các token phiên/CSRF/OTP dựa trên CSPRNG (base64 an toàn URL,
  hex, chữ số) với ngưỡng sàn entropy 128-bit
- `merkle` — cây Merkle kiểu CT RFC 6962; chứng minh bao gồm với
  thăng hạng nút lá lẻ (an toàn trước CVE-2012-2459)

`password_hash`, `otp`, và `token` lấy nguồn muối, bí mật và các byte ngẫu nhiên mới
thông qua `core.random.secure` (`fill_secure` / `fill_secure_array`) được hỗ trợ
bởi CSPRNG của hệ điều hành.

### Định danh, bí mật, chính sách {#identity-secrets-policy}

- [`spiffe`](/vi/docs/stdlib/security/spiffe) — định danh khối lượng công việc
- [`secrets`](/vi/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/vi/docs/stdlib/security/labels) — thẻ thời điểm chạy và so sánh luồng
- [`regions`](/vi/docs/stdlib/security/regions) — cô lập dựa trên vùng
- [`capabilities`](/vi/docs/stdlib/security/capabilities) — hạn chế quyền năng và các giới hạn chú thích

## Nơi bắt đầu {#where-to-start}

- **Mới làm quen với mật mã?** Hãy đọc
  [tổng quan](/vi/docs/stdlib/security/overview) trước để nắm
  bối cảnh kiến trúc và mô hình mối đe dọa, sau đó làm theo hướng dẫn khởi động nhanh
  trong bất kỳ nguyên thủy nào bạn cần.
- **Đang xây dựng TLS / QUIC?** Bạn sẽ dùng
  [`aead`](/vi/docs/stdlib/security/aead),
  [`kdf`](/vi/docs/stdlib/security/kdf),
  [`ecc`](/vi/docs/stdlib/security/ecc), và
  [`pq`](/vi/docs/stdlib/security/pq). Phần lớn công việc TLS diễn ra bên trong
  [`core.net.tls`](/vi/docs/stdlib/net), mô-đun tiêu thụ các thành phần này làm
  các nguyên thủy nền tảng của nó.
- **Đang xử lý PII / dữ liệu thuộc diện quản lý?**
  [`labels`](/vi/docs/stdlib/security/labels) mô tả các thẻ thời điểm chạy
  và các giới hạn của chúng. Ứng dụng của bạn phải tự thực thi chính sách của mình tại
  nhật ký, phản hồi và các ranh giới đầu ra khác.
- **Đang chạy trong Kubernetes?**
  [`spiffe`](/vi/docs/stdlib/security/spiffe) cung cấp cho bạn định danh khối lượng công việc
  thông qua SPIRE; [`secrets`](/vi/docs/stdlib/security/secrets)
  cung cấp cho bạn các bí mật từ Vault / đám mây.

## Hướng dẫn liên quan {#related-guides}

- [Hướng dẫn cho người thực hành bảo mật](/vi/docs/guides/security) — những gì
  Verum ngăn chặn theo thiết kế và những gì đòi hỏi kỷ luật của lập trình viên.
