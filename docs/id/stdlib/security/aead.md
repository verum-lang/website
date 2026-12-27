---
sidebar_position: 6
title: "aead — Sandi AEAD (AES-GCM, ChaCha20-Poly1305)"
description: "Enkripsi terautentikasi dengan data terkait. AES-128/256-GCM dan ChaCha20-Poly1305. Lapisan AEAD yang digunakan oleh TLS 1.3 dan QUIC."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementasi AES-GCM dan ChaCha20-Poly1305 pure-Verum. Rangkaian pengujian belum terverifikasi dalam inventaris kesesuaian; pengujian known-answer pada interpreter lulus sementara AOT native masih memiliki keterbatasan penurunan field array byte terkemas."
locale: "id"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/id/docs/stdlib/security/aead"
---

# `core.security.aead` — enkripsi terautentikasi {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — Enkripsi terautentikasi pure-Verum dengan data terkait**

## Mulai cepat {#quick-start}

Segel dan buka pesan menggunakan `chacha20_poly1305_seal` / `chacha20_poly1305_open`, serta verifikasi bahwa perusakan pada data terkait (AAD) akan menggagalkan autentikasi:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // Perusakan pada AAD menggagalkan autentikasi secara bersih
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## Apa itu AEAD dan mengapa hal ini penting? {#what-is-aead-and-why-does-it-matter}

**AEAD** adalah singkatan dari **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (Enkripsi Terautentikasi dengan Data Terkait). Ini adalah cara modern yang *wajib* digunakan untuk
mengenkripsi data yang mungkin diubah saat transit.

Sebuah skema AEAD melakukan tiga hal dalam satu pemanggilan:

1. **Mengenkripsi** teks biasa → teks sandi (menggunakan kunci bersama + nonce
   unik).
2. **Mengautentikasi** teks sandi — menghasilkan tag pendek (16 byte)
   yang diperiksa oleh penerima.
3. **Mengautentikasi data terkait (AAD)** — byte tambahan yang
   *tidak* dienkripsi tetapi *dicakup* oleh tag (header paket,
   metadata perutean, …).

Jika teks sandi atau AAD dimodifikasi saat transit, dekripsi gagal
secara bersih dengan galat `TagMismatch` — teks biasa tidak pernah terekspos.
Hal ini mencegah seluruh kelas serangan:

- **Pembalikan bit (bit-flipping)** pada teks sandi (serangan mode CTR klasik).
- Serangan **padding-oracle** (serangan mode CBC klasik).
- Serangan **chosen-ciphertext** secara umum.

TLS 1.3 (RFC 8446) mewajibkan AEAD. QUIC (RFC 9001) mewajibkan AEAD.
Cipher-suite CBC "encrypt-then-MAC" lama milik TLS 1.2 sudah
ditinggalkan karena berupa tempelan AEAD yang sering salah mengimplementasikan
verifikasi MAC secara halus di banyak implementasi.

Jika Anda mengenkripsi data yang akan disimpan atau dikirimkan: gunakan
AEAD. Bukan AES mentah + HMAC mentah. Bukan CBC + HMAC-then-encrypt.
Selalu gunakan AEAD.

## Dua AEAD, satu bentuk API {#two-aeads-one-api-shape}

```text
┌────────────────────────────────────────────────────────────────────┐
│                    API AEAD (bentuk sama untuk keduanya)           │
│                                                                    │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                           │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>          │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag       │
│  *_open(key, iv, aad, sealed, &mut pt)                             │
└────────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Pure Verum        │              │  Pure Verum (ARX)        │
   │  Bawaan TLS/QUIC   │              │  Perangkat lunak konstan │
   └────────────────────┘              └──────────────────────────┘
```

Kedua AEAD mengekspos kontrak `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)` yang sama, dengan
mengembalikan `Result<(), GcmError>` untuk AES-GCM dan
`Result<(), AeadError>` untuk ChaCha20-Poly1305.

## AEAD mana yang harus saya gunakan? {#which-aead-should-i-use}

