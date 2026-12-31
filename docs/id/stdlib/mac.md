---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Kode autentikasi pesan berkunci — HMAC-SHA-{256, 384, 512, 1} dan pengautentikasi satu kali Poly1305."
status: partial
status_detail: "Implementasi HMAC dan Poly1305 murni-Verum. Rangkaian kesesuaian interpreter di core-tests/mac/hmac dan core-tests/mac/poly1305 memverifikasi RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), kesetaraan potongan streaming, pra-hash kunci panjang, serta pemeriksaan positif/negatif verify waktu-konstan; kesetaraan AOT native memerlukan validasi terpisah."
locale: "id"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/id/docs/stdlib/mac"
---

# `core.mac` — kode autentikasi pesan (berkunci) {#core-mac-message-authentication-codes-keyed}

**Ring 1.5 (`byte-primitive`) — Kode autentikasi pesan berkunci murni-Verum**

**Message Authentication Code (MAC)** menghitung tag berukuran tetap dari
kunci rahasia bersama dan sebuah pesan, membuktikan baik **keaslian** (dibuat
oleh pemegang kunci) maupun **integritas** (tidak dimodifikasi selama transit).

| Primitif | Rahasia? | Pemverifikasi publik? | Penggunaan umum |
|---|---|---|---|
| Hash (`core.hash.crypto`) | Tidak ada | Siapa saja | Identitas konten, komitmen |
| MAC (`core.mac`) | Kunci bersama | Hanya pemegang kunci | Cookie, token API, HKDF/PBKDF2, tag AEAD |
| Tanda tangan (`core.security.ecc`, `core.security.sig`) | Kunci penandatanganan privat | Siapa saja dengan kunci publik | Sertifikat, penandatanganan rilis, JWT RS/EdDSA |

Dua keluarga MAC tersedia di `core.mac`:

- **[HMAC](#hmac)** (`core.mac.hmac`) — hash berkunci serba guna di atas
  SHA-256, SHA-384, SHA-512, dan SHA-1 warisan. Bekerja dengan panjang kunci
  berapa pun dan dapat digunakan ulang di berbagai pesan. Pilih **HMAC-SHA-256**
  sebagai bawaan.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — pengautentikasi **satu kali**
  16-byte yang cepat yang digunakan di dalam `ChaCha20Poly1305`. Kunci Poly1305
  tidak boleh pernah mengautentikasi lebih dari satu pesan.

## Memilih primitif MAC {#choosing-a-mac-primitive}

| Kebutuhan | API | Ukuran tag | Disiplin kunci |
|---|---|---|---|
| Autentikasi pesan serba guna (cookie, webhook, token API, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` byte | Kunci bersama yang dapat digunakan ulang dengan panjang berapa pun (pilihan bawaan) |
| Penandatanganan/verifikasi frekuensi tinggi di bawah satu kunci berumur panjang | `PreparedHmacSha256` | `32` byte | Menyerap blok pad dalam/luar satu kali di awal; perlakukan nilai sebagai material rahasia |
| MAC keluaran-lebar atau interoperabilitas TLS 1.3 / JWT HS384 & HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` byte | Kunci bersama yang dapat digunakan ulang; ukuran blok SHA-512 adalah `128` byte |
| Kompatibilitas protokol lama (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` byte | Hanya untuk interoperabilitas wire lama; pilih `hmac_sha256` untuk protokol baru |
| AEAD kustom atau pengautentikasi satu kali yang dijamin | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` byte | Kunci 32-byte **ketat satu kali** — penggunaan ulang kunci merusak keaslian |
| Kerahasiaan dan integritas bersama-sama (enkripsi terautentikasi) | [`core.security.aead`](/id/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` byte | Mengelola nonce per-pesan + penurunan tag secara otomatis |

---

## HMAC {#hmac}

`core.mac.hmac` mengimplementasikan [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
dalam Verum murni:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

Konstruksi hash-ganda menahan serangan ekstensi-panjang yang memecahkan skema
`H(key || message)` naif di atas hash Merkle–Damgård.

### Permukaan API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Tipe / Fungsi | Ukuran keluaran | Metode / Tanda tangan | Penggunaan umum |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | MAC bawaan, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Pad dalam/luar yang diserap di awal untuk MAC berulang dan verifikasi waktu-konstan di bawah satu kunci |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, penurunan kunci keluaran-lebar |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Interoperabilitas protokol lama (HOTP RFC 4226, TOTP RFC 6238) |

Semua metode `.verify(...)` dan fungsi bebas `verify_hmac_*` mendelegasikan langsung ke [`core.subtle.constant_time.constant_time_eq`](/id/docs/stdlib/subtle) sehingga pemanggil tidak pernah terjebak dalam perbandingan `==` yang keluar lebih awal (*early-exit*).

### Penggunaan ulang kunci dengan `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Ketika banyak pesan berbagi kunci yang sama, `PreparedHmacSha256.new(key)`
menyerap pad dalam dan luar berkunci satu kali lalu mem-fork status tersebut
pada setiap pemanggilan `mac(data)`, menghindari padding kunci berulang dan
kompresi blok awal. Perlakukan nilai `PreparedHmacSha256` sebagai material
kunci rahasia. Eksekusi AOT native untuk pemanggilan kripto pengembali-array
memerlukan validasi terpisah sesuai
[batasan penyimpanan array native](/id/docs/architecture/codegen#storage-of-array-call-results).

### Mulai cepat — menandatangani dan memverifikasi cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Selalu gunakan constant_time_eq, jangan pernah `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Muat kunci 32-byte dari pengelola rahasia Anda di lingkungan produksi.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Streaming — pesan besar {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` dan interoperabilitas lama {#hmacsha1-and-legacy-interop}

Meskipun SHA-1 telah rusak untuk ketahanan tabrakan dalam tanda tangan digital,
RFC 6151 mencatat bahwa konstruksi berkunci HMAC tidak runtuh dengan cara yang
sama. `HmacSha1` dan `hmac_sha1` tersedia untuk protokol yang mewajibkan
HMAC-SHA-1 (terutama bawaan HOTP RFC 4226 dan TOTP RFC 6238). Utamakan
`hmac_sha256` untuk semua protokol baru.

### Vektor uji referensi (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Untuk `key = 0x0b` diulang 20 kali dan `data = b"Hi There"`:

| Algoritma | Tag yang diharapkan (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Pertimbangan keamanan {#security-considerations}

- **Verifikasi waktu-konstan adalah wajib.** Bandingkan tag dengan
  [`core.subtle.constant_time.constant_time_eq`](/id/docs/stdlib/subtle),
  jangan pernah `==`.
- **Ukuran kunci.** RFC 2104 merekomendasikan kunci setidaknya sepanjang keluaran
  hash `L`. Kunci yang lebih panjang dari ukuran blok (`64` B untuk
  SHA-1/SHA-256, `128` B untuk SHA-384/SHA-512) di-hash terlebih dahulu menjadi
  `L` byte.
- **Verifikasi sebelum mengurai.** Autentikasi frame kawat sebelum menjalankan
  pengurai badan yang kompleks.
- **Pisahkan kunci berdasarkan domain.** Turunkan kunci HMAC terpisah per
  protokol melalui HKDF alih-alih menggunakan ulang satu kunci di berbagai
  konteks.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` mengimplementasikan [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5),
pengautentikasi **satu kali** Wegman–Carter di GF(2^130 − 5) yang menghasilkan
tag 16-byte dari kunci 32-byte.

:::caution{title="Invarian kunci satu kali — jangan pernah menggunakan ulang kunci Poly1305"}
Mengautentikasi dua pesan berbeda di bawah kunci Poly1305 32-byte yang sama
membocorkan parameter rahasia `r` dan memungkinkan pemalsuan tag sebarang.
Kode aplikasi hampir selalu harus menggunakan
[`core.security.aead.chacha20_poly1305`](/id/docs/stdlib/security/aead#chacha20-poly1305),
yang menurunkan kunci satu kali baru dari `ChaCha20(key, counter = 0, nonce)`
per pesan. Gunakan `Poly1305` secara langsung hanya saat membangun AEAD kustom
atau protokol yang memasok kunci sekali-pakai yang terjamin.
:::

### Permukaan API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Sekali panggil
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Contoh cepat {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Catatan algoritma dan implementasi {#algorithm-and-implementation-notes}

1. Pisahkan kunci satu kali 32-byte menjadi `r = key[0..16]` (16 byte rendah)
   dan `s = key[16..32]` (16 byte tinggi).
2. `Poly1305.new` menjepit (clamp) `r` secara otomatis (membersihkan 4 bit
   teratas dari byte 3, 7, 11, 15 dan 2 bit terbawah dari byte 4, 8, 12).
3. Setiap blok 16-byte diakumulasikan di atas lima limb `UInt32` 26-bit dengan
   produk antara `UInt64` dan propagasi carry malas modulo 2^130 − 5.
4. Reduksi akhir menggunakan masking carry bebas-percabangan sebelum
   menambahkan `s` modulo 2^128 dan menyerialisasikan secara little-endian.

`core.mac.poly1305` dieksekusi sepenuhnya dalam Verum murni tanpa FFI C atau
flag fitur akselerasi perangkat keras terpisah.

### Vektor uji referensi (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/mac/mod.vr` | Modul payung yang mengekspor `hmac` dan `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1`, dan fungsi sekali panggil |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag`, dan `poly1305_mac` |

## Lihat juga {#see-also}

- [`core.hash`](/id/docs/stdlib/hash) — digest SHA-2 dan SHA-1 warisan yang mendasarinya
- [`core.security.kdf`](/id/docs/stdlib/security/kdf) — HKDF dan PBKDF2 yang dibangun di atas HMAC
- [`core.security.aead`](/id/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (pembungkus yang disarankan untuk Poly1305)
- [`core.subtle`](/id/docs/stdlib/subtle) — perbandingan tag aman-pewaktuan (`constant_time_eq`) dan penghapusan nol
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
