---
sidebar_position: 4
title: "kdf — penurunan kunci HKDF"
description: "HKDF (RFC 5869) di atas SHA-256 / SHA-384 / SHA-512 — fungsi penurunan kunci standar untuk TLS 1.3, QUIC, dan protokol modern."
locale: "id"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "edf9fcc4cf6f7ff3"
slug: "/id/docs/stdlib/security/kdf"
---

# `core.security.kdf` — penurunan kunci HKDF {#core-security-kdf-hkdf-key-derivation}

## Apa itu KDF dan mengapa kita membutuhkannya? {#what-is-a-kdf-and-why-do-we-need-one}

**Key Derivation Function** (KDF) mengubah satu rahasia menjadi banyak
rahasia. Anda memiliki rahasia "akar" — mungkin keluaran dari pertukaran
Diffie-Hellman, kata sandi master, atau rahasia yang dimuat dari HSM —
dan Anda membutuhkannya untuk menghasilkan:

- kunci enkripsi AEAD,
- kunci MAC terpisah,
- IV / nonce,
- sub-kunci khusus aplikasi (satu per sesi, satu per tenant, …),

semuanya independen secara kriptografis. Anda tidak bisa sekadar membelah
rahasia akar: bagaimana jika panjangnya 128 bit tetapi Anda membutuhkan tiga
kunci 256-bit? Bagaimana jika Anda memerlukan independensi kriptografis
antar sub-kunci sehingga kebocoran satu kunci tidak membahayakan kunci lainnya?

KDF menyelesaikan hal ini secara tepat. Berikan kepadanya:

1. **materi kunci masukan** (*input keying material* / IKM) — rahasia akar Anda,
2. **salt** opsional — string non-rahasia yang digunakan untuk diversifikasi,
3. string **info** per keluaran — tag pemisahan domain,
4. **panjang keluaran yang diinginkan**.

KDF mengembalikan byte keluaran yang kuat secara kriptografis dan tampak
independen. Nilai `info` yang berbeda menghasilkan kunci independen dari IKM
yang sama; tidak ada cara (dengan kriptografi saat ini) untuk memulihkan IKM
dari keluaran ataupun memprediksi satu keluaran dari keluaran lainnya.

## HKDF — jawaban standar {#hkdf-the-standard-answer}

