---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Kode autentikasi pesan berkunci — keluarga HMAC-SHA-2 dan pengautentikasi satu kali Poly1305."
status: unverified
locale: "id"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/id/docs/stdlib/mac"
---

# `core.mac` — kode autentikasi pesan (berkunci) {#core-mac-message-authentication-codes-keyed}

## Apa itu MAC dan mengapa kita memerlukannya? {#what-is-a-mac-and-why-do-we-need-one}

**Message Authentication Code** (MAC) adalah tag berukuran tetap yang
dihitung dari:

- sebuah **pesan** (byte apa pun), dan
- sebuah **kunci rahasia** (dibagikan antara pengirim dan penerima).

Tag ini membuktikan dua hal kepada siapa pun yang memegang kunci yang sama:

1. **Keaslian** — pesan benar-benar berasal dari pihak yang memiliki kunci tersebut.
2. **Integritas** — pesan tidak diubah selama transit.

Tanpa MAC, penyerang yang dapat memodifikasi byte di jaringan dapat
memalsukan atau merusak pesan. TLS, QUIC, cookie HTTP, token API,
pembaruan perangkat lunak — semuanya mengandalkan MAC di balik layar.

### MAC vs. hash vs. tanda tangan {#mac-vs-hash-vs-signature}

Pemula sering tertukar di antara ketiganya. Perbedaannya penting:

| Skema | Rahasia? | Pemverifikasi publik? | Penggunaan |
|---|---|---|---|
| Hash (SHA-256) | Tanpa kunci | Siapa saja dapat menghitung | Checksum, identitas berkas |
| MAC (HMAC) | Rahasia bersama | Hanya pemegang kunci | Integritas rekaman TLS, cookie |
| Tanda tangan (Ed25519) | Kunci privat (penanda tangan), kunci publik (pemverifikasi) | Siapa saja dengan kunci publik | Tanda tangan sertifikat, penandatanganan perangkat lunak |

Gunakan MAC ketika **kedua** belah pihak berbagi rahasia. Gunakan tanda tangan
ketika **hanya penanda tangan** yang boleh menghasilkan tag.

### Dua MAC yang disediakan di sini {#two-macs-ship-here}

Pustaka standar Verum menyediakan dua MAC, masing-masing unggul pada tugas berbeda:

- **[HMAC](#hmac)** — hash berkunci serbaguna. Dibangun di atas SHA-2.
  Bekerja dengan ukuran kunci apa pun, ukuran pesan apa pun. Digunakan oleh
  TLS 1.3 HKDF, JWT HS256/384/512, penandatanganan cookie, dan hampir semua kebutuhan umum.
- **[Poly1305](#poly1305)** — pengautentikasi **satu kali**.
  Sangat cepat, tetapi kuncinya hanya dapat digunakan **tepat satu kali**.
  Pasangkan dengan sandi aliran (ChaCha20) untuk mendapatkan AEAD yang lengkap.
  Digunakan di dalam `chacha20_poly1305`.

Jika Anda ragu memilih yang mana: gunakan **HMAC-SHA-256**. Itu jawaban yang
tepat pada 95% kasus.

---

## HMAC {#hmac}

### Menggunakan ulang kunci di beberapa pesan {#reuse-a-key-across-messages}

Mount `core.mac.hmac.PreparedHmacSha256` ketika beberapa pesan menggunakan
kunci yang sama. `PreparedHmacSha256.new(key)` menyerap inner pad dan outer pad
berkunci satu kali saja. Setiap pemanggilan `mac(data)` meminjam state ini dan
mengembalikan tag 32-byte baru. Perlakukan state yang sudah disiapkan ini
sebagai materi kunci rahasia. PBKDF2-HMAC-SHA-256 menggunakan operasi ini
untuk putaran-putaran berikutnya.

Uji known-answer VBC memeriksa tag untuk pesan-pesan yang berbeda di bawah
satu kunci, kunci yang lebih panjang dari blok SHA-256, dan hasil PBKDF2
multi-blok. Eksekusi natif memerlukan validasi terpisah untuk penanganan
array-nya.
[Program known-answer Verum](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Penyimpanan array natif](/id/docs/architecture/codegen#storage-of-array-call-results).

### Apa itu HMAC? {#what-is-hmac}

HMAC, yang didefinisikan dalam [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
adalah konstruksi yang mengubah fungsi hash apa pun (SHA-256, SHA-384,
SHA-512, ...) menjadi MAC. Ini adalah standar industri de facto untuk
mengautentikasi pesan dengan kunci bersama.

Algoritmanya (untuk intuisi):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

di mana `H` adalah hash dasarnya. Peng-hash-an ganda dengan padding XOR yang
berbeda menggagalkan serangan length-extension yang dapat mematahkan
konstruksi naif `H(key || message)`.

### API {#api}

`core.mac` milik Verum menyediakan tiga tipe HMAC streaming (satu untuk setiap
varian SHA-2) ditambah tiga pembantu sekali jalan (one-shot):

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Streaming — untuk pesan besar {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize mengembalikan [Byte; 48]
// HmacSha512 — finalize mengembalikan [Byte; 64]
```

#### Sekali jalan — praktis untuk pesan kecil {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Mulai cepat — menandatangani cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// dimuat dari rahasia, BUKAN di-hardcode
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` bukan kosakata Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, BUKAN `==`. Lihat bagian "Keamanan" di bawah.
    constant_time_eq(&expected, tag)
}
```

### Streaming — untuk pesan besar {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### Varian HMAC mana yang dipilih? {#which-hmac-variant}

| Anda sedang mengimplementasikan... | Gunakan |
|---|---|
| Jabat tangan TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Jabat tangan TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT dengan HS256 | HMAC-SHA-256 |
| JWT dengan HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Token API umum | HMAC-SHA-256 (tag terpendek yang masih memadai) |
| Protokol kustom, margin masa depan | HMAC-SHA-512 (margin keamanan jangka panjang) |

### Algoritma — untuk profesional {#algorithm-for-professionals}

RFC 2104 §2. Diberikan ukuran blok `B` (bergantung hash: 64 untuk SHA-256,
128 untuk SHA-384/512) dan ukuran keluaran `L`:

```
1. If len(key) > B:   key' = H(key)         # pra-hash kunci
   else if len(key) < B:  key' = key || 0x00...0   # pad nol hingga B
   else:                 key' = key

2. ipad = 0x36...0x36 (B byte)
   opad = 0x5C...0x5C (B byte)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` Verum menghitung terlebih dahulu `(key' XOR ipad)` dan
mengisi awal state hash dalam pada waktu konstruksi, sehingga pemanggilan
`update` langsung masuk ke kompresi dalam — tanpa kerja ekstra per byte
dibandingkan SHA-256 biasa.

### Vektor uji — RFC 4231 {#test-vectors-rfc-4231}

Ketiga varian lulus semua vektor dalam
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Pemeriksaan cepat:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Pertimbangan keamanan {#security-considerations}

- **Perbandingan waktu-konstan wajib.** Membandingkan tag dengan `==`
  membuka saluran samping pewaktuan (timing side-channel) — penyerang dapat
  menentukan tag byte demi byte dengan mengukur waktu respons. Selalu gunakan
  [`constant_time_eq`](/id/docs/stdlib/subtle).

- **Panjang kunci.** RFC 2104 merekomendasikan kunci ≥ L (ukuran keluaran) byte.
  Kunci yang lebih pendek tetap berfungsi tetapi mengurangi margin brute-force.
  Kunci yang lebih panjang dari B (ukuran blok) akan di-pra-hash menjadi L byte.

- **HMAC vs. `hash(key || msg)`.** Yang terakhir rusak untuk hash Merkle-Damgård
  (SHA-2) karena serangan length-extension. Jangan pernah merakit MAC sendiri.
  Gunakan HMAC.

- **Hash waktu-konstan di dasarnya.** Ketiga varian SHA-2 secara natif bersifat
  waktu-konstan (bebas percabangan atas byte masukan). Jadi HMAC mewarisi
  properti ini.

- **Kelincahan algoritma.** Protokol hilir (TLS 1.3, JWT, dll.) menegosiasikan
  varian HMAC saat runtime. Kode Anda harus menerima varian mana pun yang cocok
  dengan cipher-suite yang dinegosiasikan.

### Kesalahan umum {#common-mistakes}

1. **Menggunakan HMAC pada data tak tepercaya tanpa memverifikasi terlebih dahulu.**
   Jika parser payload crash pada masukan yang cacat, pemeriksaan tag tidak
   pernah berjalan. Selalu: urai panjang → verifikasi tag → urai isi.

2. **Menggunakan ulang kunci lintas protokol.** Kunci HMAC harus *dipisahkan
   domainnya*: satu kunci per protokol, diturunkan melalui HKDF dari kunci
   induk jika diperlukan.

3. **Memotong tag.** Beberapa protokol memotong HMAC-SHA-256 menjadi 16 byte
   ("HMAC-SHA-256-128"). Hal ini menurunkan tingkat keamanan dari 128 bit menjadi
   64 bit (batas ulang tahun / birthday bound). Jangan memotong kecuali
   spesifikasi secara eksplisit mengharuskannya (TLS 1.3 untuk JWT JWS tidak
   masalah; protokol ad-hoc Anda tidak).

---

## Poly1305 {#poly1305}

### Apa itu Poly1305? {#what-is-poly1305}

Poly1305, yang didefinisikan dalam [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
adalah **pengautentikasi satu kali Wegman-Carter**. Ia menghasilkan tag
16-byte dari kunci 32-byte dan pesan berpanjang sembarang, serta bersifat:

- **Sangat cepat** — ~10× lebih cepat daripada HMAC-SHA-256 di perangkat lunak.
- **Satu kali** — kunci harus digunakan **tepat satu kali**. Selamanya.
  Menggunakan ulang kunci memungkinkan penyerang memulihkannya dari dua tag.

Batasan "satu kali" terdengar menakutkan tetapi mudah dipenuhi: pasangkan
Poly1305 dengan sandi aliran yang menurunkan kunci baru dari pasangan
(kunci, nonce) pada setiap pesan. Itulah tepatnya yang dilakukan AEAD
ChaCha20-Poly1305 — kunci Poly1305 adalah 32 byte pertama dari
`ChaCha20(key, counter=0, nonce)`.

### Kapan menggunakan Poly1305 secara langsung {#when-to-use-poly1305-directly}

Hampir tidak pernah. Gunakan [`chacha20_poly1305`
AEAD](/id/docs/stdlib/security/aead) sebagai gantinya — ia menangani
penurunan kunci per pesan untuk Anda dan menggabungkan autentikasi dengan
enkripsi.

Tipe `Poly1305` diekspos secara publik karena:

- Anda mungkin sedang mengimplementasikan **AEAD kustom** yang menggunakan
  Poly1305 secara berbeda (mis. lapisan dalam dari skema autentikasi
  bersarang, atau modifikasi untuk riset akademis).
- Anda mungkin sedang mengintegrasikan protokol (mis. bidang `mac1` / `mac2`
  milik Wireguard) yang menggunakan Poly1305 secara langsung dengan kunci
  sementara.

Jika tidak ada yang berlaku: pilih `chacha20_poly1305` atau HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// Sekali jalan
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Contoh cepat {#quick-example}

```verum
// ⚠ JANGAN gunakan kunci yang sama dua kali dengan Poly1305!
// Penggunaan nyata: turunkan `poly_key` melalui ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... penerima menghitung ulang tag yang sama, membandingkan dengan constant_time_eq ...
```

### Algoritma — untuk profesional {#algorithm-for-professionals-1}

RFC 8439 §2.5. Beroperasi pada medan prima GF(2^130 − 5):

```
1. Bagi kunci 32-byte menjadi r (16 B bawah) dan s (16 B atas).
2. Clamp r: bersihkan 4 bit teratas byte 3,7,11,15 dan 2 bit terbawah byte 4,8,12.
3. Akumulator a = 0.
4. Untuk setiap blok 16-byte m dari masukan (blok terakhir diberi padding nol
   dengan 0x01 di belakang setelah byte konten terakhir):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (serialisasi little-endian)
```

Suku `2^128` pada langkah 4 adalah bit "1" implisit yang ditambahkan ke setiap
blok penuh; blok akhir yang pendek mendapatkan bit tersebut secara eksplisit
di dalam blok yang diberi padding.

Referensi Verum menyimpan `a` sebagai lima limb 26-bit dalam `UInt32`,
melakukan perkalian dengan reduksi malas schoolbook ke dalam nilai antara
`UInt64`, dan merambatkan carry sekali per blok. Reduksi akhir menggunakan
pengurangan-bersyarat waktu-konstan melalui masker carry (tanpa percabangan
yang bergantung pada rahasia).

`@cfg(feature = "crypto-accel")` mengganti perkalian dalam dengan varian
tervektorisasi AVX2 / NEON menggunakan reduksi malas — throughput tipikal
2–4 GiB/s vs. ~100 MiB/s referensi.

### Alasan clamping {#clamping-rationale}

Melakukan clamp pada `r` (menutupi bit tertentu menjadi 0) adalah hal yang
membuat Poly1305 aman satu kali secara teoretis informasi. Clamping memastikan
bahwa distribusi `r * (a + m + 2^128) mod p` atas `r` ter-clamp yang acak
seragam bersifat hampir-seragam — sehingga batas universal-hash Wegman-Carter
standar berlaku.

Melewatkan atau memodifikasi clamp **menghancurkan argumen keamanannya**.
`Poly1305.new` melakukan clamp secara otomatis — jangan melangkahinya.

### Pertimbangan keamanan {#security-considerations-1}

- **Kunci satu kali, tanpa pengecualian.** Menggunakan ulang `(r, s)` yang
  sama dengan dua pesan berbeda memungkinkan penyerang memulihkan `r` dan
  memalsukan tag sembarang. Konstruksi AEAD ada secara khusus untuk mencegah
  hal ini dengan menurunkan kunci baru per nonce.

- **Panjang tag adalah 16 byte.** Jangan memotongnya. Tag 128-bit adalah
  keluaran standar Poly1305; tag yang lebih pendek menurunkan keamanan di bawah
  ambang batas yang dapat diterima.

- **Verifikasi waktu-konstan.** Aturan yang sama seperti HMAC — bandingkan tag
  dengan [`constant_time_eq`](/id/docs/stdlib/subtle), bukan `==`.

- **Poly1305 bukan hash.** Kunci `(r, s)` merupakan bagian tak terpisahkan dari
  keamanan; Poly1305 tanpa kunci tidak memiliki arti.

### Vektor uji — RFC 8439 {#test-vectors-rfc-8439}

Pemeriksaan cepat (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = sudah disematkan dalam uji; kunci 32-byte penuh:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Modul terkait {#related-modules}

- [`core.hash.crypto`](/id/docs/stdlib/hash) — primitif SHA-2 yang menjadi
  dasar HMAC.
- [`core.security.kdf.hkdf`](/id/docs/stdlib/security/kdf) — menggunakan HMAC
  sebagai PRF dasarnya.
- [`core.security.aead`](/id/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305
  yang merupakan cara Poly1305 benar-benar digunakan dalam TLS / QUIC.
- [`core.subtle.constant_time`](/id/docs/stdlib/subtle) — perbandingan tag
  waktu-konstan (wajib).

## Referensi {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message
  Authentication" (1996) — bukti keamanan HMAC.
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
