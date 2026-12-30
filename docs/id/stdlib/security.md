---
sidebar_position: 2
title: security
description: "Pustaka standar keamanan — primitif kriptografi, tag klasifikasi waktu jalan, identitas beban kerja, rahasia, dan region."
status: partial
status_detail: "Primitif kriptografi (KDF termasuk Argon2id, sandi, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (tipe, kunci COSE, data autentikator, atestasi, pendaftaran, dan autentikasi Ed25519 ujung-ke-ujung), label keamanan, kapabilitas, rahasia, region, SPIFFE, X.509, TUF, Sigstore, dan utilitas waktu-konstan/zeroize memiliki cakupan interpreter parsial di seluruh core-tests/security/*; titik akhir KMS/OIDC eksternal langsung dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/id/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` mencakup konstruksi kriptografi, kredensial, PKI,
verifikasi rantai pasok, identitas beban kerja, penyimpanan rahasia, tag
klasifikasi waktu jalan, dan isolasi berbasis region:

- **Konstruksi kriptografi** — KDF (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), sandi
  simetris (`cipher`: AES, ChaCha20), AEAD (`aead`: AES-GCM,
  ChaCha20-Poly1305), kriptografi kurva eliptik (`ecc`: Ed25519,
  X25519, P-256, ECVRF, pemasangan BLS12-381), tanda tangan dan enkripsi RSA
  (`sig`, `encrypt`), kriptografi pasca-kuantum (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180), dan sistem bukti zero-knowledge
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **Primitif autentikasi dan kredensial tingkat tinggi** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), hashing kata sandi dengan format
  modular PHC (`password_hash`), token sesi/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`), dan kredensial
  AWS (`aws_credentials`).
- **Integritas, PKI, dan provenans** — pohon Merkle (`merkle`, RFC 6962),
  log transparansi (`transparency_log`), provenans SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`), Sigstore (`sigstore`), dan
  verifikasi identitas server X.509 (`x509`) + RFC 6125.
- **Tag klasifikasi waktu jalan** (`labels`) dan perbandingan aliran eksplisit.
- **Identitas beban kerja** (`spiffe` — SPIFFE / SPIRE).
- **Penyimpanan rahasia** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Isolasi berbasis region** (`regions`) dan pembatasan kapabilitas waktu jalan
  (`permission`).

## Mulai cepat {#quick-start}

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

## Memilih submodul keamanan {#choosing-a-security-submodule}

| Tujuan | Submodul | Panduan |
|---|---|---|
| Menurunkan kunci atau hash kata sandi | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Enkripsi terautentikasi (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Tanda tangan digital & pertukaran kunci | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Token web / API & autentikasi | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Rahasia cloud & identitas beban kerja | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, log Merkle, rantai pasok | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Dibahas di bawah |
| Label waktu jalan, region, izin | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Perbandingan waktu-konstan & zeroization | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="Hash, MAC, keacakan, dan primitif waktu-konstan berada di Ring 1.5"}
Primitif tingkat byte untuk digest, MAC, entropi, dan perbandingan waktu-konstan/zeroization
**tidak** berada di bawah `core.security`. Semuanya berada di bawahnya di Ring 1.5 agar lapisan
yang lebih rendah (`core.collections`, `core.encoding`, `core.storage`) dapat menggunakannya
tanpa bergantung pada tumpukan keamanan:

- [`core.hash`](/id/docs/stdlib/hash) — checksum, hash non-kripto cepat, SHA-2 / SHA-3 / BLAKE3, SHA-1 warisan
- [`core.mac`](/id/docs/stdlib/mac) — HMAC-SHA-2 dan Poly1305
- [`core.random`](/id/docs/stdlib/random) — CSPRNG aman (`core.random.secure`) dan PRNG deterministik (`core.random.deterministic`)
- [`core.subtle`](/id/docs/stdlib/subtle) — perbandingan waktu-konstan dan penghapusan memori volatil (zeroization)

