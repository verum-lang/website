---
sidebar_position: 8
title: pq — pasca-kuantum (ML-KEM, ML-DSA, SPHINCS+)
description: NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — KEM dan tanda tangan pasca-kuantum.
status: partial
status_detail: "Ring 5 (domain). Implementasi Verum murni FIPS 203 ML-KEM, FIPS 204 ML-DSA, dan FIPS 205 SLH-DSA; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} lulus di bawah interpreter, dengan kesetaraan AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/id/docs/stdlib/security/pq"
---

# `core.security.pq` — kriptografi pasca-kuantum {#core-security-pq-post-quantum-cryptography}

**Ring 5 (`domain`) — Enkapsulasi kunci dan tanda tangan pasca-kuantum NIST Verum murni**

:::info{title="Implementasi Verum murni"}

Ketiga standar pasca-kuantum NIST—**ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204),
dan **SLH-DSA / SPHINCS+** (FIPS 205, seluruh 12 set parameter SHA-2 dan SHAKE)—
diimplementasikan langsung dalam Verum murni di dalam `core/security/pq/` di atas modul
SHA-2, SHA-3, SHAKE, dan CSPRNG milik Verum, tanpa shim C/C++ dan tanpa
intrinsik runtime yang tidak terdaftar.

:::


## Mulai cepat {#quick-start}

Jalankan siklus lengkap pembuatan kunci, enkapsulasi, dan dekapsulasi ML-KEM-768 FIPS 203 secara deterministik dalam Verum murni:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Mengapa pasca-kuantum sekarang? {#why-post-quantum-now}

Kriptografi kunci-publik klasik (RSA, ECDH, ECDSA) diamankan oleh
sulitnya faktorisasi bilangan bulat dan logaritma diskret.
**Algoritma Shor**, yang dijalankan pada komputer kuantum yang cukup besar,
menyelesaikan keduanya dalam waktu polinomial. Belum ada komputer kuantum
semacam itu saat ini, tetapi:

- "Rekam sekarang, dekripsi nanti" — pihak lawan yang merekam jabat tangan TLS
  hari ini dapat mendekripsinya begitu komputer kuantum hadir.
  Data dengan masa kerahasiaan panjang (rekam medis, rahasia
  negara) sudah berisiko *hari ini*.
- NIST memfinalisasi tiga standar PQ pada Agustus 2024. Peramban dan
  CDN besar telah menerapkannya dalam produksi:
  - Chrome 131+ (bawaan X25519MLKEM768).
  - Cloudflare (penerapan luas di seluruh lalu lintas HTTPS).
  - Apple iMessage (peluncuran PQ3).

Verum menyertakan ketiga standar PQ NIST yang difinalisasi pada Agustus 2024:

| Standar | Tujuan | Peran |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, dahulu Kyber) | Mekanisme Enkapsulasi Kunci | Pengganti / hibrida ECDH klasik |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, dahulu Dilithium) | Tanda Tangan Digital | Pengganti RSA / ECDSA klasik |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, dahulu SPHINCS+) | Tanda Tangan Digital | Lindung nilai terhadap terobosan struktur aljabar pada ML-DSA — keamanan hanya bertumpu pada ketahanan tumbukan hash |

## Kapan saya membutuhkan kripto PQ? {#when-do-i-need-pq-crypto}

Saat ini, untuk protokol yang memerlukan perlindungan rekam-sekarang-dekripsi-nanti (*harvest-now-decrypt-later*):
komposisikan pertukaran kunci **hibrida** `X25519 + ML-KEM-768` menggunakan
`core.security.ecc.x25519`, `core.security.pq.ml_kem`, dan
`core.security.kdf.hkdf` (catatan: `core.net.tls` / `core.net.tls13`
saat ini menegosiasikan `X25519` dan `Secp256r1` klasik dan belum
menghubungkan `X25519MLKEM768` ke dalam jabat tangan TLS 1.3).

Hibrida berarti: jalankan X25519 DAN ML-KEM-768 secara bersamaan, gabungkan
kedua rahasia bersama melalui HKDF. Tetap aman selama SALAH SATU skema bertahan —
perlindungan ganda terhadap keduanya:

