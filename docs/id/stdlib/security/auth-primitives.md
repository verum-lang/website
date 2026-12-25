---
title: Primitif autentikasi
description: "JWT, COSE, TOTP/HOTP, hashing kata sandi, pembuatan token, pohon Merkle"
locale: "id"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/id/docs/stdlib/security/auth-primitives"
---

# Primitif autentikasi `core.security` {#core-security-auth-primitives}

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Penandatanganan {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Verifikasi {#verify}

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

### Algoritme yang didukung {#supported-algorithms}

| ID | Jenis | Kunci |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Postur keamanan {#security-posture}

- **`"alg":"none"`** ditolak tanpa syarat (pintasan CVE-2015-2951
  tidak dapat diaktifkan kembali).
- **Kebingungan algoritme** diblokir oleh enum bertipe `JwtKey` —
  rahasia HMAC tidak dapat lolos di tempat yang mengharapkan kunci
  asimetris.
- **`allowed_algorithms`** wajib diisi saat verifikasi — wildcard
  "terima apa pun yang diklaim token" bukanlah postur yang aman.
- **Perbandingan tanda tangan** melalui `constant_time_eq`.
- **Penegakan klaim** — `exp` / `nbf` dengan toleransi pergeseran jam
  yang dapat dikonfigurasi, pemeriksaan kesetaraan opsional `iss` / `aud`.

## `cose` — CBOR Object Signing (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Amplop penandatanganan berbasis CBOR di balik kunci sandi (passkey) WebAuthn, CWT
(CBOR Web Token, RFC 8392), surat izin mengemudi seluler mDoc
(ISO 18013-5), dan token terikat OAuth DPoP.

### Sign1 (penanda tangan tunggal) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Verifikasi di pihak mitra.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC penerima tunggal) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Tata letak wire {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Header terproteksi ({1: alg, [4: kid]}) diserialisasikan melalui
`cbor.encode_canonical` sehingga pemverifikasi dan penanda tangan melihat masukan
yang identik byte demi byte tanpa bergantung pada urutan penyisipan kunci peta CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Pembuatan + verifikasi {#generate-verify}

```verum
// Rahasia bersama 32-byte.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Langkah klasik 30 detik, kode 6 digit, SHA-256 (disarankan dibanding SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Verifikasi dengan toleransi pergeseran jam ±1 langkah.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Verifikasi menggunakan `constant_time_eq` — waktu pemrosesan kode yang salah
tidak dapat dibedakan dari waktu pemrosesan kode yang benar.

### QR pendaftaran {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password mengonsumsi URI ini
secara langsung melalui pemindaian kode QR.

### Keseragaman digit {#digit-uniformity}

`generate_numeric(digits)` menggunakan rejection sampling atas penarikan
seragam 32-bit untuk menghilangkan bias modulo — setiap digit pada setiap
posisi memiliki peluang yang sama, bahkan untuk alfabet non-pangkat-10.

## `password_hash` — Format modular PHC {#passwordhash-phc-modular-format}

Protokol `PasswordHasher` mengekspos `hash` dan `verify`. Pilih
implementasinya secara eksplisit. String PHC menyimpan pengidentifikasi algoritme,
parameter, salt, dan tag.

### Dukungan Argon2id {#argon2id-support}

**Verum tidak dapat menghasilkan atau memverifikasi hash Argon2id.** Pustaka ini mengekspos
`Argon2idHasher` dan memvalidasi konfigurasinya. Fungsi derivasinya
mengembalikan `PasswordHashError.UnsupportedBackend` untuk masukan yang valid.
Oleh karena itu, membuat hasher atau memvalidasi profil tidak membuktikan
ketersediaan algoritme derivasi tersebut. Perlakukan galat ini sebagai operasi
yang tidak tersedia. Ketidakcocokan kata sandi akan mengembalikan `Result.Ok(false)`.

`Argon2idHasher.from_profile` memvalidasi parameter berikut.

| Profil | Memori (KiB) | Iterasi | Paralelisme |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Profil `Custom` menerima `memory_kib`, `iterations`, dan `parallelism`.
Validator menerima memori 12.288 hingga 4.194.304 KiB, 2 hingga 2.147.483.647
iterasi, serta 1 hingga 64 jalur (lane). Memori juga harus minimal delapan KiB per
jalur. Nilai di luar rentang menghasilkan `PasswordHashError.WeakParameters`.
String PHC yang cacat dapat gagal selama penguraian sebelum derivasi berjalan.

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

| Batas | Nilai batas | Tindakan jika melanggar |
| ----- | ----- | ------------ |
| Iterasi | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Byte salt | 8 | `WeakParameters` |
| Byte keluaran | 16 | `WeakParameters` |
| Batas atas iterasi | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

Memilih `Pbkdf2Sha256Hasher` secara eksplisit menggunakan implementasi PBKDF2.
Operasi Argon2id tidak pernah beralih algoritme saat terjadi galat.

Konfigurasi apa pun di bawah batas minimum akan ditolak saat hashing — tidak ada
cadangan diam-diam. String PHC membawa setiap parameter, sehingga
verifikasi tidak memerlukan pengetahuan saluran samping tentang bagaimana
hasher dikonfigurasi.

## `token` — Token sesi / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Bawaan OWASP — base64 aman-URL, entropi 256 bit.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Heksadesimal lebih ramah untuk log.
let api_key = token.generate_hex(16);

// Pemeriksaan verifikasi dalam waktu yang tidak bergantung pada kecocokan byte awal.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Semua konstruktor mengalir melalui `fill_secure` (CSPRNG); tidak ada
cadangan PRNG lemah. `MIN_TOKEN_BYTES = 16` memaksa naik setiap permintaan
token pendek yang tidak disengaja hingga ke entropi 128-bit.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Implementasi satu-suite — profil HPKE umum yang didukung setiap
penerapan:

| Peran | ID | Nilai |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

Digunakan oleh ECH (Encrypted ClientHello, TLS 1.3), perpesanan MLS,
Privacy Pass, Oblivious DoH.

### Pengirim {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Penerima {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Nomor urut bertambah secara monoton; pembungkusan ulang (wrap-around) bersifat fatal
sesuai RFC 9180 §5.2. Teks biasa tidak pernah terekspos saat pembukaan AEAD
gagal.

## `merkle` — Pohon Merkle biner (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Setiap daun mengikat ke byte aslinya dan posisinya. Pemverifikasi menggunakan
akar terautentikasi dan ukuran pohon untuk memeriksa bukti inklusi.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Untuk mengirimkan bukti, panggil `proof.into_siblings()`. Hasilnya berisi
hash saudara (sibling) SHA-256 32-byte dalam urutan daun-ke-akar. Rekonstruksi bukti
dengan `InclusionProof.from_siblings(siblings)` dan verifikasi terhadap
akar terautentikasi, ukuran pohon, indeks daun, dan byte daun asli. Saudara
yang berlebih atau hilang membuat verifikasi gagal.

Untuk log append-only, `core.security.transparency_log.consistency_proof`
menghasilkan jalur di antara dua ukuran awalan, termasuk kepala (head) historis.
`verify_consistency` memeriksa jalur tersebut terhadap kedua kepala pohon yang diberikan.
Fungsi ini menolak panjang hash yang cacat, akar yang berubah untuk awalan tak kosong,
dan saudara berlebih. Verifikasi tanda tangan setiap kepala terhadap kunci operator
yang diharapkan sebelum mempercayainya. [RFC 9162, bukti konsistensi Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hashing terpisah-domain {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Byte awalan 0x00 / 0x01 mencegah tumbukan second-preimage
antara daun dan simpul internal (Halevi-Krawczyk 1997).

Untuk entri Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
menerima hash daun heksadesimal 64-karakter dengan awalan ID pohon heksadesimal
16-karakter opsional. Metode `decode_body` miliknya mengembalikan byte yang didekodekan
ketika hash daunnya cocok. Untuk memastikan inklusi, verifikasi jalur audit terhadap
checkpoint yang terautentikasi.

### Penanganan daun ganjil {#odd-leaf-handling}

Ketika suatu tingkat memiliki jumlah entri ganjil, entri terakhir
dipromosikan apa adanya ke tingkat berikutnya — cocok dengan RFC 6962 dan
menghindari tumbukan duplikasi CVE-2012-2459 keluarga Bitcoin
di mana dua pohon yang berbeda dapat menghasilkan hash akar yang sama.

## Respons Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` menerima irisan
byte yang berisi respons Fulcio v2. Fungsi ini menerima satu varian SCT tertanam atau
terlepas dan mengembalikan setiap sertifikat PEM sebagai DER, dalam urutan yang diberikan.
Varian terlepas juga mengembalikan byte `signedCertificateTimestamp` yang didekodekan
di `scts_raw`. Timestamp tertanam tetap berada di dalam sertifikat. Pengurai
memeriksa batas 256 KiB, UTF-8, kunci JSON duplikat, serta label dan jumlah
blok PEM di setiap elemen larik. Sebuah `P256PublicKey` menyediakan pengodean SEC 1-nya melalui
`into_bytes()`. Pembantu kunci publik dan bukti kepemilikan Fulcio mengembalikan
`Result` sehingga pemanggil dapat merambatkan kegagalan operasi kunci P-256.

`core.security.sigstore.rekor.parse_log_entry_response` menerima daftar byte
yang berisi satu entri Rekor v1. Fungsi ini memeriksa UUID terhadap
isi yang didekodekan secara persis serta mempertahankan isi Base64 asli dan timestamp
entri bertanda tangan. Fungsi ini mendekodekan hashedrekord 0.0.1, intoto 0.0.2, dan dsse 0.0.1. Jenis
dan versi lain membawa JSON aslinya di `EntryBody.Raw`. Digest yang diurai
menyediakan algoritme dan string heksadesimalnya melalui `algorithm()` dan `hex()`.
`EntryBody` mengimplementasikan `PartialEq`. Varian `Raw` miliknya membandingkan
JSON yang dipertahankan secara struktural.

`core.security.sigstore.rekor.verify_inclusion_proof` memeriksa keanggotaan pada
indeks lokal-shard bukti tersebut. Entri tersebut juga membawa indeks log virtualnya
yang bertanda tangan. Autentikasikan checkpoint dan SET untuk menggunakan hasilnya sebagai
bukti log bertanda tangan.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
membangun checkpoint Rekor dari metadata shard yang terautentikasi. Log tanpa shard
dimulai dari nol. Bukti pada posisi 2 di dalam shard yang dimulai pada 1000 harus
menyertai entri bertanda tangan pada indeks 1002. Pemverifikasi mensyaratkan log,
ukuran pohon, dan akar yang sama, memverifikasi timestamp entri bertanda tangan, serta menghitung ulang
jalur Merkle. Hash yang tidak valid dan rentang indeks yang tak dapat direpresentasikan mengembalikan `None`.

`IdentityMatcher.matches(subject)` menguji subjek persis, glob, atau domain.
Karakter `?` di dalam glob mencocokkan satu skalar Unicode. Domain mencocokkan host dari
URI subjek HTTP atau HTTPS, atau domain dari subjek email. Informasi pengguna URL,
jalur, kueri, dan fragmen tidak menyediakan host. Ekstensi penerbit OIDC Fulcio
saat ini mengodekan satu UTF8String DER. Ketika sertifikat juga
membawa ekstensi penerbit warisan, teks keduanya harus cocok.

Buat masukan pemverifikasi dengan `ExpectedIdentity.new(issuer, matcher)` dan
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Sebuah `RekorClientConfig.new(base_url, public_key, log_id_hex)` menerima kunci P-256
dan pengidentifikasi log dari metadata tepercaya pemanggil dan memeriksa
pengodean pengidentifikasi 32-byte. ID log dan SET menggunakan byte tepat yang tercatat.

`X509Certificate` yang diurai mengekspos byte aslinya melalui irisan
tak dapat diubah. `der_bytes()` mengembalikan seluruh sertifikat, `tbs_der_bytes()`
mengembalikan TBSCertificate terkodekan DER lengkap yang ditandatangani penerbit, dan
`signature_bytes()` mengembalikan oktet tanda tangan setelah hitungan bit tak terpakai
milik BIT STRING. Setiap irisan meminjam sertifikatnya. Pemverifikasi dapat membandingkan
atau melakukan hash byte asli tanpa mengodekan ulang sertifikat.

`validate_chain` menerima sertifikat end-entity terlebih dahulu, diikuti oleh
perantara apa pun dan secara opsional jangkar kepercayaan. Jalur kosong atau jalur
yang hanya berisi jangkar tepercaya mengembalikan `ChainError.EmptyChain`.
`TrustStore.contains` membandingkan nama subjek terkodekan dan kunci publik.
Penerbit yang tidak dikenal, daun sebelum jendela validitasnya, dan daun yang kedaluwarsa
menghasilkan galat yang berbeda.

Batasan nama DNS menggunakan bidang `GeneralSubtrees` yang diizinkan dan dikecualikan
di dalam sertifikat. Pencocokan bersifat tidak peka huruf besar-kecil ASCII dan menghormati
batas label. Subpohon yang dikecualikan juga mengecualikan turunannya.
Tanda tangan sertifikat Ed25519 diverifikasi secara langsung melalui implementasi RFC 8032
Verum murni di `core.security.ecc.ed25519` (aritmetika GF(2^255 − 19) bergaya ref10
dengan pemeriksaan pengodean kanonis ketat dan orde kecil), tanpa memerlukan
pustaka eksternal atau intrinsik host terpisah.

## Bacaan lanjutan {#further-reading}

- [`hash`](/id/docs/stdlib/hash) — primitif sidik jari SHA / CRC /
  non-kripto yang mendasarinya.
- [`ecc`](/id/docs/stdlib/security/ecc) — kurva Ed25519 / X25519 / P-256
  tempat primitif ini dibangun.
- [encoding/cbor](/id/docs/stdlib/encoding) + [encoding/jcs](/id/docs/stdlib/encoding)
  — lapisan serialisasi yang digunakan oleh COSE + JSON bertanda tangan JCS.
