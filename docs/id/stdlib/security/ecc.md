---
sidebar_position: 7
title: "ecc — kriptografi kurva eliptik"
description: "Tanda tangan Ed25519, ECDH X25519, ECDSA/ECDH NIST P-256, ECVRF (RFC 9381), dan tanda tangan ambang ramah-pairing BLS12-381."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementasi pure-Verum untuk Ed25519, NIST P-256, X25519, ECVRF, dan BLS12-381. Suite kesesuaian di bawah core-tests/security/ecc/* belum terverifikasi dalam inventaris; X25519 mereproduksi vektor RFC 7748 di bawah interpreter dan BLS12-381 berjalan secara natif di AOT Tingkat 1."
locale: "id"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/id/docs/stdlib/security/ecc"
---

# `core.security.ecc` — kriptografi kurva eliptik {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — Tanda tangan kurva eliptik, pertukaran kunci, VRF, dan pairing Verum murni**

:::info{title="Implementasi kurva pure-Verum"}

`core.security.ecc` menyertakan implementasi pure-Verum untuk **Ed25519** (RFC 8032),
**NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381), dan **BLS12-381** (tanda
tangan draf-05 IETF, pairing, dan agregasi ambang), ditambah **X25519**
(RFC 7748) yang didukung oleh intrinsik VBC `verum.x25519.scalar_mult` yang
terdaftar, tanpa shim C/C++ dan tanpa intrinsik yang tidak terdaftar. Dekompresi titik
pure-Verum BLS12-381, pairing Ate optimal, multi-pairing, dan bilinearitas
berjalan secara natif di AOT Tingkat 1 tanpa libc di luar ABI OS yang terdokumentasi.

:::

Modul ini mendeklarasikan lima antarmuka kurva.

| Primitif | Kurva | Kasus penggunaan |
|---|---|---|
| **`ed25519`** | Edwards25519 | Skema tanda tangan modern bawaan — SSH, Signal, WireGuard, sertifikat TLS 1.3 modern, JWT EdDSA. Kecil (pk 32 B / sig 64 B), cepat, deterministik. |
| **`x25519`** | Curve25519 (Montgomery) | Primitif ECDH bawaan — pertukaran kunci TLS 1.3 / QUIC, alur triple-DH bergaya X3DH. Berpasangan dengan `pq.ml_kem` untuk PQ-hibrid `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Deployment tervalidasi FIPS, JWS ES256, suite ECDSA TLS. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Verifiable Random Function — pemilihan pemimpin, sortisi, lotre, NSEC5. Menggunakan kembali pasangan kunci Ed25519. |
| **`bls12_381`** | BLS12-381 (ramah-pairing) | Tanda tangan ambang + multi-sig + agregat, backend pairing ZK (Halo2 / KZG10). Diadopsi oleh Eth2 PoS, Drand, Filecoin, Zcash Sapling, sertifikat ringkas Algorand, Chia. |

## Mulai cepat {#quick-start}

Turunkan kunci publik Ed25519 dari benih 32-bita, tandatangani pesan secara deterministik sesuai RFC 8032, dan verifikasi bahwa pemalsuan gagal dalam autentikasi:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` mengimplementasikan penandatanganan Ed25519
deterministik dan verifikasi ketat RFC 8032 §5.1.7 dalam pure-Verum di atas
GF(2^255 − 19). Ini adalah pilihan tanda tangan modern bawaan untuk SSH, JWT
(`EdDSA`), COSE, sertifikat X.509, dan penandatanganan rilis.

### Permukaan API {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| Item | Tanda tangan | Catatan |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Mengambil 32 byte dari `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Penurunan kunci publik deterministik (`SHA-512(seed)`, clamping, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Masukan irisan divalidasi tepat 32 byte panjang seed |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Penandatanganan deterministik RFC 8032 §5.1.6 (tanpa RNG saat menandatangani) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Penandatanganan berbasis irisan yang mengembalikan larik tetap atau `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Verifikasi ketat RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Verifikasi ketat berbasis irisan |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Menghasilkan tata letak interop 64-byte `seed \|\| public_key` |

### Semantik validasi ketat {#strict-validation-semantics}

`verify` dan `verify_slices` menolak pengkodean non-kanonis serta titik
berorde kecil sebelum memeriksa persamaan tanda tangan:

- Skalar `S >= L` mengembalikan `Ed25519Error.Malformed`.
- Pengkodean kunci publik terkompresi atau `R` yang non-kanonis, atau kunci
  publik / `R` berorde kecil apa pun, mengembalikan `Ed25519Error.Malformed`.
- Ketidakcocokan tanda tangan mengembalikan `Ed25519Error.VerificationFailed`
  yang buta-nilai (tanpa rincian internal yang terekspos).

### Contoh cepat — penandatanganan dan verifikasi Ed25519 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` mengimplementasikan NIST P-256 (`secp256r1`) dalam
pure-Verum dengan aritmetika Montgomery CIOS 8×32-bit, penjumlahan projektif
lengkap Renes–Costello–Batina, penandatanganan ECDSA deterministik RFC 6979,
penandatanganan ECDSA non-deterministik, kesepakatan kunci ECDH, dan konversi
ASN.1 DER `ECDSA-Sig-Value` untuk interop X.509 / TLS / Sigstore.

### Permukaan API {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B terkompresi atau 65 B tak terkompresi SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // r || s berlebar tetap

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Kategori | Metode pada `P256` / `P256PublicKey` | Catatan |
|---|---|---|
| Pembuatan & impor kunci | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Memvalidasi skalar privat dalam `[1, n - 1]` dan menolak titik SEC 1 di luar kurva atau identitas; `public_key` memancarkan SEC 1 tak terkompresi 65-byte (`0x04 \|\| x \|\| y`) |
| Kesepakatan kunci ECDH | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Mengembalikan koordinat-`x` bersama big-endian 32-byte; teruskan melalui HKDF sebelum penggunaan simetris |
| ECDSA deterministik (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Menurunkan nonce `k` secara deterministik melalui DRBG HMAC-SHA-256 (menghilangkan pemulihan kunci akibat penggunaan ulang nonce) |
| ECDSA teracak | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Menarik nonce CSPRNG segar `k` per tanda tangan |
| Verifikasi ECDSA | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Pemeriksaan rentang ketat FIPS 186-5 §6.4.2 (`r, s` dalam `[1, n - 1]`) dan `VerificationFailed` yang buta-nilai |
| Interop ASN.1 DER | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Mengonversi antara `r \|\| s` berlebar tetap dan DER ketat `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Contoh cepat — ECDSA P-256, pengkodean DER, dan ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // ECDSA RFC 6979 deterministik + round-trip DER untuk X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // Kesepakatan kunci ECDH
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### Apa itu ECDH dan mengapa kita membutuhkannya? {#what-is-ecdh-and-why-do-we-need-it}

Dua pihak ingin menyepakati rahasia bersama tanpa pernah mengirimkannya
melalui jaringan. Solusi klasik: [pertukaran kunci Diffie–Hellman](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← acak                          b  ← acak
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Keduanya mendapatkan S = g^(ab)
```

Penyerang yang mengintip jaringan melihat `A` dan `B`, tetapi untuk menurunkan
`S`, ia harus menghitung `a` dari `g^a` (**masalah logaritma diskret**, yang
diyakini sulit).

Konstruksi Diffie-Hellman bekerja di grup mana pun tempat logaritma diskret
sulit dihitung. **Elliptic-Curve Diffie-Hellman** (ECDH) menggunakan grup titik
pada kurva eliptik alih-alih bilangan bulat modulo prima — menghasilkan kunci
yang lebih kecil untuk tingkat keamanan yang sama (32 byte vs ~400 byte).

### Mengapa Curve25519? {#why-curve25519}

Daniel J. Bernstein merancang Curve25519 pada tahun 2005 dengan beberapa pilihan
cemerlang yang menjadikannya kurva ECC yang paling luas digunakan saat ini:

1. **Persamaan:** `y^2 = x^3 + 486662 x^2 + x` di atas medan prima
   `2^255 - 19` (karena itu disebut "25519").
2. **Bentuk Montgomery + tangga Montgomery** (*Montgomery ladder*) — struktur
   algoritma dominannya secara alami berjalan dalam waktu konstan, bebas
   percabangan. Tidak perlu penanganan khusus untuk menghindari saluran samping
   pewaktu (*timing side-channel*).
3. **Semua skalar valid** — tidak perlu memeriksa apakah skalar acak 32-byte
   berada dalam rentang yang valid. Cukup lakukan *clamping* dan jalankan.
4. **Tidak ada serangan subgrup berorde prima** — titik subgrup kecil adalah
   persis "titik berorde rendah" (*low-order points*) yang memetakan ke rahasia
   bersama nol semua, yang direkomendasikan RFC 8446 / RFC 7748 untuk ditolak
   (yang dilakukan pustaka kita secara otomatis).
5. **Cepat di perangkat lunak.** ~50–100× lebih cepat daripada P-256 atau P-384
   tanpa akselerasi perangkat keras. Bagus untuk perangkat seluler / terbenam.

Adopsi: bawaan TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal, Wireguard,
WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — pada dasarnya hampir semua
protokol keamanan modern.

### Konteks pasca-kuantum {#post-quantum-context}

ECDH klasik tumbang oleh algoritma Shor pada komputer kuantum. Solusi
PQ-hibrid masa kini di TLS 1.3 / QUIC adalah pertukaran kunci **gabungan**
`X25519MLKEM768` (Chrome 131+, Cloudflare ~36% HTTPS, Apple iMessage): jalankan
X25519 DAN ML-KEM-768 secara bersamaan, lalu lakukan KDF pada kedua rahasia
bersama tersebut bersama-sama. Pertukaran ini aman jika SALAH SATUNYA aman —
perlindungan ganda terhadap pembobolan klasik pada ML-KEM maupun pembobolan
kuantum pada ECDH.

Konstruksi hibrid membutuhkan perkalian skalar X25519 dan enkapsulasi kunci
ML-KEM. Verum mendeklarasikan kedua antarmuka tersebut secara terpisah.
[Referensi ML-KEM](/id/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Types
    X25519SecretKey,        // [Byte; 32] — clamped scalar
    X25519PublicKey,        // [Byte; 32] — u-coordinate
    X25519SharedSecret,     // [Byte; 32] — result of DH
    X25519Error,
    // Sizes
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — RFC 7748 basepoint (u=9)
    // Operations
    X25519,                 // namespace type
};

public type X25519Error is
    | AllZeroOutput         // pihak lawan mengirim titik berorde rendah (serangan!)
    | BackendNotReady;      // backend intrinsik tidak ada (galat build)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Ketiga tipe 32-byte adalah alias tipe `[Byte; 32]` semantik yang secara jelas
membedakan kunci rahasia, kunci publik, dan rahasia bersama dalam tanda tangan
API.

## Mulai cepat — pertukaran ECDH penuh {#quick-start-full-ecdh-exchange}

### Menyiapkan kedua pihak {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (secara lokal)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (secara lokal)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Pertukaran lewat jaringan: Alice mengirim alice_pk ke Bob, Bob mengirim bob_pk ke Alice ---

// Alice menghitung rahasia bersama
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob menghitung rahasia bersama
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Menggunakan rahasia bersama — selalu melalui HKDF {#using-the-shared-secret-always-via-hkdf}

Rahasia bersama mentah **tidak** aman digunakan langsung sebagai kunci AEAD.
Selalu proses melalui HKDF untuk mendapatkan kunci sesi yang terdistribusi seragam:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... turunkan mac_key, nonce_iv dengan cara serupa ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Ini adalah bentuk dasar rantai "early secret" → "handshake secret" →
"master secret" pada TLS 1.3.

### Vektor uji deterministik {#deterministic-test-vectors}

Untuk pengujian yang dapat direproduksi, berikan skalar yang di-clamp secara langsung:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes menerapkan clamping secara otomatis
```

Ini adalah skalar `alice` dari RFC 7748 §6.1; pasangkan dengan skalar Bob dari
RFC yang sama untuk uji bolak-balik (*round-trip*) yang deterministik.

---

## Detail algoritma — untuk profesional {#algorithm-details-for-professionals}

### Clamping skalar (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 mensyaratkan skalar memenuhi:

```
scalar[0]  &= 248     // bersihkan 3 bit terbawah
scalar[31] &= 127     // bersihkan bit tertinggi
scalar[31] |=  64     // set bit kedua tertinggi
```

Efeknya:

1. Bit tertinggi ditetapkan → jumlah iterasi tangga Montgomery bersifat konstan
   terlepas dari skalar rahasia. Krusial untuk waktu konstan (*constant time*).
2. Membersihkan 3 bit terbawah memastikan skalar merupakan kelipatan kofaktor (8)
   → menghilangkan kontribusi apa pun dari komponen *twist* berorde kecil.
3. Menyetel bit 254 memastikan skalar ≥ 2^254 → menutup kelas serangan terhadap
   skalar lemah.

`secret_key_from_bytes` dan `generate_secret_key` kita menerapkan *clamping*
ini secara otomatis. Pemanggil tidak pernah melihat skalar yang belum di-clamp.

### Tangga Montgomery (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

Perkalian skalar `k * P` pada kurva Montgomery menggunakan **tangga Montgomery**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

Dalam praktiknya, implementasi menggunakan **pertukaran kondisional** (`cswap`)
untuk menyatukan kedua cabang ke dalam satu jalur kode *constant-time*. Hal
inilah yang membuat Curve25519 terkenal mudah diimplementasikan secara aman.

API X25519 mendelegasikan perkalian skalar Curve25519 ke
`verum.x25519.scalar_mult`, yang terdaftar di registri intrinsik VBC dan
mendukung baik penurunan kunci publik maupun ECDH.

### Titik dasar {#base-point}

Titik dasar RFC 7748 adalah `u = 9`. Menghitung `public_key(sk)` menjalankan
tangga pada titik dasar tersebut:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # dalam representasi Montgomery
```

`BASE_POINT` diekspos secara publik sebagai `[Byte; 32]` (representasi
little-endian dari 9) bagi siapa saja yang perlu melakukan `sk * G` secara
eksplisit — misalnya memverifikasi beberapa kunci publik secara batch.

### Penolakan keluaran nol semua {#all-zero-output-rejection}

Ketika pihak lawan mengirimkan "titik berorde rendah" (salah satu dari 12 titik
berorde kecil pada Curve25519), rahasia bersama `sk * peer_pk` adalah **titik
nol semua**. Hal ini dapat terjadi:

- **Secara tidak sengaja** — implementasi buruk menghasilkan kunci sampah.
- **Secara jahat** — dalam skenario serangan tertentu pada *handshake* TLS,
  `all-zero shared secret` memungkinkan penyerang memaksa kunci sesi ke nilai
  yang diketahui.

RFC 8446 §7.4.2 dan RFC 7748 §6.1 keduanya mewajibkan penolakan rahasia bersama
nol semua. `diffie_hellman` Verum melakukannya secara otomatis dan mengembalikan
`Result.Err(X25519Error.AllZeroOutput)`. Pemanggil harus memperlakukan galat ini sebagai
kegagalan *handshake* yang fatal.

### Ukuran dan konversi {#sizes-and-conversions}

Ketiga tipe berupa `[Byte; 32]` di jaringan:

- **Kunci rahasia**: skalar yang di-clamp, byte little-endian. Jangan pernah
  diungkap.
- **Kunci publik**: koordinat-u (Montgomery-X) dari `sk * G`. Aman dikirim secara
  terang.
- **Rahasia bersama**: koordinat-u dari `sk * peer_pk`. Jalankan melalui HKDF
  sebelum digunakan.

### Properti kontributif — mengapa `AllZeroOutput` penting {#contributory-property-why-allzerooutput-matters}

RFC 7748 menetapkan bahwa `X25519(k, u)` **adalah** koordinat-u dari `k * u`.
RFC tersebut TIDAK menetapkan apakah keluaran ini harus ditolak untuk nilai u
yang "degeneratif". RFC menyebut pilihan ini sebagai "contributory" vs.
"non-contributory":

- **Contributory** (yang dilakukan TLS 1.3 / QUIC): menolak keluaran nol semua.
  Mensyaratkan kedua pihak berkontribusi secara non-trivial terhadap rahasia.
- **Non-contributory** (yang dilakukan Signal): menerima keluaran nol semua dan
  menurunkan kunci lanjutan darinya. Ini memungkinkan satu peserta menentukan
  rahasia bersama secara sepihak.

Kita memakai *contributory* sebagai bawaan karena itulah yang dibutuhkan TLS 1.3.
Jika Anda memerlukan *non-contributory* (Signal, beberapa varian X3DH), tangkap
`AllZeroOutput` dan lanjutkan.

---

## Pertimbangan keamanan {#security-considerations}

`X25519.generate_secret_key()` mengisi larik tetap dari sistem operasi.
Kedua konstruktor kunci rahasia X25519 membersihkan tiga bit rendah dari byte
pertama, membersihkan bit tinggi dari byte terakhir, dan menyetel bit tertinggi
berikutnya. `X25519.diffie_hellman` memeriksa seluruh 32 byte setelah perkalian
skalar dan mengembalikan `X25519Error.AllZeroOutput` untuk hasil nol semua.

### Yang harus Anda tangani {#what-you-must-handle}

- **Penyimpanan kunci rahasia.** Skalar 32-byte yang di-clamp sama sensitifnya
  dengan kunci jangka panjang. Simpan di *keystore* yang aman; nolkan memori
  saat di-drop (lihat [`core.subtle`](/id/docs/stdlib/subtle) untuk `core.subtle.zeroize.secure_zero`).
- **KDF hilir.** Jangan pernah menggunakan `X25519SharedSecret` mentah sebagai
  kunci AEAD. Jalankan melalui HKDF dengan *salt* dan konteks *info* khusus
  protokol (lihat [`kdf`](/id/docs/stdlib/security/kdf)).
- **Pencegahan replay.** ECDH saja tidak mencegah serangan replay. Pasangkan
  dengan nonce atau nomor urut.
- **Autentikasi.** ECDH efemeral-efemeral memberikan kerahasiaan maju sempurna
  (*perfect forward secrecy*) TETAPI tanpa autentikasi. Gabungkan dengan tanda
  tangan (Ed25519 atau ML-DSA) jika Anda perlu memastikan siapa pihak lawan
  yang berbicara dengan Anda.

### Detail serangan titik berorde rendah {#low-order-point-attack-in-detail}

Jika pihak lawan mengirimkan:

- Titik identitas (`u = 0`),
- Koordinat-`y` dari titik torsi 2, 4, atau 8, atau
- Salah satu dari 9 koordinat-u "berorde kecil" tertentu yang tercantum di
  [Curve25519](https://cr.yp.to/ecdh.html),

maka `sk * peer_pk` selalu sama dengan identitas, terlepas dari kunci rahasia
Anda. Itu berarti rahasia bersama identik untuk setiap peserta — penyerang tahu
nilainya.

`diffie_hellman` kita menghitung hasilnya, memeriksanya terhadap pola nol
semua, dan mengembalikan `AllZeroOutput` sehingga *handshake* gagal dengan aman.

### DH tanpa autentikasi — separuh yang hilang {#unauthenticated-dh-the-missing-half}

X25519 menyediakan **kerahasiaan** (penyerang tidak dapat mengetahui rahasia
bersama) tetapi BUKAN **autentikasi** (penyerang dapat menyamar sebagai pihak
lawan melalui serangan *man-in-the-middle*). Protokol nyata memasangkan ECDH
dengan:

- **Kunci efemeral yang ditandatangani sertifikat** (TLS 1.3 dengan
  `CertificateVerify`).
- **Kunci identitas pra-bagi** (Signal, Noise).
- **Verifikasi TOFU / sidik jari** (SSH known-hosts).

Primitif `X25519` saja adalah satu lapisan dari tumpukan autentikasi yang lebih
besar. Jangan gunakan secara telanjang kecuali kedua sisi sudah memiliki
saluran terautentikasi.

---

## Vektor uji — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Nilai-nilai ini berasal dari RFC 7748 dan memberikan hasil yang diharapkan untuk
perkalian skalar. Operasi *clamping* yang tersedia dapat diuji secara terpisah.

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/ecc/ed25519.vr`   | Tanda tangan Ed25519 pure-Verum (RFC 8032) |
| `core/security/ecc/p256.vr`      | ECDH & ECDSA NIST P-256 pure-Verum (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | ECDH tangga Montgomery Curve25519 / X25519 (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI pure-Verum sesuai RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Operasi grup BLS12-381 pure-Verum, pairing Ate optimal, tanda tangan IETF & ambang |

## Modul terkait {#related-modules}

- [`core.security.pq.ml_kem`](/id/docs/stdlib/security/pq) — pasangkan dengan
  X25519 untuk PQ-hibrid `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/id/docs/stdlib/security/kdf) — selalu proses
  lanjutan rahasia bersama melalui HKDF.
- [`core.subtle`](/id/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero` untuk membersihkan
  memori skalar; `core.subtle.constant_time.constant_time_eq` jika Anda membandingkan kunci publik.
- [`core.net.tls`](/id/docs/stdlib/net/tls/) — memakai X25519 pada key_share
  *handshake* TLS 1.3.

## Referensi {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — key_share TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [Proyek fiat-crypto](https://github.com/mit-plv/fiat-crypto) — riset sintesis aritmetika medan terverifikasi
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Recommendations for Discrete Logarithm-based Cryptography

---

## ECVRF — Verifiable Random Function (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF adalah fungsi acak semu yang "dapat diverifikasi": pemegang kunci rahasia
menghasilkan keluaran unik untuk masukan apa pun beserta *bukti* kebenarannya;
siapa saja yang memiliki kunci publik dapat memeriksa bukti tersebut. Keluaran
tidak dapat dipalsukan dan bersifat acak semu bahkan relatif terhadap kunci
publik.

### Di mana VRF digunakan {#where-vrfs-are-used}

* **Pemilihan pemimpin yang adil** — pengusul blok dipilih oleh VRF di atas
  *seed* ronde. Kepemimpinan dapat diverifikasi tetapi tidak dapat diprediksi
  sebelumnya.
* **Sortisi** dalam komite berbobot taruhan (*stake-weighted*) (Algorand, drand).
* **Anti-enumerasi di DNS** — NSEC5 menggunakan VRF untuk menyembunyikan
  himpunan eksistensi rekaman zona.
* **Lotre / distribusi VRF-NFT** — keacakan on-chain yang dapat dibuktikan adil.

### Ciphersuite {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — grup Edwards25519 + hash
SHA-512 + hash-to-curve *try-and-increment*. Ini adalah ciphersuite ECVRF
standar yang disediakan oleh `core.security.ecc.vrf`.

### Ukuran jaringan {#wire-sizes}

| Objek | Ukuran |
|--------|------|
| Kunci rahasia (= seed Ed25519) | 32 B |
| Kunci publik | 32 B |
| Bukti π (Γ‖c‖s = 32+16+32) | 80 B |
| Keluaran β (SHA-512 dari pengkodean Γ kanonis) | 64 B |

### Penggunaan ulang kunci dengan Ed25519 {#key-reuse-with-ed25519}

sk 32-byte **adalah** seed Ed25519 bit-demi-bit; pk 32-byte **adalah** kunci
publik Ed25519 bit-demi-bit. Pemisahan domain berasal dari tag suite ECVRF
(`0x03`) yang diawalkan di setiap hash internal, sehingga satu kunci akun
melayani kedua protokol tanpa pemalsuan lintas-protokol (RFC 9381 §3 menyetujui
penggunaan ganda ini).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Buktikan — deterministik; (sk, alpha) sama → (proof, β) sama.
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — acak semu)

// Verifikasi — penolakan mode ketat (s ≥ L, Γ di luar kurva, pk berorde rendah)
// muncul sebagai VrfError bertipe.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Penarikan numerik dalam [0, modulus) — bebas bias melalui penolakan.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Determinisme {#determinism}

Seperti penandatanganan Ed25519, pembuktian ECVRF bersifat **sepenuhnya
deterministik**. Tidak ada keacakan baru pada waktu pembuktian. Nonce
deterministik diturunkan dari `sk` dan `alpha` melalui SHA-512 (RFC 9381 §5.4.2.2).

### Referensi {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Riwayat draf IRTF CFRG — `draft-irtf-cfrg-vrf-15` (resmi menjadi RFC 9381 bebas ralat).

---

## BLS12-381 — tanda tangan ambang ramah-pairing {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 adalah kurva eliptik ramah-pairing yang diadopsi oleh protokol modern
yang memerlukan tanda tangan pendek ditambah komposisi ambang/agregat: Eth2 PoS,
Drand, Filecoin, Zcash Sapling/Orchard, sertifikat ringkas Algorand, Chia.

### Ringkasan kurva {#curve-summary}

* Medan prima 𝔽_p dengan p ≈ 2³⁸¹ (keamanan klasik ~128-bit).
* G1: subgrup berorde prima dari E(𝔽_p) berorde r ≈ 2²⁵⁵. Titik terkompresi: **48 B**.
* G2: subgrup berorde prima dari E'(𝔽_p²) dengan orde r yang sama. Titik terkompresi: **96 B**.
* GT: akar satuan ke-r dalam 𝔽_p¹². Target pairing. **576 B** (12 × 48 B).
* Pairing e: G1 × G2 → GT (optimal-Ate, loop Miller ~64-bit).

### Dua ciphersuite {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // pubkey G1 (48 B), sig G2 (96 B) — bawaan Eth2 / Drand
    | MinSig;   // pubkey G2 (96 B), sig G1 (48 B) — Filecoin StorageMarket
```

Draf IETF menetapkan keduanya. `MinPk` adalah kanonis untuk BFT validator
ambang + multi-sig (setiap rantai set-validator modern menggunakannya).
`MinSig` adalah kanonis di tempat tanda tangan individual mendominasi.

Mencampur suite dalam satu agregat memicu `BlsError.AggregateMismatch` pada
waktu eksekusi — aturan utama yang mencegah sebagian besar bug BLS di produksi.

### Permukaan API {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Pembuatan kunci.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Tandatangani + verifikasi.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Multi-sig (semua menandatangani m yang sama). PoP diperlukan terlebih dahulu.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Aggregate-verify (masing-masing penanda tangan memiliki pesan sendiri).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`, yang
memungkinkan asersi kesetaraan langsung (`==` / `!=`) dan diagnostik terformat
di seluruh delapan varian galat tersebut.

### Ambang (Shamir t-dari-n) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Gabungkan ≥ t bagian menjadi tanda tangan penuh di bawah kunci publik grup.
// Interpolasi Lagrange dalam 𝔽_r di atas ID bagian yang berbeda.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash-to-curve {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` dan `G2Point.hash_to_curve(msg, dst)`
mengimplementasikan RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. Tag DST dipatok
oleh `BlsCipherSuite.dst()` sesuai draf IETF §4.2.3.

### Implementasi pure-Verum {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` adalah implementasi lengkap **100% pure-Verum**
tanpa FFI, tanpa shim C/C++, dan tanpa intrinsik yang tidak terdaftar:

- **Aritmetika medan & menara**: aritmetika Montgomery CIOS limb 32-bit di atas
  `UInt64` (12 limb untuk `F_p`, 8 limb untuk `F_r`) dan menara ekstensi lengkap
  `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Hukum grup & pemeriksaan subgrup**: rumus penjumlahan `E_1` / `E_2`
  projektif lengkap, pemeriksaan keanggotaan subgrup `G1` / `G2` cepat, dan
  hash-to-curve SSWU RFC 9380 dengan pemetaan 11-isogeni / 3-isogeni serta
  pembersihan kofaktor.
- **Pairing & tanda tangan**: pairing Ate optimal (`pairing`) dan multi-pairing
  (`multi_pairing`) dengan eksponensiasi akhir optimal, penandatanganan/verifikasi
  BLS draf-05 IETF, bukti kepemilikan (`prove_possession` / `verify_possession`),
  agregasi tanda tangan & kunci publik, serta rekonstruksi ambang Shamir
  `t`-dari-`n` (`threshold_combine`).
- **Eksekusi natif AOT Tingkat 1**: dekompresi titik (`G1Point.from_compressed`
  / `G2Point.from_compressed`), pairing Ate optimal, multi-pairing, dan
  bilinearitas berjalan secara natif di AOT Tingkat 1 maupun Tingkat 0, tanpa
  libc di luar ABI OS yang terdokumentasi.

### Referensi {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — IETF BLS Signatures
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — Penetapan parameter BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Hashing to Elliptic Curves
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — trik anti-rogue-key
