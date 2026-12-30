---
sidebar_position: 15
title: Primitif autentikasi
description: "JWT, COSE, TOTP/HOTP, hashing kata sandi (Argon2id dan PBKDF2), pembuatan token, HPKE, dan pohon Merkle."
status: partial
status_detail: "Cincin 5 (domain) dan Cincin 5.5 (pemverifikasi rantai pasok). Rangkaian kesesuaian interpreter lulus pada core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify}, dan submodul x509; kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/id/docs/stdlib/security/auth-primitives"
---

# Primitif autentikasi `core.security` {#core-security-auth-primitives}

**Cincin 5 (`domain`) — Primitif autentikasi, penandatanganan, hashing kata sandi, dan komitmen tingkat tinggi**

Primitif autentikasi dan otorisasi tingkat tinggi yang dibangun di atas
kripto tingkat rendah. Setiap layanan web, aplikasi seluler, dan
alur 2FA menggunakan salah satu dari primitif ini.

## Sekilas pandang {#at-a-glance}

| Modul | Format | Penggunaan umum |
| ------ | ------ | ----------- |
| `jwt` | Berbasis JSON | Token pembawa (bearer) API, OAuth/OIDC |
| `cose` | Berbasis CBOR | Kunci sandi (passkey) WebAuthn, CWT, mDoc |
| `otp` | String digit | Kode 2FA / verifikasi email |
| `password_hash` | String PHC | Penyimpanan kata sandi akun pengguna |
| `token` | Teks/byte | ID sesi, token CSRF, kunci API |
| `hpke` | Amplop biner | ECH, MLS, Privacy Pass |
| `merkle` | Pohon hash | Log transparansi, Sigstore, TUF |

## Mulai cepat {#quick-start}

Tandatangani dan verifikasi JWT HS256 ringkas dengan daftar izin (*allow-list*) algoritma eksplisit:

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

### Penandatanganan {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Verifikasi {#verify}

`VerifyOptions` memaparkan kelima bidang konfigurasinya secara publik
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) di samping konstruktor ergonomis: bangunlah dengan
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
dengan meneruskan detik epoch Unix sebagai `Int` — lalu rantaikan `.with_iss(...)` dan
`.with_aud(...)` sesuai kebutuhan:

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

Gunakan `decode_header_only(&token)` apabila Anda perlu memeriksa `header.key_id()`
atau `header.algorithm()` untuk memilih kunci verifikasi sebelum memanggil
`verify_compact` (jangan pernah memercayai header yang belum diverifikasi). Akses klaim
terverifikasi melalui `parsed.claims()`. Token yang melebihi `MAX_JWT_TOKEN_BYTES`
(64 KiB) ditolak dengan `JwtError.TokenTooLong` sebelum penguraian.

### Algoritma yang didukung {#supported-algorithms}

| ID | Jenis | Kunci |
| -- | ---- | ---- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` juga mendeklarasikan varian JOSE (`RS256`..`ES512`, `None`);
saat ini `parse_header` (yang digunakan oleh `verify_compact` dan
`decode_header_only`) mengenali `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"`, dan `"none"` (menolak `"none"` dengan `JwtError.AlgNone`
serta header `"RS256"`..`"ES512"` yang tidak dikenali dengan
`JwtError.AlgorithmMismatch`), sedangkan `sign_compact` menolak `None` dan
varian RSA/ECDSA yang belum diimplementasikan dengan `JwtError.WrongKeyKind`.

### Postur keamanan {#security-posture}

- **`"alg":"none"`** ditolak tanpa syarat (`JwtError.AlgNone`).
- **Kebingungan algoritma** dicegah oleh enum bertipe `JwtKey` —
  rahasia HMAC tidak dapat lolos ketika kunci asimetris diharapkan.
- **`allowed_algorithms`** wajib diisi saat verifikasi — penerimaan
  algoritma wildcard tidak diizinkan.
- **Perbandingan tanda tangan** melalui `constant_time_eq`.
- **Penegakan klaim** — `exp` / `nbf` dengan `clock_skew_sec` yang dapat
  dikonfigurasi terhadap epoch Unix `now_unix: Int`, ditambah pemeriksaan
  kesetaraan opsional `iss` / `aud`.

## `cose` — CBOR Object Signing (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Amplop penandatanganan berbasis CBOR di balik kunci sandi WebAuthn, CWT
(CBOR Web Token, RFC 8392), SIM seluler mDoc
(ISO 18013-5), dan token terikat OAuth DPoP. Bidang `CoseHeaders` bersifat
privat; bangun header melalui `CoseHeaders.new(alg)` dan lampirkan
ID kunci opsional dengan `.with_kid(kid_bytes)`.

