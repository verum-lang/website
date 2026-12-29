---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2, dan Argon2id"
description: "Fungsi penurunan kunci — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018), dan Argon2id memory-hard (RFC 9106)."
status: partial
status_detail: "HKDF dan PBKDF2 berada di Ring 1.5 (primitif-bita) dan lulus di bawah interpreter (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id berada di Ring 5 (domain) dan core-tests/security/kdf/argon2 masih berstatus unverified dalam inventaris kesesuaian."
locale: "id"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/id/docs/stdlib/security/kdf"
---

# `core.security.kdf` — fungsi penurunan kunci {#core-security-kdf-key-derivation-functions}

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — Fungsi penurunan kunci dan peregangan kata sandi Verum murni**

| Submodul | Standar | Ring | Entropi masukan | Penggunaan umum |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | IKM berentropi tinggi (ECDH, CSPRNG, HSM) | Jadwal kunci TLS 1.3 / QUIC, sub-kunci terpisah domain |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | Kata sandi berentropi rendah | Peregangan kata sandi FIPS 140, SCRAM-SHA-256, KDF warisan |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | Kata sandi berentropi rendah | Peng-hash-an kata sandi memory-hard modern dan penurunan kunci |

## Mulai cepat {#quick-start}

Turunkan kunci 32-byte independen yang dipisahkan domain dari materi kunci masukan bersama menggunakan `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Konteks pemisahan domain independen menghasilkan kunci yang berbeda
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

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
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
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
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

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

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```text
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
`HKDF-Expand-Label` milik TLS 1.3 (`hkdf_expand_label`) berada di
`core.net.tls13.keyschedule.hkdf_label` karena pengkodeannya khusus TLS.
Penurunan kunci padanan QUIC (RFC 9001) menggunakan ulang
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

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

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

## `pbkdf2` — KDF berbasis kata sandi (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Ring 1.5) mengimplementasikan peregangan kunci
berbasis iterasi untuk kata sandi berentropi rendah dan interoperabilitas
FIPS 140 / SCRAM di seluruh ketiga lebar HMAC SHA-2.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Batasan | Nilai | Galat saat dilanggar |
|---|---|---|
| `out_len` | `1..=1_048_576` (batas 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` menggunakan `PreparedHmacSha256` secara internal sehingga
pad HMAC dalam dan luar milik kata sandi diserap sekali per penurunan, bukan
sekali per iterasi.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B recommends >= 600,000 iterations for HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Untuk penyimpanan kata sandi berformat PHC dengan batas bawah iterasi wajib
(`MIN_PBKDF2_ITERATIONS = 100_000`) dan verifikasi *constant-time*, lihat
[`core.security.password_hash`](/id/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — KDF memory-hard Argon2id (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Ring 5) mengimplementasikan Argon2id RFC 9106
Verum murni (versi `0x13`) yang didukung oleh BLAKE2b RFC 7693, `H'`
berpanjang variabel, kompresi `G`/`P` BlaMka, dan pengindeksan blok hibrida
independen-data / bergantung-data. Modul ini menyediakan keduanya:

- **`Argon2idHasher`** — peng-hash-an kata sandi berbatas bawah OWASP yang
  mengimplementasikan `PasswordHasher` (juga diekspor ulang dari
  `core.security.password_hash`) yang menghasilkan dan memverifikasi string
  PHC standar (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — penurunan kunci RFC 9106 langsung yang mendukung masukan
  opsional `secret` (pepper) dan `associated_data`.

### Konstanta dan profil bernama {#constants-and-named-profiles}

| Konstanta / Profil | Nilai | Catatan |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Versi RFC 9106 yang dibekukan |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Salt hash kata sandi bawaan adalah 16 byte (`derive_raw` menerima `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Tag hasher bawaan adalah 32 byte (`derive_raw` menerima `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Ditegakkan oleh `validate_params` dan `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Ditegakkan oleh `validate_params` dan `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Ditegakkan bersama `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | Bawaan sensitif OWASP (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Profil login interaktif |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Perlindungan kunci luring berkeamanan tinggi |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Disediakan operator | Dibangun langsung atau melalui `Argon2idProfile.custom(m, t, p)` |

### Permukaan API {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Contoh cepat — peng-hash-an kata sandi PHC dan penurunan kunci mentah {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive defaults: 19 MiB, 2 iterations, 1 lane, 16-byte CSPRNG salt, 32-byte tag
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` menegakkan batas spesifikasi RFC 9106 §3 (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`)
sehingga vektor uji RFC 9106 dan pemanggil KDF kustom bekerja langsung; untuk
penyimpanan kata sandi pengguna, selalu utamakan `Argon2idHasher`, yang
menegakkan batas bawah memori dan iterasi OWASP yang lebih tinggi pada `hash`
maupun `verify`.

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b Verum murni (RFC 9106, Ring 5) |

## Modul terkait {#related-modules}

- [`core.mac.hmac`](/id/docs/stdlib/mac) — PRF dasar untuk HKDF dan PBKDF2.
- [`core.hash.crypto`](/id/docs/stdlib/hash) — hash SHA-2 dasarnya.
- [`core.security.password_hash`](/id/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — protokol `PasswordHasher` dan pembungkus format modular PHC.
- [`core.net.tls`](/id/docs/stdlib/net/tls/) — memakai HKDF untuk jadwal kunci TLS 1.3.

## Referensi {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — panduan iterasi pemverifikasi kata sandi
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — bukti keamanan HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` TLS 1.3.