`core.security` mengekspor ulang tipe frekuensi tinggi terpilih (`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`) untuk kemudahan, tetapi rumah kanonisnya
tetap modul-modul Ring 1.5 di atas.
:::

Untuk peta lengkap dan konteks arsitektural, mulailah dari
**[ikhtisar keamanan](/id/docs/stdlib/security/overview)**.

## Identitas sertifikat, jalur, dan pencabutan {#certificate-identity-paths-and-revocation}

`parse_certificate` mempertahankan byte sertifikat, TBSCertificate yang
ditandatangani, dan tanda tangannya. Mengkloning `X509Certificate` berbagi hasil
penguraiannya yang tak dapat diubah. `verify_server_identity` mencocokkan nama DNS dengan
subject alternative name DNS dan literal IP dengan entri IP. Entri DNS
yang berisi alamat IP tidak dapat memenuhi referensi IP.

`build_paths` mengembalikan rantai kandidat yang berakhir pada jangkar dari
penyimpanan tepercaya yang disediakan. Pemanggil harus memvalidasi rantai yang dipilih. `build_ocsp_request`
mengodekan nomor seri daun serta hash dari nama subjek terkodekan penerbit
dan bit string kunci publik. Pengurai respons OCSP dan CRL saat ini
mengembalikan galat. Oleh karena itu, pemeriksaan pencabutan hard-fail tidak dapat memastikan
status baik dari respons yang diambil. Kunci cache CRL yang teracuni (poisoned) mengembalikan
`CrlOperationError.CachePoisoned`.

Atestasi packed WebAuthn dan FIDO U2F memverifikasi tanda tangan menggunakan
kredensial atau sertifikat atestasi daun, sebagaimana ditetapkan oleh formatnya.
Pemanggil memeriksa rantai sertifikat atestasi terhadap akar tepercaya yang dikonfigurasi.
Atestasi Apple mengembalikan `WebAuthnError.InvalidAttestation`
karena nonce sertifikat dan pengikatan kunci kredensialnya tidak didukung.

`core.security.x509.SpkiRsaPublicKey` merepresentasikan komponen RSA yang didekodekan
dari SubjectPublicKeyInfo. Pemverifikasi tanda tangan menerima tipe terpisah
`core.security.sig.rsa.RsaPublicKey`.

## Pengidentifikasi objek X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` menyimpan urutan terurut dari nilai arc
`UInt32`. `Oid.from` menyalin irisan (slice) yang diberikan. Tipe ini mengimplementasikan
`Clone`, `PartialEq`, `Eq`, `Hash`, `Display`, dan `Debug`; kesetaraan membandingkan
urutan lengkapnya dan `Hash` menggunakan hash kanonis `List`, termasuk panjang urutan
dan setiap arc. Pengidentifikasi yang dialokasikan secara terpisah dengan arc yang sama
bernilai sama dan memasukkan nilai yang sama ke dalam hasher. Fungsi generik dapat
mensyaratkan protokol-protokol ini.

## Kesetaraan nilai provenans {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails`, dan
`SlsaProvenance` mengimplementasikan `PartialEq`. Semuanya menggunakan kesetaraan nilai JSON
untuk anotasi dan parameter build.

## Tanda tangan peran TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` memeriksa byte
kanonis dari anggota `signed` pada amplop terhadap `RoleDef` dan peta kunci
tepercaya. Setiap pengidentifikasi kunci yang berwenang dihitung sekali setelah verifikasi
berhasil. Tanda tangan berulang dan kunci di luar peran tidak menambah
hitungan. `RoleDef.new(keyids, threshold)` mengembalikan `Maybe.None` untuk
ambang batas di bawah satu. Ketika suatu peran tidak memenuhi syarat, `InsufficientSignatures`
melaporkan jumlah terverifikasi dan ambang batas yang disyaratkan.