| Skenario | Rekomendasi |
|---|---|
| Server dengan AES-NI, mengenkripsi secara massal | AES-128-GCM atau AES-256-GCM |
| Klien seluler, sensitif terhadap baterai | ChaCha20-Poly1305 |
| Sistem tertanam tanpa akselerasi AES | ChaCha20-Poly1305 |
| Anda membutuhkan keamanan jangka panjang (50+ tahun) | AES-256-GCM |
| Anda menyimpan data saat diam (at rest) | keduanya cocok — AES-256-GCM umum dipakai |
| Interop dengan TLS 1.3 | dinegosiasikan saat jabat tangan |
| Interop dengan QUIC | mewarisi negosiasi TLS 1.3 |

Jika ragu, **ikuti apa yang direkomendasikan spesifikasi protokol**. Untuk
desain baru tanpa batasan protokol, **AES-128-GCM pada host dengan
AES-NI, ChaCha20-Poly1305 pada host tanpa akselerasi tersebut** — yang memang
dinegosiasikan TLS 1.3 dalam praktiknya.

## Tiga aturan keras — baca dua kali {#the-three-hard-rules-read-twice}

1. **Jangan pernah menggunakan ulang nonce dengan kunci yang sama.** Sekali pun jangan. Penggunaan ulang
   nonce merusak baik AES-GCM maupun ChaCha20-Poly1305 secara *katastropik*
   — penyerang dapat memulihkan kunci autentikasi dan memalsukan
   pesan sesuka hati. Pustaka standar menyediakan AES-GCM dan
   ChaCha20-Poly1305; skema tahan penyalahgunaan nonce seperti
   AES-GCM-SIV dan XChaCha20-Poly1305 dengan nonce diperpanjang saat ini belum
   disediakan. Untuk setiap sandi yang tersedia, nonce harus **unik per
   (kunci, pesan)**.

2. **Jangan pernah memotong tag.** Tag 16-byte penuh merupakan
   jaminan autentikasi. Memotongnya menjadi 8 atau 12 byte
   secara drastis melemahkan batas keamanan pemalsuan.

3. **Jangan pernah mengekspos teks biasa parsial dari dekripsi yang gagal.**
   Pustaka sudah menegakkan hal ini: `decrypt` memverifikasi tag *sebelum*
   mengungkap teks biasa apa pun. Jika Anda memanggil primitif tingkat lebih rendah
   secara langsung, Anda harus menjaga invarian ini.

Ini bukan kekhasan Verum — ini adalah aturan universal AEAD.
Setiap penerapan AEAD yang aman mematuhinya.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### Apa itu AES-GCM? {#what-is-aes-gcm}

AES-GCM memasangkan AES dalam **mode Counter** (untuk kerahasiaan) dengan
**GHASH** (MAC hash polinomial di atas GF(2^128)). Didefinisikan dalam
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Distandardisasi di TLS sejak versi 1.2 dan wajib di TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — bentuk identik; kuncinya adalah &AesKey256 (32 byte)
```

### IV 12-byte — konvensi TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

API kami **hanya** menerima IV 12-byte. NIST SP 800-38D juga mengizinkan
IV dengan panjang sembarang melalui derivasi internal `GHASH(IV || 0^s || len(IV))`,
tetapi:

- IV 12-byte menggunakan konstruksi langsung `J_0 = IV || 0x00000001`
  (lebih cepat, lebih sederhana).
- Setiap protokol modern (TLS 1.3, QUIC, bahan sumber GCM-SIV,
  IPsec ESP) menstandardisasi pada 12 byte.
- Panjang IV non-standar merupakan jebakan penyalahgunaan: derivasi GHASH cadangan
  memakan satu blok AES-ECB ekstra dan mengaburkan model keunikan
  nonce.

Dengan hanya mengekspos jalur 12-byte, kami membuat penggunaan ulang nonce lebih sulit
terjadi secara tidak sengaja.

### Contoh cepat {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Segel (Seal)
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … kirim ct + tag (serta aad) melalui jaringan …

    // Buka (Open)
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 byte, dari penyimpanan kunci Anda
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// API encrypt/decrypt identik dengan Aes128Gcm
```

### Algoritme — untuk kalangan profesional {#algorithm-for-professionals}

#### Penyiapan {#setup}

```
H    = E_K(0^128)                    # "sub-kunci hash" — kunci GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # pencacah awal (kasus IV 96-bit)
```