- Terobosan klasik terhadap ML-KEM (skema PQ lebih baru dan lebih sedikit dikaji).
- Terobosan kuantum terhadap X25519 (ancaman jangka panjang).

Untuk tanda tangan pada sertifikat / pembaruan perangkat lunak: ekosistemnya
masih dalam masa transisi. ML-DSA telah disetujui FIPS tetapi masih sangat sedikit rantai X.509
yang menggunakannya saat ini (kompresi / ukuran sertifikat menjadi hambatan
penerapan). Gunakan untuk autentikasi antarlayanan internal tempat Anda
mengendalikan kedua sisi; tunda untuk PKI publik hingga ekosistem CA mengejar ketertinggalan.

## Arsitektur: Verum murni {#architecture-pure-verum}

Ketiga modul pasca-kuantum diimplementasikan langsung dalam Verum murni tanpa
lapisan antara C/C++ dan tanpa ketergantungan FFI eksternal:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 dengan aritmetika polinomial NTT di atas `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) dan `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 dengan aritmetika NTT, pencuplikan penolakan (rejection sampling), penandatanganan berpagar/deterministik, dan penandatanganan/verifikasi terikat-konteks.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA di seluruh 12 set parameter (SHA-2 dan SHAKE, `s`/`f`) menggunakan konstruksi treehash yang sepenuhnya iteratif tanpa rekursi.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### Apa itu ML-KEM? {#what-is-ml-kem}

**Key Encapsulation Mechanism** (KEM) adalah varian dua pesan dari
enkripsi kunci publik:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss` adalah rahasia bersama (32 bita untuk ML-KEM). Setelah satu putaran pengiriman
PK dan satu putaran CT, kedua pihak memiliki `ss`. Tidak seperti ECDH, mekanisme ini
bersifat asimetris — hanya pemegang `sk_A` yang dapat mendekapsulasi.

### Set parameter {#parameter-sets}

FIPS 203 §8 mendefinisikan tiga set parameter:

| Varian | Kategori NIST | Keamanan | PK | SK | CT | Penggunaan |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Kategori 1 | ~128-bit | 800 B | 1632 B | 768 B | Terbatas ukuran |
| ML-KEM-768 | Kategori 3 | ~192-bit | 1184 B | 2400 B | 1088 B | **Bawaan yang direkomendasikan** (TLS) |
| ML-KEM-1024 | Kategori 5 | ~256-bit | 1568 B | 3168 B | 1568 B | Margin keamanan tinggi |

Hibrida TLS 1.3 / QUIC `X25519MLKEM768` menggunakan varian menengah
karena menyeimbangkan margin keamanan dengan lebar pita jabat tangan.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Konstanta panjang
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Operasi
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // panjang = variant.public_key_len()
    public secret_key: List<Byte>,    // panjang = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // panjang = variant.ciphertext_len()
    public shared_secret: List<Byte>, // panjang = selalu 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Titik masuk internal FIPS 203 deterministik (untuk uji jawaban-diketahui):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Metode pembantu pada varian:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // selalu 32
}
```