Profil TUF Verum menggunakan RFC 8785 JSON Canonicalization Scheme (JCS).
`verify_one_signature` mendukung empat skema tanda tangan Verum murni:

- `ed25519` — kunci publik 32-byte (heksadesimal atau PEM `PUBLIC KEY` SubjectPublicKeyInfo)
  dan tanda tangan heksadesimal 64-byte melalui `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — kunci publik P-256 (heksadesimal atau PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) dan tanda tangan DER heksadesimal melalui
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` dan `rsassa-pss-sha256` — kunci PEM `PUBLIC KEY` RSA
  (SubjectPublicKeyInfo) dengan modulus minimal 2048 bit dan tanda tangan
  heksadesimal (PSS menggunakan SHA-256 untuk MGF1 dan salt 32-byte).

Nama skema yang tidak dikenali mengembalikan `UnsupportedScheme`, dan pasangan tipe-kunci /
skema yang tidak cocok mengembalikan `MalformedKey`.

Fungsi tingkat rendah `core.security.sig.rsa` memverifikasi PKCS#1 v1.5 dan
PSS dengan SHA-256, SHA-384, atau SHA-512. `verify_pkcs1_v15` dan `verify_pss`
menerima byte pesan. Padanan `_prehashed`-nya menerima digest dengan panjang persis
dari hash yang dipilih. Kedua fungsi PSS menerima panjang salt eksplisit.
[Verifikasi peran](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
dan [verifikasi RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Repositori TUF lokal {#local-tuf-repositories}

`TufKey` membandingkan tipe kunci, skema, dan materi kunci JSON-nya melalui
`PartialEq`.

`core.security.tuf.repository.LocalRepository` membaca metadata dan target melalui
`core.io.file.read_async`. Permintaan untuk root versi 2 membaca
`metadata/2.root.json` di kedua mode snapshot. Timestamp selalu menggunakan
`metadata/timestamp.json`. Dalam mode consistent-snapshot, versi yang diminta
juga menjadi awalan nama metadata snapshot, target, dan delegasi.
`compose_metadata_url` mengikuti aturan penamaan yang sama untuk repositori HTTP.
Kedua transportasi menerapkan batas ukuran untuk peran atau target yang diminta.

Galat `NotFound` sistem operasi menjadi `RepoError.NotFound` untuk metadata
atau `RepoError.TargetNotFound` untuk target. Galat berkas lainnya tetap
`RepoError.IoFailure`; kegagalan izin dan resolusi jalur tidak dilaporkan
sebagai konten yang hilang. Metode-metode ini tidak memerlukan konteks sistem berkas.

Berikan amplop `root.json` yang dipin berdasarkan konten ke `parse_root_public`, lalu berikan
root yang dihasilkan ke `trusted_state_new`. `rotate_root(&mut state, bytes)`
menerima persis versi root berikutnya setelah memverifikasi muatan bertanda tangan
di bawah peran root sebelumnya dan peran root yang diusulkan. Jika gagal,
`state.root_version()` tetap mengembalikan versi sebelumnya.

`update(&mut state, &repository).await` mengautentikasi metadata timestamp, snapshot,
dan targets tingkat atas. `download_target(&state, &repository, &path)`
mengambil delegasi yang cocok sesuai kebutuhan. Setiap induk menyediakan kunci berwenang,
ambang batas tanda tangan, dan pembatasan jalur untuk anaknya. Sebuah jalur dapat
mencocokkan glob bertanda tangan atau awalan SHA-256 dari byte UTF-8-nya. Klien
memeriksa panjang target yang diunduh dan hash yang dideklarasikan sebelum mengembalikan
byte-nya.

Untuk pencarian luring, `cache_delegated_targets` memverifikasi amplop delegasi bertanda tangan
terhadap snapshot tepercaya dan induknya yang dinamai. `lookup_target`
menggunakan metadata terverifikasi yang sudah ada di dalam state. Implementasi
repositori dapat mengembalikan `RepoError.NotFound { role, version }` untuk revisi
metadata yang hilang.

Untuk consistent snapshot, baik `LocalRepository.fetch_target` maupun
`compose_target_url` menambahkan hash yang diberikan di depan nama dasar target.
Misalnya, jalur logis `bin/café` menjadi `bin/<hash>.café`. Jika
consistent snapshot dinonaktifkan atau tidak ada hash yang diberikan, jalurnya tetap
`bin/café`.

`repo_cache_insert` menyimpan daftar byte dan waktu penyisipannya.
`repo_cache_lookup` mengembalikan salinan independen selama entri masih berada dalam
TTL-nya, termasuk detik kedaluwarsa. Pembacaan setelah kedaluwarsa, sebelum
timestamp penyisipan, atau dari kunci yang teracuni menghasilkan `Maybe.None`. Penulis
pertama yang memulihkan cache teracuni mengganti isinya dengan entri baru.

Sumber: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (repositori, komposisi URL, dan `RepoCache`) dan [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets`, dan `lookup_target`; lakukan `mount` untuk `parse_root_public`, `rotate_root`, dan `cache_delegated_targets` langsung dari `core.security.tuf.client`).

## Kredensial, OIDC, dan log transparansi {#credentials-oidc-transparency-log}

Tiga modul keamanan lapisan atas berbagi kredensial, verifikasi identitas terfederasi, dan auditabilitas append-only di seluruh `core.storage`, `core.cog`, dan `core.security`:

| Modul | Peran | Permukaan publik utama |
|---|---|---|
| `core.security.aws_credentials` | Otoritas tunggal untuk materi kredensial AWS IAM / STS yang digunakan bersama oleh `core.security.secrets.aws` dan `core.storage.s3.signing` (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` selalu merender `AwsCredentials([redacted])` |
| `core.security.oidc` | Penemuan OpenID Connect (`/.well-known/openid-configuration`), pengambilan JWKS ber-cache TTL, dan validasi JWT RFC 8725 (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Log transparansi append-only beralamat ubin (tile) RFC 6962 / RFC 9162 dengan komitmen `SignedTreeHead` Ed25519 dan bukti konsistensi (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Penandatanganan kode tanpa kunci dan verifikasi di seluruh Rekor v2, sertifikat CSR Fulcio, bundel DSSE, serta pengikatan identitas OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Upacara registrasi dan autentikasi relying-party WebAuthn Level 3 / FIDO2 CTAP2 sisi server dengan COSE_Key (Ed25519, EC2, RSA) serta pemeriksaan atestasi | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Kontainer kredensial AWS yang disunting dan digunakan bersama oleh Secrets Manager dan S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Opsi pemverifikasi OIDC untuk penerbitan tepercaya (kecocokan tepat penerbit + audiens;
    // OidcAudience menyediakan Single(Text) dan OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Kesetaraan nilai dan hashing OID X.509.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Tautan cepat {#quick-links}

### Primitif dasar (Ring 1.5 — di luar `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/id/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128-bit), SHA-1 warisan
- [`core.mac`](/id/docs/stdlib/mac) — keluarga HMAC-SHA-2 + Poly1305
- [`core.random`](/id/docs/stdlib/random) — CSPRNG OS (`core.random.secure`) +
  PRNG deterministik (`core.random.deterministic`)
- [`core.subtle`](/id/docs/stdlib/subtle) — perbandingan waktu-konstan
  (`constant_time`) + penghapusan memori volatil (`zeroize`)

### Konstruksi kriptografi di `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/id/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512), dan `argon2` (RFC 9106 Argon2id dengan profil OWASP 2024 serta pemformatan PHC)
- [`cipher`](/id/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/id/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/id/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), pemasangan BLS12-381 + tanda tangan ambang batas
- [`pq`](/id/docs/stdlib/security/pq) — pasca-kuantum ML-KEM + ML-DSA + SPHINCS+
- [`zk`](/id/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (aman terhadap PQ)
- `hpke` — Hybrid Public Key Encryption RFC 9180 (Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — primitif di balik
  ECH, MLS, Privacy Pass
- `sig` / `encrypt` — verifikasi tanda tangan RSA PKCS#1 v1.5 / PSS dan
  enkripsi RSA-OAEP untuk interoperabilitas warisan

### Primitif token / kredensial {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) dengan HS256/384/512
  dan EdDSA; `alg:none` ditolak, kebingungan algoritme diblokir oleh
  `JwtKey` bertipe, perbandingan tanda tangan waktu-konstan
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — format di balik kunci sandi (passkey)
  WebAuthn, CWT, mDoc
- `webauthn` — verifikasi relying-party FIDO2 / WebAuthn Level 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) dengan dekode kunci COSE, penguraian
  atestasi CBOR, penegakan `rpIdHash`/UP/UV/signCount, serta verifikasi
  asersi Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); seragam dengan rejection sampling,
  verifikasi anti-drift ±window, URI penyediaan otpauth://
- `password_hash` — format modular PHC dengan backend PBKDF2-HMAC-SHA256;
  batas bawah 100 ribu iterasi, verifikasi waktu-konstan
- `token` — token sesi/CSRF/OTP berbasis CSPRNG (base64 aman-URL,
  heksadesimal, numerik) dengan batas bawah entropi 128-bit
- `merkle` — pohon Merkle bergaya CT RFC 6962; bukti inklusi dengan
  promosi daun ganjil (aman dari CVE-2012-2459)

`password_hash`, `otp`, dan `token` mengambil salt segar, rahasia, dan byte
acak melalui `core.random.secure` (`fill_secure` / `fill_secure_array`) yang didukung
oleh CSPRNG sistem operasi.

### Identitas, rahasia, kebijakan {#identity-secrets-policy}

- [`spiffe`](/id/docs/stdlib/security/spiffe) — identitas beban kerja
- [`secrets`](/id/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/id/docs/stdlib/security/labels) — tag waktu jalan dan perbandingan aliran
- [`regions`](/id/docs/stdlib/security/regions) — isolasi berbasis region
- [`capabilities`](/id/docs/stdlib/security/capabilities) — pembatasan kapabilitas dan batasan anotasi

## Tempat memulai {#where-to-start}

- **Baru mengenal kripto?** Baca
  [ikhtisar](/id/docs/stdlib/security/overview) terlebih dahulu untuk
  konteks arsitektural dan model ancaman, lalu ikuti panduan cepat
  di primitif mana pun yang Anda perlukan.
- **Membangun TLS / QUIC?** Anda akan menggunakan
  [`aead`](/id/docs/stdlib/security/aead),
  [`kdf`](/id/docs/stdlib/security/kdf),
  [`ecc`](/id/docs/stdlib/security/ecc), dan
  [`pq`](/id/docs/stdlib/security/pq). Sebagian besar pekerjaan TLS terjadi di dalam
  [`core.net.tls`](/id/docs/stdlib/net), yang mengonsumsi modul-modul ini sebagai
  primitif dasarnya.
- **Menangani PII / data teregulasi?**
  [`labels`](/id/docs/stdlib/security/labels) menjelaskan tag waktu jalan
  dan batasannya. Aplikasi Anda harus menegakkan kebijakannya sendiri pada
  log, respons, dan batas keluaran lainnya.
- **Berjalan di Kubernetes?**
  [`spiffe`](/id/docs/stdlib/security/spiffe) memberi Anda identitas beban
  kerja melalui SPIRE; [`secrets`](/id/docs/stdlib/security/secrets)
  menghubungkan Anda ke rahasia Vault / cloud.

## Panduan terkait {#related-guides}

- [Panduan praktisi keamanan](/id/docs/guides/security) — apa yang
  dicegah Verum secara konstruksi dan apa yang memerlukan disiplin
  pemrogram.