#### Enkripsi {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # mode counter dimulai pada J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # tag autentikasi
```

- `GCTR_K(counter, plain)` melakukan XOR terhadap plain dengan `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` adalah hash polinomial dalam GF(2^128) yang dikunci dengan H;
  polinomial reduksi `x^128 + x^7 + x^2 + x + 1`.

#### Dekripsi {#decrypt}

Verifikasi tag *terlebih dahulu*:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Perbandingan tag menggunakan
[`constant_time_eq`](/id/docs/stdlib/subtle) — penting untuk
mencegah serangan pewaktuan (timing attack) yang jika tidak akan memungkinkan penyerang memalsukan
tag byte demi byte.

### Bagian internal dan implementasi GHASH {#ghash-internals-and-implementation}

GHASH adalah hash universal Wegman-Carter dalam GF(2^128). Untuk setiap
blok 16-byte, lakukan XOR ke akumulator, lalu kalikan
akumulator dengan `H` di GF(2^128). Polinomial reduksinya
direpresentasikan terbalik secara bit sebagai `0xE1` pada byte tinggi blok
16-byte — lihat `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` adalah implementasi **pure-Verum** tanpa
shim C FFI dan tanpa bendera fitur akselerasi perangkat keras terpisah.
Karena sandi blok AES pure-Verum yang mendasarinya menggunakan tabel pencarian
S-box, utamakan `ChaCha20Poly1305` bila eksekusi perangkat lunak murni dalam
waktu konstan pada perangkat keras bersama diperlukan.

Untuk pembingkaian kawat pemanggilan tunggal (`ciphertext || tag`), modul ini
juga menyediakan `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal`, dan
`aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Apa itu? {#what-is-it}

Konstruksi AEAD RFC 8439 yang memasangkan ChaCha20 dengan Poly1305.
Keindahan desain ini:

- **Poly1305 adalah MAC sekali-pakai** — tetapi konstruksinya menurunkan
  kunci Poly1305 segar per pesan dari `ChaCha20(key, counter=0, nonce)`.
- Setiap pasangan (kunci, nonce) yang unik mendapatkan kunci Poly1305 independennya
  sendiri. Disiplin kunci sekali-pakai berjalan otomatis — Anda tidak perlu
  memikirkannya.
- Data dienkripsi dengan `ChaCha20(key, counter=1..N, nonce)`.
- Semuanya berjalan hanya dengan ADD, XOR, dan perkalian bilangan bulat pada
  primitif dasarnya. **Secara alami berjalan dalam waktu konstan di perangkat lunak.**

Inilah yang menjadikannya AEAD pilihan utama untuk perangkat seluler dan sistem tertanam.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Aliasing tipe nonce: `ChaChaNonce` dari `cipher/chacha20.vr` juga
merupakan `[Byte; 12]`, sehingga dapat digunakan secara bergantian dengan
tipe `[Byte; 12]` pada parameter AEAD.

### Contoh cepat {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Algoritme — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Turunkan kunci Poly1305 sekali-pakai dari blok ChaCha20 pertama.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Enkripsi teks biasa mulai dari counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Bangun masukan MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Hitung tag.
tag = Poly1305(poly_key, mac_data)
```

Verifikasi: hitung ulang `tag` dari ciphertext+AAD yang diterima,
bandingkan dengan tag dari jaringan menggunakan `constant_time_eq`, barulah
dekripsi dengan ChaCha20_XOR.

### Catatan implementasi {#implementation-notes}

`core.security.aead.chacha20_poly1305` berjalan sepenuhnya dalam pure-Verum
di atas `core.security.cipher.chacha20` dan `core.mac.poly1305`, tanpa
tabel pencarian dan tanpa bendera fitur akselerasi perangkat keras terpisah.
Untuk pembingkaian pemanggilan tunggal `ciphertext || tag`, gunakan
`chacha20_poly1305_seal` dan `chacha20_poly1305_open`.

### Vektor uji — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Pertimbangan keamanan — berlaku untuk kedua AEAD {#security-considerations-shared-by-both-aeads}

### Keunikan nonce — aturan #1 {#nonce-uniqueness-the-1-rule}

Baik AES-GCM maupun ChaCha20-Poly1305 **rusak secara katastropik** jika satu
pasangan (kunci, nonce) mengenkripsi dua pesan yang berbeda:

- Penyerang melakukan XOR pada kedua teks sandi dan memperoleh XOR dari kedua
  teks biasa — peretasan sandi aliran klasik.
- Lebih buruk lagi, penyerang dapat memulihkan kunci autentikasi dan memalsukan
  pesan sesuka hati untuk pasangan (kunci, nonce) tersebut.

Strategi untuk menjamin keunikan:

1. **Nonce berbasis pencacah (counter)** — pertahankan pencacah 64-bit per kunci,
   serialisasikan ke 8 byte rendah dari nonce 12-byte. Konstruksi TLS / QUIC yang paling
   umum.
2. **Nonce acak 96-bit** — ~2^48 nonce sebelum tumbukan batas ulang tahun
   (birthday-bound). Dapat diterima untuk beberapa miliar pesan per kunci.
3. **XOR dengan nomor urut (sequence number)** — TLS 1.3 sebenarnya melakukan XOR
   nomor urut rekamannya ke IV statis tetap per kunci. Ini bersifat
   deterministik namun tetap menjamin keunikan selama nomor urut
   tidak berputar kembali (wrap).

API Verum **tidak** menegakkan keunikan nonce — itu adalah tanggung jawab
pemanggil. Jika Anda ragu, periksa bagaimana protokol target Anda
melakukannya.

### Batas panjang pesan {#message-length-limits}

- **AES-GCM**: maks `2^36 - 32 = ~64 GiB` per pesan. Batas ini
  berasal dari pencacah 32-bit + ukuran blok 128-bit. Rotasikan kunci
  sebelum mendekati batas ini.
- **ChaCha20-Poly1305**: maks `2^38 - 64 = 274_877_906_880` byte (~256 GiB) per pesan (`(2^32 - 1) × 64`, karena pencacah `0` menurunkan kunci Poly1305 sekali-pakai).

Dalam praktiknya, TLS 1.3 merotasikan kunci *jauh* di bawah batas ini
(setiap 2^24 ≈ 16 juta rekaman).

### Pemalsuan tag {#tag-forgery}

Kedua AEAD memiliki tag 128-bit. Pemalsuan memerlukan rata-rata 2^128 tebakan —
tidak layak secara komputasi. Jangan dipotong.

### Semantik data terkait terautentikasi (AAD) {#authenticated-associated-data-aad-semantics}

- AAD diautentikasi tetapi **tidak dienkripsi**. AAD mengalir secara
  terbuka.
- Penggunaan umum: header protokol (tipe rekaman TLS, nomor paket
  QUIC, metadata perutean).
- AAD + teks biasa terikat secara kriptografis. Mengubah salah satunya
  tanpa kunci → `TagMismatch`.

JANGAN menaruh rahasia di dalam AAD. Itu adalah teks biasa.

### Kapan ChaCha20-Poly1305 sedikit lebih aman {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 memiliki satu keunggulan arsitektural atas AES-GCM: ia
TIDAK memerlukan implementasi AES waktu-konstan (yang sulit dicapai
di perangkat lunak). Pada platform tanpa AES-NI, AES referensi
menjadi jalur yang rentan terhadap pewaktuan cache; ChaCha20 secara alami
aman terhadap pewaktuan.

Karena alasan ini, AWS merekomendasikan ChaCha20-Poly1305 untuk enkripsi
sisi klien pada perangkat seluler, dan Google sangat mengutamakannya untuk
QUIC di Android.

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## Modul terkait {#related-modules}

- [`core.security.cipher.aes`](/id/docs/stdlib/security/cipher#aes) — sandi blok yang mendasarinya.
- [`core.security.cipher.chacha20`](/id/docs/stdlib/security/cipher#chacha20) — sandi aliran yang mendasarinya.
- [`core.mac.poly1305`](/id/docs/stdlib/mac#poly1305) — MAC sekali-pakai di dalam ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/id/docs/stdlib/subtle) — verifikasi tag waktu-konstan.
- [`core.security.kdf.hkdf`](/id/docs/stdlib/security/kdf) — biasanya digunakan untuk menurunkan kunci AEAD dari rahasia bersama.

## Referensi {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — antarmuka AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — cipher-suite TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — penggunaan AEAD TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — perlindungan paket QUIC
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