### Galat {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // jarang — hanya untuk masukan cacat bentuk
```

Catatan: pada penerapan yang benar, **dekapsulasi tidak pernah gagal untuk
ciphertext yang benar-benar tidak valid**. ML-KEM aman terhadap IND-CCA2 melalui
transformasi Fujisaki-Okamoto; ciphertext penyerang menghasilkan
rahasia bersama "penolakan implisit" deterministik yang akan digunakan oleh rekan,
yang berujung pada ketidakcocokan autentikasi di hilir alih-alih
galat yang dapat diamati. Ini melindungi dari oracle chosen-ciphertext.

### Mulai cepat — perjalanan bolak-balik PQ-KEM lengkap {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice membuat pasangan kunci.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice memublikasikan alice.public_key; Bob mengambilnya.
    // … jaringan …

    // 3. Bob melakukan enkapsulasi terhadap PK milik Alice.
    //    Ia memperoleh: ciphertext untuk dikirim, dan rahasia bersama untuk disimpan.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … kirim bob_enc.ciphertext ke Alice …

    // 4. Alice melakukan dekapsulasi dengan kunci rahasianya.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### KEX hibrida PQ dengan X25519 {#pq-hybrid-kex-with-x25519}

Pola kanonis TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Klien mengiklankan share klasik DAN share PQ sekaligus.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// `key_share` klien yang dikirim melalui jaringan = ecdh_pk || pq_kp.public_key

// Server menerima, melakukan enkapsulasi, dan mengirim balik kedua share:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Gabungkan: rahasia bersama "hibrida" adalah ecdh_ss || pq_ss, lalu diproses HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Aplikasi yang membutuhkan kesepakatan kunci pasca-kuantum hibrida dapat
menghubungkan komposisi ini secara langsung di atas `X25519`, `ml_kem`,
dan `hkdf_sha256` (jabat tangan TLS 1.3 bawaan di `core.net.tls` saat ini
menegosiasikan `X25519` dan `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### Apa itu ML-DSA? {#what-is-ml-dsa}

Skema tanda tangan digital. Alice menandatangani pesan dengan kunci
rahasianya; siapa pun yang memegang kunci publiknya dapat memverifikasi tanda tangan tersebut. Berbeda dengan
ECDH/ML-KEM (rahasia bersama antara dua pihak), tanda tangan memiliki
*keterverifikasian publik*.

### Set parameter {#parameter-sets-1}

FIPS 204 §3.6:

| Varian | Kategori NIST | Keamanan | PK | SK | Sig | Penggunaan |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Kategori 2 | ~128-bit | 1312 B | 2560 B | 2420 B | Terbatas ukuran |
| ML-DSA-65 | Kategori 3 | ~192-bit | 1952 B | 4032 B | 3309 B | **Bawaan yang direkomendasikan** |
| ML-DSA-87 | Kategori 5 | ~256-bit | 2592 B | 4896 B | 4627 B | Margin keamanan tinggi |

Ukuran tanda tangan jauh lebih besar daripada skema klasik (tanda tangan ECDSA P-256 = 64
bita). Rantai sertifikat menimbulkan biaya lebar pita yang terasa — ini
adalah penghambat adopsi utama pada PKI publik saat ini.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Konstanta
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Operasi
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Perhatikan bahwa `ml_dsa_verify` mengembalikan `Result<Bool, PqError>`:

- `Result.Ok(true)` — tanda tangan valid.
- `Result.Ok(false)` — tanda tangan tidak valid (termasuk panjang tanda tangan salah atau konteks lebih panjang dari 255 bita).
- `Result.Err(PqError.InvalidKeyLength { ... })` — panjang kunci publik salah.

