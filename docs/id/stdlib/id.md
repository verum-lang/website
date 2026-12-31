---
sidebar_position: 10
title: "id — pengidentifikasi unik"
description: "Generator, pengurai, dan panduan pemilihan pengidentifikasi UUID (v4 dan v7), ULID, NanoID, dan Snowflake 64-bit."
status: partial
status_detail: "Rangkaian penguraian, tata letak, implementasi protokol (Eq/Ord/Clone/Display/Debug), dan generator UUID, ULID, NanoID, dan Snowflake memiliki cakupan interpreter parsial di seluruh core-tests/base/{uuid,ulid,nanoid,snowflake} dan seluruh rangkaian core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; paritas AOT native masih dalam pelacakan."
locale: "id"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/id/docs/stdlib/id"
---

# `core.id` — Pengidentifikasi unik {#core-id-unique-identifiers}

`core.id` menyediakan empat generator pengidentifikasi pada **Cincin 2 (data)**: UUID RFC 9562 (`uuid`), ULID Base32 Crockford (`ulid`), NanoID ramah-URL (`nanoid`), dan ID Snowflake 64-bit (`snowflake`).

`core.id` **tidak memiliki ekspor ulang akar** — selalu mount dari submodul spesifiknya (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid`, atau `core.id.snowflake`).

## Memilih format pengidentifikasi {#choosing-an-identifier-format}

| Modul | Ukuran | Teks kanonis | Terurut waktu | Sumber entropi | Koordinasi | Terbaik untuk |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bit | 36 karakter (`8-4-4-4-12` hex) | Tidak | CSPRNG OS (122 bit) | Tidak ada | Interoperabilitas lintas sistem di mana waktu pembuatan harus tetap tersembunyi. |
| `core.id.uuid` (v7) | 128 bit | 36 karakter (`8-4-4-4-12` hex) | Ya (ms + penghitung atomik 12-bit) | CSPRNG OS (62 bit) | Tidak ada | Kunci utama basis data relasional (lokalitas B-tree) dan interoperabilitas RFC 9562. |
| `core.id.ulid` | 128 bit | 26 karakter (Crockford Base32) | Ya (48-bit ms) | CSPRNG OS (80 bit) | Tidak ada | Kunci terurut-waktu yang ringkas, aman-URL, dan mudah disalin-tempel. |
| `core.id.nanoid` | Dapat dikonfigurasi (bawaan ~126 bit) | 21 karakter (bawaan `A-Za-z0-9_-`) | Tidak | CSPRNG OS (rejection-sampled) | Tidak ada | Slug URL pendek, token sumber daya publik, alfabet kustom. |
| `core.id.snowflake` | 64 bit | Bilangan bulat 64-bit tak bertanda | Ya (41-bit ms + urutan 12-bit) | **Tidak ada** (jam + pekerja + urutan) | `worker_id` unik (`0..=1023`) per simpul | Kunci utama bilangan bulat 8-byte yang ringkas dan kunci partisi di armada ter-shard. |

## Mulai cepat {#quick-start}

Buat pengidentifikasi RFC 9562 UUIDv7 monotonik dan lakukan round-trip representasi teks kanonisnya bersama ULID Base32 Crockford deterministik:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — UUID RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` membuat, memformat, mengurai, dan mengurutkan UUID 128-bit. `Uuid` menyimpan dua bagian 64-bit secara privat serta mengimplementasikan `Clone`, `PartialEq`, `Eq`, `Ord` (leksikografis melintasi 16 byte urutan jaringan big-endian), `Display` (hex huruf kecil kanonis `8-4-4-4-12`), dan `Debug`.

- **Versi 4 (`Uuid.new_v4` / `v4`):** 122 bit entropi CSPRNG OS ditambah bit versi RFC 9562 (`0b0100`) dan varian (`0b10`).
- **Versi 7 (`Uuid.new_v7` / `v7`):** stempel waktu milidetik Unix 48-bit (dari `SystemTime.now()`), versi 4-bit (`0b0111`), **penghitung monotonik atomik 12-bit seluruh proses** (`rand_a`, sesuai RFC 9562 §6.2 Metode 1), varian 2-bit (`0b10`), dan 62 bit acak CSPRNG (`rand_b`). ID yang dibuat dalam milidetik yang sama mempertahankan urutan pembuatannya; jika jam dinding berjalan mundur, milidetik tersimpan tetap bertahan dan memajukan penghitung hingga jam menyusul. Pada >4.096 ID v7 dalam satu milidetik, generator membaca ulang jam dan menunggu milidetik berikutnya alih-alih mengonsumsi bit `rand_b`.

### Referensi API UUID {#uuid-api-reference}

| Item | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Membuat UUID v4 acak menggunakan `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Membuat UUID v7 terurut-waktu yang monotonik di dalam milidetik. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Mengembalikan UUID nil serba-nol (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Mengembalikan UUID max serba-satu (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Memeriksa apakah seluruh 128 bit bernilai nol (`nil`) atau satu (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Membangun dari 16 byte big-endian. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Mengurai hex bertanda hubung 36-karakter kanonis (huruf besar atau kecil). Mensyaratkan `-` pada offset byte 8, 13, 18, dan 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Mengekstrak nibble versi 4-bit (`0..=15`; `4` untuk v4, `7` untuk v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Menserialisasi menjadi 16 byte big-endian. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Memformat sebagai hex huruf kecil `8-4-4-4-12` kanonis dengan tanda hubung. |
| `UuidError` | `{ position: Int, message: Text }` (bidang privat) | Galat penguraian yang mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`. |

### Contoh UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Pengurutan byte leksikografis: 0x7f... diurutkan sebelum 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULID Base32 Crockford {#core-id-ulid-crockford-base32-ulids}

Sebuah ULID mengemas stempel waktu milidetik Unix 48-bit yang diikuti oleh 80 bit keacakan CSPRNG OS ke dalam 128 bit, dirender sebagai 26 karakter Base32 Crockford huruf besar (`0-9`, `A-Z` kecuali `I`, `L`, `O`, `U`).

`Ulid.parse` dan `parse` menerima masukan Base32 Crockford yang tidak peka huruf besar/kecil dan memetakan alias `I`/`L` ke `1` serta `O` ke `0`. Digit awal harus didekode menjadi `0..=7`; nilai `8..=31` melampaui 128 bit dan mengembalikan `UlidError.Overflow` sesuai [spesifikasi ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Referensi API ULID {#ulid-api-reference}

| Item | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Alfabet Base32 Crockford 32-byte kanonis. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Membuat ULID baru dari `SystemTime.now()` dan 10 byte CSPRNG OS. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Mendekode string Base32 Crockford 26-karakter. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Membangun dari stempel waktu 48-bit eksplisit dan muatan acak 10-byte. Panic jika `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Konstruktor uji deterministik yang menempatkan 8 byte little-endian milik `rand_seed` ke dalam 8 byte acak pertama (2 byte terakhir nol). |
| `from_parts` *(fungsi bebas)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Alias fungsi bebas untuk `Ulid.from_parts_seeded` (membatasi masukan negatif ke `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Mengembalikan ULID nil serba-nol (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Mengembalikan `true` jika dan hanya jika seluruh 128 bit bernilai nol. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Membangun dari 16 byte big-endian (stempel waktu 6-byte + keacakan 10-byte). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Menserialisasi menjadi 16 byte big-endian. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Mengekstrak stempel waktu milidetik Unix 48-bit. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Memformat sebagai 26 karakter Base32 Crockford huruf besar (juga digunakan oleh `Display`). |
| `UlidError` | `InvalidLength(Int)` atau `InvalidCharacter(Byte)` atau `Overflow` | Galat penguraian yang mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`. |

`Ulid` mengimplementasikan `Clone`, `PartialEq`, `Eq`, `Ord` (urutan leksikografis big-endian 128-bit yang cocok dengan Base32 Crockford), `Display`, dan `Debug`.

:::caution{title="Ulid.from_parts vs fungsi bebas from_parts"}
Metode statis `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` menerima larik acak 10-byte eksplisit, sedangkan fungsi bebas `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` meneruskannya ke `Ulid.from_parts_seeded`.
:::

### Contoh ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Fikstur uji deterministik melalui fungsi bebas berbenih:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — ID ramah-URL ringkas {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` membuat string acak pendek menggunakan pengambilan sampel penolakan bitmask pangkat-dua tanpa bias di atas byte CSPRNG OS (`core.sys.common.random_bytes`). Alfabet aman-URL 21-karakter bawaan (`A-Z`, `a-z`, `0-9`, `_`, `-`) menyediakan 126 bit entropi.

### Referensi API NanoID {#nanoid-api-reference}

| Item | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Panjang bawaan (21 karakter = 126 bit di atas 64 simbol). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Alfabet aman-URL bawaan (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Alias referensi ke `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Membuat ID aman-URL 21-karakter. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Membuat ID aman-URL sepanjang `n` karakter. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Mengambil sampel `n` skalar Unicode secara seragam dari `alphabet` UTF-8 hingga 256 skalar (maksimal 1024 byte mentah). |

**Aturan validasi alfabet:**

- `alphabet` yang kosong atau `n <= 0` mengembalikan `Text` kosong tanpa meminta entropi.
- UTF-8 yang tidak valid, panjang byte mentah di atas `1024`, atau lebih dari `256` skalar Unicode memicu panic sebelum entropi diminta.
- Setiap posisi sampel memancarkan satu skalar Unicode lengkap; misalnya, `generate_with_alphabet("é".as_bytes(), 4)` mengembalikan `"éééé"`.

### Contoh NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — ID terurut-waktu 64-bit {#core-id-snowflake-64-bit-time-ordered-ids}

Sebuah ID Snowflake mengemas tiga bidang tak bertanda ke dalam bilangan bulat 64-bit positif menggunakan **nol entropi acak**:

```text
bit 63      : 0 (selalu nonnegatif bila dibaca sebagai Int64 bertanda)
bits 62..22 : offset milidetik 41-bit sejak epoch_ms terkonfigurasi (~69,7 tahun)
bits 21..12 : worker_id 10-bit (0..=1023)
bits 11..0  : urutan per-milidetik 12-bit (0..=4095)
```

Jika jam sistem bergerak mundur (`now_ms < last_ts_ms`), `next_id` mengembalikan `SnowflakeError.ClockRegressed(delta_ms)` alih-alih memancarkan ID non-monoton. Jika jam sistem mendahului epoch yang dikonfigurasi (`now_ms < epoch_ms`), `next_id` mengembalikan `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Ketika seluruh 4.096 slot urutan dalam satu milidetik habis terpakai, `next_id` melakukan busy-spin hingga detak milidetik berikutnya.

### Referensi API Snowflake {#snowflake-api-reference}

| Item | Tanda tangan / Nilai | Deskripsi |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Lebar bit untuk bidang ID pekerja dan urutan. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Batas atas inklusif untuk ID pekerja dan urutan per-ms. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Offset geser bit di dalam ID 64-bit. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Epoch Twitter bawaan (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Membangun generator dengan epoch kustom; menolak `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Membangun menggunakan `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Memancarkan ID 64-bit berikutnya yang meningkat secara ketat. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Membaca ID pekerja atau epoch yang terikat pada generator. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Mengurai ID 64-bit menjadi stempel waktu, ID pekerja, dan urutan. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Tampilan terdekode baca-saja (bidang privat; mengimplementasikan `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` atau `ClockRegressed(UInt64)` atau `ClockBeforeEpoch(UInt64)` | Tipe galat yang mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`. |

### Contoh Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Batas keamanan: pengidentifikasi bukanlah rahasia {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Sumber entropi dan kebocoran informasi"}
- `uuid`, `ulid`, dan `nanoid` mengambil byte acaknya langsung dari CSPRNG OS melalui `core.sys.common.random_bytes` dan **memicu panic** jika entropi kernel tidak tersedia alih-alih memancarkan pengidentifikasi berentropi nol.
- `snowflake` mengambil **nol entropi acak** — keluarannya sepenuhnya ditentukan oleh waktu jam dinding, ID pekerja, dan nomor urut.
- `uuid` v7, `ulid`, dan `snowflake` menyematkan stempel waktu pembuatan secara sengaja; siapa pun yang memegang salah satunya dapat membaca kapan ID tersebut diterbitkan (dan untuk `snowflake`, menyimpulkan topologi pekerja serta laju penerbitannya).
- Jangan gunakan format `core.id` mana pun sebagai kunci kriptografi, MAC, atau rahasia pengaturan ulang kata sandi. Gunakan [`core.random.secure`](/id/docs/stdlib/random) untuk materi rahasia, [`core.hash`](/id/docs/stdlib/hash) untuk pengalamatan isi, dan [`core.mac`](/id/docs/stdlib/mac) untuk tag terautentikasi.
:::

## Status per modul {#per-module-status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) dan [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, pengurutan, dan pembuatan v4/v7 tercakup di bawah interpreter. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) dan [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — interpreter mencakup pembuatan, pemformatan, penguraian, `nil`/`from_bytes`/`to_bytes`, serta `Clone`/`Eq`/`Ord`/`Display`/`Debug`; paritas AOT native untuk argumen larik tetap masih dalam pelacakan. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — mencakup alfabet aman-URL bawaan, panjang kustom, dan validasi alfabet UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — rangkaian unit, properti, integrasi, dan regresi mencakup validasi `Snowflake.new`, konstanta tata letak, `SnowflakeError`, identitas parse/build, dan pengakses `SnowflakeParts`. |

## Lihat juga {#see-also}

- [`core.random`](/id/docs/stdlib/random) — byte CSPRNG OS (`secure`) vs PRNG yang dapat direproduksi (`deterministic`).
- [`core.hash`](/id/docs/stdlib/hash) — hashing kriptografis dan cepat untuk pengalamatan isi.
- [`core.mac`](/id/docs/stdlib/mac) — kode autentikasi pesan berkunci.
- [`core.time`](/id/docs/stdlib/time) — `SystemTime` jam dinding dan `Instant` monotonik.