### Sign1 (penanda tangan tunggal) {#sign1-single-signer}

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

### Mac0 (MAC penerima tunggal) {#mac0-single-recipient-mac}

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

### Tata letak wire {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Header terproteksi (`{1: alg, [4: kid]}`) diserialisasi melalui
`core.encoding.cbor.encode_canonical` sehingga verifikator dan penanda tangan
melihat masukan yang identik per byte terlepas dari urutan penyisipan kunci peta CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Buat + verifikasi {#generate-verify}

`totp` dan `totp_verify` menerima detik epoch Unix sebagai `UInt64` (bukan
`Instant.now()`). `step_sec == 0` mengembalikan `OtpError.InvalidStep`, dan
`totp_verify` menolak jendela pergeseran negatif atau jendela di atas
`MAX_TOTP_WINDOW` (`100` langkah).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // Rahasia bersama CSPRNG 32-byte (dibatasi ke >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Langkah 30-detik, kode 6-digit, HMAC-SHA-256 (disarankan dibanding SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Verifikasi dengan toleransi pergeseran jam ±1 langkah (perbandingan waktu konstan)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### QR Pendaftaran {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP, dan 1Password mengonsumsi URI ini
secara langsung melalui pemindaian QR. `OtpHash.Sha1` tersedia untuk
kompatibilitas autentikator lama di samping `OtpHash.Sha256` dan
`OtpHash.Sha512`.

## `password_hash` — format modular PHC {#passwordhash-phc-modular-format}

Protokol `PasswordHasher` memaparkan `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
dan `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Setiap string PHC membawa pengenal algoritmanya, parameter tervalidasi,
garam (salt), dan tag, serta verifikasi membandingkan tag dalam waktu konstan.

### Dukungan Argon2id {#argon2id-support}

**Argon2id** RFC 9106 Verum murni (versi `0x13`) yang ditopang oleh BLAKE2b
RFC 7693 diimplementasikan di `core.security.kdf.argon2` dan diekspor ulang oleh
`core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Untuk derivasi kunci
mentah dengan rahasia opsional (pepper) dan data terkait, panggil
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Bawaan OWASP Sensitive: 19.456 KiB, 2 iterasi, 1 jalur, garam 16 B, tag 32 B
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` memvalidasi parameter profil
terhadap batas bawah OWASP dan membangun hasher dengan garam CSPRNG 16-byte
dan tag 32-byte:

| Profil | Memori (KiB) | Iterasi | Paralelisme |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (atau
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`)
divalidasi terhadap batas yang sama: memori `12_288..=4_194_304` KiB,
`2..=2_147_483_647` iterasi, `1..=64` jalur, dan
`memory_kib >= 8 * parallelism`. Nilai di luar jangkauan mengembalikan
`PasswordHashError.WeakParameters`. Lihat
[`core.security.kdf`](/id/docs/stdlib/security/kdf) untuk `derive_raw` dan
konstanta parameter lengkapnya.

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

| Batas | Nilai | Tindakan di luar jangkauan |
| ----- | ----- | -------------------- |
| Batas bawah iterasi | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Batas atas iterasi | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (ditegakkan saat `verify` PHC; `pbkdf2_hmac_sha256` memetakan pelanggaran batas atas saat `hash` ke `EncodingError`) |
| Byte garam | `>= 8` (bawaan `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Byte keluaran | `>= 16` (bawaan `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` dan `Pbkdf2Sha256Hasher` tidak pernah menurunkan tingkat
atau mengganti algoritma secara diam-diam: string PHC dengan pengenal algoritma
yang berbeda mengembalikan `PasswordHashError.UnsupportedBackend` ketika jumlah
segmen cocok, atau `PasswordHashError.MalformedHash` ketika jumlah segmen `$`
berbeda (`6` segmen untuk Argon2id vs `5` segmen untuk PBKDF2-SHA256).

## `token` — token sesi / CSRF / verifikasi numerik {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Bawaan OWASP — Base64 aman-URL, entropi 256 bit (32 byte)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Token heksadesimal huruf kecil (entropi 128 bit = 16 byte)
let api_key = generate_hex(16);

// Kode verifikasi desimal seragam (rejection-sampled untuk menghilangkan bias modulo)
let email_code = generate_numeric(6);

// Perbandingan waktu konstan
let ok = compare_tokens(&incoming, &stored_in_db);
```

Semua konstruktor mengambil data dari `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` membatasi permintaan panjang byte yang terlalu pendek menjadi
minimal 128 bit entropi. `generate_numeric(digits)` menggunakan pengambilan sampel
penolakan (rejection sampling) di atas pengundian seragam 32-bit sehingga setiap
digit desimal pada setiap posisi memiliki probabilitas yang sama tanpa bias modulo.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Implementasi satu-paket — profil HPKE umum yang didukung oleh
setiap deployment:

| Peran | ID | Nilai |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

Digunakan oleh ECH (Encrypted ClientHello, TLS 1.3), perpesanan MLS,
Privacy Pass, dan Oblivious DoH.

### Pengirim {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Penerima {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Nomor urut bertambah secara monotonik; pembungkusan ulang (wrap-around) bersifat
fatal sesuai RFC 9180 §5.2. Teks biasa (plaintext) tidak pernah diekspos saat
pembukaan AEAD gagal.

## `merkle` — Pohon Merkle biner (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Setiap daun berkomitmen pada byte asli dan posisinya. Verifikator menggunakan
akar yang terautentikasi dan ukuran pohon untuk memeriksa bukti penyertaan.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Untuk mengirimkan bukti, panggil `proof.into_siblings()`. Hasilnya berisi
hash saudara SHA-256 32-byte dalam urutan daun-ke-akar. Rekonstruksi bukti
dengan `InclusionProof.from_siblings(siblings)` dan verifikasi terhadap
akar terautentikasi, ukuran pohon, indeks daun, dan byte daun asli. Saudara
yang berlebih atau hilang akan menggagalkan verifikasi.

Untuk log append-only, `core.security.transparency_log.consistency_proof`
menghasilkan jalur antara dua ukuran prefiks, termasuk kepala historis.
`verify_consistency` memeriksa jalur tersebut terhadap kedua kepala pohon yang dipasok.
Fungsi ini menolak panjang hash yang salah format, akar yang berubah untuk prefiks
tidak kosong, dan saudara tambahan. Verifikasi tanda tangan setiap kepala terhadap
kunci operator yang diharapkan sebelum memercayainya. [RFC 9162, Bukti konsistensi Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hashing terpisah domain {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Byte prefiks 0x00 / 0x01 mencegah tabrakan second-preimage
di antara daun dan simpul internal (Halevi-Krawczyk 1997).

Untuk entri Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
menerima hash daun heksadesimal 64-karakter dengan prefiks ID pohon heksadesimal
16-karakter opsional. Metode `decode_body` miliknya mengembalikan byte terdekode
apabila hash daunnya cocok. Untuk membuktikan penyertaan, verifikasi jalur audit
terhadap titik pemeriksaan (checkpoint) terautentikasi.

### Penanganan daun ganjil {#odd-leaf-handling}

Ketika suatu tingkat memiliki jumlah entri ganjil, entri terakhir
dipromosikan tanpa perubahan ke tingkat berikutnya — sesuai dengan RFC 6962
dan menghindari tabrakan duplikasi keluarga Bitcoin CVE-2012-2459 di mana
dua pohon berbeda dapat menghasilkan hash akar yang sama.

## Respons Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` menerima irisan byte
yang berisi respons Fulcio v2. Fungsi ini menerima satu varian SCT tersemat
atau terlepas dan mengembalikan setiap sertifikat PEM sebagai DER, sesuai urutan
yang dipasok. Varian terlepas juga mengembalikan byte `signedCertificateTimestamp`
yang terdekode di `scts_raw`. Stempel waktu tersemat tetap berada di dalam sertifikat.
Pengurai memeriksa batas 256 KiB, UTF-8, kunci JSON duplikat, serta label dan jumlah
blok PEM di setiap elemen larik. Sebuah `P256PublicKey` menyediakan pengodean
SEC 1-nya melalui `into_bytes()`. Pembantu kunci publik dan bukti-kepemilikan Fulcio
mengembalikan `Result` sehingga pemanggil dapat merambatkan kegagalan operasi kunci P-256.

`core.security.sigstore.rekor.parse_log_entry_response` menerima daftar byte
yang berisi satu entri Rekor v1. Fungsi ini memeriksa UUID terhadap badan terdekode
yang persis sama serta mempertahankan badan Base64 asli dan stempel waktu entri
tertanda tangan. Fungsi ini mendekode hashedrekord 0.0.1, intoto 0.0.2, dan dsse 0.0.1.
Jenis dan versi lainnya membawa JSON aslinya di `EntryBody.Raw`. Ringkasan (digest)
terurai menyediakan algoritma dan string heksadesimalnya melalui `algorithm()` dan
`hex()`. `EntryBody` mengimplementasikan `PartialEq`. Varian `Raw`-nya membandingkan
JSON yang dipertahankan secara struktural.

`core.security.sigstore.rekor.verify_inclusion_proof` memeriksa keanggotaan pada
indeks lokal-shard bukti tersebut. Entri tersebut juga membawa indeks log virtual
tertanda tangannya. Autentikasi checkpoint dan SET untuk menggunakan hasilnya sebagai
bukti log tertanda tangan.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
membangun checkpoint Rekor dari metadata shard terautentikasi. Log tanpa shard
dimulai dari nol. Bukti pada posisi 2 di dalam shard yang dimulai pada 1000 harus
menyertai entri tertanda tangan pada indeks 1002. Verifikator mensyaratkan log,
ukuran pohon, dan akar yang sama, memverifikasi stempel waktu entri tertanda tangan,
dan menghitung ulang jalur Merkle. Hash yang tidak valid dan rentang indeks yang tidak
dapat direpresentasikan mengembalikan `None`.

`IdentityMatcher.matches(subject)` menguji subjek persis, glob, atau domain.
Karakter `?` di dalam glob cocok dengan satu skalar Unicode. Sebuah domain cocok
dengan host URI subjek HTTP atau HTTPS, atau domain subjek email. Informasi pengguna
URL, jalur, kueri, dan fragmen tidak memasok host. Ekstensi penerbit OIDC Fulcio
saat ini mengodekan satu UTF8String DER. Ketika sertifikat juga membawa ekstensi
penerbit warisan, teks keduanya harus cocok.

Buat masukan verifikator dengan `ExpectedIdentity.new(issuer, matcher)` dan
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
`RekorClientConfig.new(base_url, public_key, log_id_hex)` mengambil kunci P-256
dan pengenal log dari metadata tepercaya pemanggil serta memeriksa pengodean
pengenal 32-byte. ID log dan SET menggunakan byte tepat yang tercatat.

`X509Certificate` yang telah diurai memaparkan byte aslinya melalui irisan
tak dapat diubah. `der_bytes()` mengembalikan keseluruhan sertifikat,
`tbs_der_bytes()` mengembalikan TBSCertificate berkode DER lengkap yang ditandatangani
penerbit, dan `signature_bytes()` mengembalikan oktet tanda tangan setelah hitungan
bit tidak terpakai BIT STRING. Setiap irisan meminjam sertifikatnya. Verifikator
dapat membandingkan atau meng-hash byte asli tanpa mengodekan ulang sertifikat.

`validate_chain` menerima sertifikat entitas-akhir terlebih dahulu, diikuti oleh
perantara mana pun dan secara opsional jangkar kepercayaan. Jalur kosong atau jalur
yang hanya berisi jangkar tepercaya mengembalikan `ChainError.EmptyChain`.
`TrustStore.contains` membandingkan nama subjek terkodekan dan kunci publik.
Penerbit yang tidak dikenal, daun sebelum jendela validitasnya, dan daun yang
kedaluwarsa menghasilkan galat yang berbeda.

Batasan nama DNS menggunakan bidang `GeneralSubtrees` yang diizinkan dan dikecualikan
di dalam sertifikat. Pencocokan tidak peka huruf besar/kecil ASCII dan menghormati
batas label. Subpohon yang dikecualikan juga mengecualikan turunannya.
Tanda tangan sertifikat Ed25519 diverifikasi secara langsung melalui implementasi
RFC 8032 Verum murni di `core.security.ecc.ed25519` (aritmetika GF(2^255 − 19)
bergaya ref10 dengan pemeriksaan ketat pengodean kanonis dan orde-kecil),
tanpa memerlukan pustaka eksternal atau intrinsik host terpisah.

## Bacaan lanjutan {#further-reading}

- [`hash`](/id/docs/stdlib/hash) — primitif sidik jari SHA / CRC /
  non-kripto yang mendasarinya.
- [`ecc`](/id/docs/stdlib/security/ecc) — kurva Ed25519 / X25519 / P-256
  yang menjadi landasan primitif ini.
- [encoding/cbor](/id/docs/stdlib/encoding) + [encoding/jcs](/id/docs/stdlib/encoding)
  — lapisan serialisasi tempat berjalannya JSON bertanda tangan COSE + JCS.