### Contoh cepat {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Penanda tangan
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Pemverifikasi (pihak terpisah, sudah memegang kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Penandatanganan berpagar (hedged signing) {#hedged-signing}

FIPS 204 §6 mendefinisikan tanda tangan **deterministik** dan **berpagar (hedged)**.
`ml_dsa_sign` milik Verum menggunakan penandatanganan berpagar: setiap
tanda tangan mencuplik keacakan baru dari CSPRNG runtime,
yang digabungkan dengan hash pesan. Hal ini melindungi dari serangan
injeksi kesalahan pada tanda tangan deterministik sambil mempertahankan
properti keamanan kedua mode.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### Apa itu SPHINCS+ {#what-is-sphincs}

Skema tanda tangan digital *berbasis hash tanpa status (stateless hash-based)*. Keamanan bertumpu
pada **ketahanan tumbukan + ketahanan second-preimage** dari
fungsi hash yang mendasarinya — dan tidak ada yang lain. Tanpa struktur
aljabar, tanpa asumsi kisi (lattice), tanpa masalah teori bilangan.

Hal ini menjadikan SPHINCS+ opsi PQ paling konservatif yang tersedia:
algoritma kuantum yang diketahui (varian Grover dan Brassard) membatasi
serangan pada faktor kerja generik O(2^(n/2)), yang merupakan batas
bawah yang sama dengan yang dihadapi setiap primitif berbasis hash. Jika kriptanalisis kisi
berkembang lebih cepat dari perkiraan dan ML-DSA runtuh, SPHINCS+ adalah
cadangan yang tidak berbagi mode kegagalan tersebut.

### Pertukaran vs ML-DSA {#trade-offs-vs-ml-dsa}

| Properti | SPHINCS+ | ML-DSA |
|---|---|---|
| Kunci publik | 32–64 B | 1,3–2,6 KB |
| Kunci rahasia | 64–128 B | 2,5–4,9 KB |
| Tanda tangan | 7,8–49,9 KB | 2,4–4,6 KB |
| Throughput penandatanganan | lambat (~3–100 ms) | cepat (~0,5–2 ms) |
| Throughput verifikasi | cepat (~30–200 µs) | cepat (~50–200 µs) |
| Asumsi keamanan | hanya ketahanan tumbukan hash | kisi (M-LWE / M-SIS) |

Sebagian besar penerapan produksi menggunakan ML-DSA sebagai tanda tangan utama
dan SPHINCS+ sebagai lindung nilai — misalnya sertifikat hibrida X.509
yang ditandatangani silang dengan kedua skema. Aplikasi diperbolehkan
mempercayai gabungannya; penyerang harus mematahkan keduanya.

### Dua belas set parameter {#twelve-parameter-sets}

Dua belas set parameter terstandarisasi (FIPS 205 §10.1 Tabel 2):

* **Keluarga hash** — SHA-2 atau SHAKE.
* **Tingkat keamanan** — 128 / 192 / 256 bit PQ.
* **Varian** — `s` (tanda tangan kecil, penandatanganan lebih lambat) atau `f` (penandatanganan cepat, tanda tangan lebih besar).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Pengakses ukuran per varian mencerminkan ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3, atau 5
    public fn is_fast(&self) -> Bool;          // true untuk varian `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Penandatanganan berpagar (bawaan) {#hedged-signing-default}

`slh_dsa_sign` bersifat berpagar (hedged) sesuai FIPS 205 Alg. 19/22: keacakan
`n`-bita baru (`opt_rand`) diambil dari `core.random.secure.secure_random_bytes(n)`
dan dimasukkan langsung ke `PRF_msg(SK.prf, opt_rand, M')`. Jika CSPRNG
mengembalikan kurang dari `n` bita, fungsi ini beralih ke `PK.seed` (mode
deterministik) — tanda tangan tetap valid; satu-satunya yang hilang adalah ketahanan
terhadap injeksi kesalahan. Titik masuk deterministik (`slh_dsa_sign_deterministic`)
serta terikat-konteks (`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`)
juga diekspor.

### Kapan memilih varian yang mana {#when-to-choose-which-variant}

| Skenario | Direkomendasikan |
|---|---|
| Anggaran kunci publik on-chain sangat kecil; tanda-tangan-sekali | `SlhDsaSha2_128s` |
| Penandatanganan cepat untuk streaming log ber-throughput tinggi | `SlhDsaSha2_128f` |
| Batas bawah PQ 256-bit tingkat atas; tanda-tangan-sekali-verifikasi-berkali | `SlhDsaSha2_256s` |
| Tumpukan kripto serba-SHAKE | `SlhDsaShake_*` yang sesuai |

---

## Pertimbangan keamanan {#security-considerations}

### Penolakan implisit pada ML-KEM {#implicit-rejection-in-ml-kem}

`decapsulate` milik ML-KEM **tidak pernah** mengembalikan galat "ciphertext tidak valid"
secara bersih untuk masukan yang terbentuk dengan benar dan berpanjang tepat.
Penyerang yang mengirimkan ciphertext sampah tetap menerima kembali
rahasia bersama deterministik — tepatnya `Hash(sk, ct)` — yang
tidak dapat mereka prediksi tanpa sk.

Ini merupakan properti kunci transformasi Fujisaki-Okamoto: penggunaan
rahasia bersama yang "salah" di hilir berujung pada kegagalan autentikasi
jauh dari dekapsulasi, sehingga tidak memberi informasi apa pun kepada penyerang untuk
dipelajari.

Protokol Anda harus tetap menggunakan rahasia bersama yang dikembalikan dan
membiarkan autentikasi AEAD normal gagal. **Jangan** memperlakukan secara khusus
ciphertext yang "tampak salah" dengan menolaknya lebih awal — hal itu membocorkan
informasi.

### Penyimpanan kunci {#key-storage}

- Kunci rahasia ML-KEM berukuran 1,6–3,2 KiB — bukan satu nilai padat tunggal seperti
  skalar ECDH 32-bita. Simpan dengan hati-hati; jangan menukar potongan-potongannya
  dengan kunci lain.
- Kunci rahasia ML-DSA berukuran 2,5–4,9 KiB.
- Hapus memori saat drop; utamakan penyimpanan kunci berbasis perangkat keras untuk kunci jangka panjang.

### Saluran samping {#side-channels}

- Ketiga skema diimplementasikan dalam Verum murni dengan disiplin
  constant-time; operasi kisi dan pohon hash menghindari percabangan berdasarkan bit
  rahasia.
- Perkalian polinomial (jalur panas) menggunakan transformasi teoretis
  bilangan (NTT) yang secara bawaan bersifat constant-time.
- Nol tabel yang diindeks oleh bit rahasia.

### Hibrida dengan klasik — direkomendasikan {#hybrid-with-classical-recommended}

Belum ada satu pun skema PQ yang telah melalui pengawasan kriptanalisis puluhan tahun
seperti RSA / ECC. Konsensus komunitas (NIST, IETF, Chrome,
Cloudflare, …) adalah menerapkan **hibrida** untuk masa mendatang yang dapat diperkirakan.
Bahkan jika terobosan terhadap ML-KEM ditemukan, kaki X25519 klasik
tetap menjaga jabat tangan tetap aman.

Komposisikan `X25519` + `ml_kem` + `hkdf_sha256` setiap kali protokol memerlukan
pertukaran kunci hibrida (`core.net.tls` saat ini menegosiasikan `X25519` dan
`Secp256r1` klasik).

### Pemutaran ulang tanda tangan {#signature-replay}

ML-DSA menyediakan *nir-penyangkalan* atas siapa yang menandatangani pesan, tetapi BUKAN
pencegahan pemutaran ulang (replay). Selalu sertakan pengenal unik (nonce,
stempel waktu, nomor urut) di dalam pesan yang ditandatangani jika pemutaran ulang menjadi
perhatian.

---

## Karakteristik performa {#performance-characteristics}

Ketiga skema dieksekusi melalui implementasi NTT, SHA-2, dan SHA-3/SHAKE
Verum murni tanpa pustaka C eksternal. Operasi ML-KEM berjalan dalam
sub-milidetik pada kode natif (beberapa kali lebih lambat daripada X25519
ECDH); penandatanganan ML-DSA memiliki latensi yang bervariasi akibat
perulangan pencuplikan penolakan; varian SLH-DSA `f` mengoptimalkan latensi
penandatanganan dengan ukuran tanda tangan yang lebih besar, sedangkan varian
`s` meminimalkan ukuran tanda tangan.

## Vektor uji {#test-vectors}

Vektor jawaban-diketahui ACVP NIST yang diterbitkan mencakup ML-KEM, ML-DSA,
dan SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Direktori uji kesesuaian berada di bawah `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa`, dan `core-tests/security/pq/sphincs_plus`
(lulus di bawah interpreter; kesetaraan AOT native dilacak secara terpisah).

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 set parameter |
| `core/security/pq/mod.vr`          | Ekspor ulang publik |

## Modul terkait {#related-modules}

- [`core.security.ecc.x25519`](/id/docs/stdlib/security/ecc) — pasangkan
  dengan ML-KEM untuk KEX hibrida PQ.
- [`core.security.kdf.hkdf`](/id/docs/stdlib/security/kdf) — gabungkan
  rahasia bersama hibrida melalui HKDF.
- [`core.net.tls`](/id/docs/stdlib/net/tls/) — transpor TLS 1.3 (saat ini menegosiasikan `X25519` dan `Secp256r1`).

## Referensi {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — desain hibrida TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
