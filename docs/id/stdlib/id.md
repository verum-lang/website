---
sidebar_position: 10
title: "id — pengidentifikasi unik"
description: UUID, ULID, NanoID, dan Snowflake. Bukan primitif bahasa — semuanya membaca jam dan mengambil entropi.
status: partial
locale: "id"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/id/docs/stdlib/id"
---

# `core.id` — pengidentifikasi unik {#core-id-unique-identifiers}

Generator untuk pengidentifikasi yang tidak boleh bertabrakan.

Modul-modul ini dahulu berada di `core/base/` hingga hukum cincin stdlib mengukur
konsekuensinya: `base` berada di cincin 0, kosakata milik bahasa itu sendiri, dan
modul-modul ini memasang `core.time.system_time` (cincin 2). `core.base.snowflake`
seolah mengklaim bahwa ID Snowflake adalah primitif BAHASA,
bersisian dengan `Maybe` dan `Result`. Nyatanya tidak — ia hanyalah cap waktu, id
mesin, dan nomor urut.

| modul | bentuk |
|---|---|
| `core.id.uuid` | UUID RFC 9562 |
| `core.id.ulid` | dapat diurutkan secara leksikografis, berawalan cap waktu (base32 Crockford) |
| `core.id.nanoid` | pendek, aman-URL, hanya entropi — 21 karakter, 126 bit |
| `core.id.snowflake` | 64-bit: cap waktu + mesin + urutan |

## Alfabet NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` menerima irisan byte UTF-8 dengan hingga 256 simbol. Setiap simbol yang diambil sampelnya adalah satu skalar Unicode utuh. Dengan alfabet `é` dan panjang yang diminta empat, hasilnya adalah `éééé`. Alfabet yang cacat atau berukuran berlebih menyebabkan panic sebelum generator meminta entropi. Alfabet kosong atau panjang yang diminta tidak positif mengembalikan teks kosong.

## Format teks ULID {#ulid-text-format}

`Ulid.parse` dan `parse` membaca 26 digit Base32 Crockford yang sama. Keduanya menerima masukan huruf kecil serta alias I dan L untuk 1 dan O untuk 0. Digit pertama harus didekode ke 0 hingga 7. Nilai yang lebih besar mengembalikan `UlidError.Overflow`. Pemformat memancarkan digit huruf besar dengan cap waktu diikuti seluruh sepuluh byte entropi dalam urutan jaringan. [Spesifikasi ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Pengurutan UUID {#uuid-ordering}

`Uuid` mengimplementasikan `Clone`, `Eq`, dan `Ord`. Perbandingan memeriksa ke-16 byte urutan jaringan secara leksikografis. Sebagai contoh, `7fffffff-ffff-ffff-ffff-ffffffffffff` diurutkan sebelum `80000000-0000-0000-0000-000000000000`. Urutan yang sama berlaku ketika UUID mengidentifikasi sumber dalam himpunan GTID MySQL.

## Pendekodean Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` mendekode pengidentifikasi Snowflake 64-bit menjadi nilai `SnowflakeParts` yang medan-medannya bersifat privat. Pemanggil memeriksa komponen hasil dekode melalui pengakses publik hanya-baca `parts.timestamp_ms()`, `parts.worker_id()`, dan `parts.sequence()`; pembacaan atau mutasi medan secara langsung gagal pada pemeriksaan visibilitas (`E202`). `SnowflakeParts` mengimplementasikan `PartialEq`, `Eq`, dan `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Pengidentifikasi bukanlah rahasia {#an-identifier-is-not-a-secret}

Keempatnya mengambil dari [`core.random.secure`](/id/docs/stdlib/random), sehingga
entropinya terjamin. Itu adalah properti dari GENERATOR, bukan properti dari
formatnya: `ulid` dan `snowflake` menyematkan cap waktu secara sengaja dan mengungkap
waktu pembuatannya kepada siapa pun yang memegangnya. Jika Anda membutuhkan nilai yang
tidak dapat dikorelasikan oleh pengamat, `nanoid` tidak membawa struktur — atau ambil
byte-nya sendiri.

Tidak satu pun dari ini merupakan hash. Untuk pengalamatan berbasis konten lihat
[`core.hash.crypto`](/id/docs/stdlib/hash); untuk tag berkunci lihat
[`core.mac`](/id/docs/stdlib/mac).

## Status per modul {#per-module-status}

| berkas | status | rincian |
|---|---|---|
| `uuid.vr`            | **parsial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` dan `Uuid.from_bytes` sudah stabil. |
| `ulid.vr` | **parsial** | `Ulid.new()`, `Ulid.now()`, dan `generate()` membaca jam sistem dan sepuluh byte entropi sistem operasi. Kegagalan entropi menghentikan pembuatan. Interpreter mendukung pembuatan, pemformatan, penguraian, dan konstruksi eksplisit dari bagian-bagian. Kompilasi natif atas argumen larik-tetap pada `Ulid.from_parts` memerlukan dukungan untuk penyimpanan argumennya. [Uji kesesuaian ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **parsial** | [Uji NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) mencakup alfabet aman-URL dan panjang bawaan. Generator kustom memeriksa alfabet UTF-8-nya dan mengambil sampel satu karakter per posisi keluaran. |
| `snowflake.vr`       | **parsial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — rangkaian uji unit, properti, integrasi, dan regresi lolos baik di bawah interpreter maupun AOT natif. Perilaku yang tercakup meliputi validasi `Snowflake.new`, konstanta tata letak, varian `SnowflakeError` dan kesamaannya, identitas urai-lalu-bangun, serta pengakses hanya-baca dan kesamaan `SnowflakeParts`. |