Ada beberapa KDF di luar sana (PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63).
Untuk sebagian besar protokol modern, jawaban yang tepat adalah **HKDF**,
yang didefinisikan dalam [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Terstandarisasi.
- Dibangun dari HMAC, sehingga keamanannya tereduksi pada keamanan hash dasarnya.
- Mendukung panjang keluaran sembarang.
- Digunakan oleh jadwal kunci TLS 1.3, penguncian QUIC, Signal Protocol,
  penurunan token OAuth modern, WireGuard, kerangka kerja Noise, …

**PBKDF2 / Argon2 / scrypt adalah jenis yang berbeda** — semuanya adalah
KDF *berbasis kata sandi* yang dirancang agar lambat. Gunakan semuanya untuk
kata sandi, bukan untuk penurunan kunci sesi. HKDF ditujukan ketika Anda sudah
memiliki IKM berentropi tinggi (rahasia bersama DH, byte acak).

## Dua tahap: Extract lalu Expand {#two-stage-extract-then-expand}

HKDF bekerja dalam dua tahap:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ byte keluaran
  salt ───▶│ berbasis HMAC│        │ berbasis HMAC │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  panjang │
```

**Extract** memampatkan masukan yang berpotensi lemah (IKM + salt) menjadi
*kunci acak semu* (PRK) berdistribusi seragam dengan ukuran tetap.

**Expand** mengambil PRK dan konteks (`info`) lalu menghasilkan jumlah byte
keluaran yang diminta melalui rantai HMAC.

Anda dapat menggabungkannya dalam satu pemanggilan (`hkdf_sha256(salt, ikm, info, len, out)`)
atau menggunakannya secara terpisah bila ingin menggunakan kembali PRK untuk
beberapa konteks `info` yang berbeda.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Varian SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Varian SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Varian SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — mengembalikan PRK berukuran tetap {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` diperlakukan sesuai RFC 5869 §2.2 sebagai string berisi nol
  sepanjang keluaran hash (32/48/64 byte bernilai 0x00). Itu aman, tetapi HKDF
  tanpa salt sedikit lebih lemah daripada dengan salt; selalu berikan salt
  jika Anda memilikinya.

### Expand — panjang keluaran apa pun hingga 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // harus ≥ 32 byte (HashLen)
    info: &[Byte],    // konteks pemisahan domain (boleh kosong)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Gabungan — Extract + Expand dalam satu pemanggilan {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — bentuk identik, hash berbeda
```

### Galat {#errors}

```verum
public type HkdfError is
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
```

- `OutputTooLong` — Anda meminta lebih dari 255 × HashLen byte. Solusinya:
  gunakan hash yang lebih lebar (SHA-512: 16320 B) atau dua PRK dengan nilai
  `info` yang berbeda.
- `InvalidPrk` — PRK yang Anda berikan ke `expand` lebih pendek dari HashLen.
  Hanya terjadi jika Anda melewati tahap `extract`.

### Konstanta {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Mulai cepat — menurunkan kunci sesi dari rahasia bersama {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Langkah 1. Diffie-Hellman memberi kita rahasia bersama 32-byte (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Langkah 2. Gunakan HKDF untuk menurunkan kunci terpisah bagi enkripsi +
    //            autentikasi + salt nonce, masing-masing dikunci oleh string
    //            `info` berbeda untuk pemisahan domain.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt: apa saja yang non-rahasia; ID sesi, transkrip handshake,
    // pengenal protokol — semuanya valid. Di sini kita pakai label konstan.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Ketiga string `info` (`"aead key"`, `"mac key"`, `"nonce iv"`) menyediakan
**pemisahan domain** — meskipun ketiga kunci diturunkan dari rahasia bersama
yang sama, rantai HMAC di `expand` memastikan ketiganya independen secara
kriptografis.

## Extract + gunakan ulang PRK untuk beberapa Expand {#extract-reuse-prk-for-several-expands}

Ketika Anda menginginkan beberapa kunci dari IKM yang sama tanpa menjalankan
ulang `extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Extract sekali.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Expand berkali-kali dengan info berbeda.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Pola ini adalah cara TLS 1.3 menurunkan seluruh jadwal kuncinya dari satu PRK
hasil *handshake*.

## Algoritma — untuk profesional {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Jika `salt` kosong, gunakan `HashLen` byte nol sebagai salt. Panjang keluarannya
adalah `HashLen` byte.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i adalah satu byte
OKM  = T(1) || T(2) || ... || T(N), dipotong menjadi L byte
```

`i` adalah pencacah satu byte yang dimulai dari 1; `N ≤ 255` adalah hal yang
membatasi keluaran menjadi `255 × HashLen` byte.

Properti berantai (`T(i)` bergantung pada `T(i-1)`) inilah yang memberi HKDF
ketahanan terhadap pelemahan akibat serangan paralel.

### Mengapa tidak cukup HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Karena keluaran itu berukuran tetap 32 byte, bukan panjang sembarang.
HKDF-Expand membungkus HMAC dalam konstruksi mode pencacah yang memungkinkan
Anda meminta panjang berapa pun hingga 255 × HashLen.

### Mengapa T(i) berantai alih-alih HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Rantai tersebut menggagalkan kelas serangan di mana penyerang memperoleh
keluaran awal dan mencoba menggunakannya untuk memprediksi keluaran berikutnya.
Dengan rantai, menghitung T(3) mengharuskan penghitungan T(1) dan T(2) terlebih
dahulu; tidak ada jalan pintas.

## Varian mana yang harus saya gunakan? {#which-variant-should-i-use}

| Protokol yang Anda implementasikan | Gunakan |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (mewarisi dari penyandi TLS 1.3 yang dinegosiasikan) | mana pun yang dipilih TLS |
| Kerangka kerja Noise | HKDF-SHA-256 (bawaan) atau -SHA-512 (keamanan tinggi) |
| Signal Protocol | HKDF-SHA-256 |
| Protokol kustom, target keamanan 128-bit | HKDF-SHA-256 |
| Protokol kustom, target keamanan 256-bit atau siap-PQ | HKDF-SHA-512 |

Untuk rancangan baru, **HKDF-SHA-256 hampir selalu tepat**. HKDF-SHA-512
menggandakan anggaran keluaran dan memberikan margin keamanan yang lebih besar
terhadap serangan masa depan, tetapi biaya *throughput*-nya sekitar 2× lebih
tinggi.

## HKDF-Expand-Label TLS 1.3 {#tls-1-3-hkdf-expand-label}

TLS 1.3 mendefinisikan lapisan di atas HKDF-Expand dengan pengkodean `info`
khusus:

```
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Struktur `HkdfLabel` tersebut menjadi parameter `info`. Awalan `"tls13 "`
memberikan pemisahan domain tersendiri bagi TLS 1.3 dari protokol lain yang
menggunakan HKDF yang sama.

Pustaka standar Verum menyediakan HKDF di tingkat primitif; pembungkus
`HKDF-Expand-Label` milik TLS 1.3 berada di `core.net.tls` karena pengkodeannya
khusus TLS. Penurunan kunci padanan QUIC (RFC 9001) menggunakan ulang
`HKDF-Expand-Label` milik TLS 1.3 apa adanya.

## Performa {#performance}

Biaya HKDF-Expand didominasi oleh pemanggilan HMAC dalam rantainya: satu HMAC
per `HashLen` byte keluaran. Dengan referensi HMAC pure-Verum:

| Ukuran keluaran | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Vektor uji — RFC 5869 §A {#test-vectors-rfc-5869-a}

Pemeriksaan cepat:

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Pembuktian VCS: `vcs/specs/L1-core/security/hmac_hkdf.vr` (bentuk) ditambah
eksekusi berbasis RFC-5869 di bawah `L1-core/security/run/`.

## Pertimbangan keamanan {#security-considerations}

- **Penggunaan ulang salt aman** — tidak seperti nonce, salt HKDF dapat (dan
  biasanya memang seharusnya) stabil per deployment. Pola umumnya adalah
  pengenal protokol seperti `"tls13 key"` atau `"my-app-v1 session"`.

- **Penggunaan ulang PRK lintas domain aman jika `info` berbeda.** HKDF
  dirancang secara khusus agar Anda dapat melakukan *extract* sekali dan
  *expand* berkali-kali.

- **IKM sebaiknya memiliki entropi ≥ `HashLen` × 8 bit** untuk memperoleh
  keamanan penuh dari hash dasarnya.

- **Memotong keluaran aman** — tidak seperti tag MAC, keluaran HKDF dapat
  digunakan pada panjang berapa pun hingga batas maksimumnya tanpa mengurangi
  keamanan (byte keluarannya independen secara kriptografis).

- **HKDF BUKAN hash kata sandi.** Jika IKM Anda adalah kata sandi pengguna
  (entropi rendah, 10-30 bit), gunakan PBKDF2 / Argon2 / scrypt sebagai
  gantinya. HKDF mengasumsikan IKM sudah berentropi tinggi.

## Kesalahan umum {#common-mistakes}

1. **Menggunakan `info` kosong di mana-mana.** Kasus penggunaan berbeda untuk
   kunci yang diturunkan dari IKM yang sama HARUS memiliki nilai `info` yang
   berbeda. Jika tidak, Anda menurunkan kunci yang sama untuk tujuan berbeda,
   yang merusak pemisahan domain.

2. **Menggunakan HKDF untuk meng-hash kata sandi.** HKDF tidak dirancang agar
   lambat. Peng-hash-an kata sandi membutuhkan fungsi yang *memory-hard* dengan
   biaya yang dapat disetel (Argon2id, scrypt).

3. **Meminta lebih dari 255 × HashLen byte.** Ini adalah batas keras dari
   konstruksinya — pencacah 1-byte di Expand. Jika Anda membutuhkan lebih
   banyak, gunakan SHA-512 (maks 16 KiB), atau lakukan *extract* dua kali
   dengan salt yang berbeda.

4. **Mengoperkan PRK sebagai IKM ke tahap extract kedua.** Bukan begitu cara
   HKDF dirancang. Sebagai gantinya, *extract* sekali, *expand* berkali-kali.

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Modul terkait {#related-modules}

- [`core.mac.hmac`](/id/docs/stdlib/mac) — PRF dasarnya.
- [`core.hash.crypto`](/id/docs/stdlib/hash) — fungsi hash yang menjadi kunci
  HMAC.
- [`core.net.tls`](/id/docs/stdlib/net/tls/) — memakai HKDF untuk jadwal kunci
  TLS 1.3.

## `pbkdf2` — KDF berbasis kata sandi (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF adalah peregang materi kunci masukan untuk rahasia yang sudah berentropi
tinggi (misalnya rahasia bersama hasil DH). PBKDF2 adalah peregang berbasis
iterasi untuk **masukan berentropi rendah** — kata sandi.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // garis dasar NIST SP 800-63B 2024
    32,             // byte keluaran
)?;
```

Panjang keluaran dibatasi hingga 1 MiB. Masukan iterasi nol ditolak. Tiga lebar
PRF yang cocok dengan keluarga HMAC yang ada — pilih lebar yang sesuai dengan
panjang kunci hilir Anda.

Untuk **protokol peng-hash-an kata sandi** tingkat lebih tinggi dengan string
format modular PHC, batas bawah jumlah iterasi, dan verifikasi *constant-time*
— lihat [`password_hash`](/id/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Referensi {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver)
  — panduan iterasi pemverifikasi kata sandi (revisi 2024 merekomendasikan ≥ 600rb untuk SHA-256).
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — bukti keamanan HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` TLS 1.3.
