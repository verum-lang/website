---
sidebar_position: 35
title: "core.compress — kodek kompresi"
description: "Kodek Gzip, DEFLATE mentah, zlib, Brotli, Zstd (dengan kamus), dan LZ4 dalam Verum murni dengan pendekodean terbatas, perlindungan bom dekompresi, dan penyaluran algoritme saat runtime."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus untuk mod_gzip, mod_lz4, mod_brotli, dan mod_zstd (stable) serta mencakup permukaan dispatch Algorithm dan CompressError tingkat atas dalam core-tests/compress/mod (partial); paritas AOT natif penuh tetap dilacak."
locale: "id"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/id/docs/stdlib/compress"
---

# `core.compress` — Kodek kompresi {#core-compress-compression-codecs}

`core.compress` menyediakan pengenkode sekali jalan (one-shot) dan pendekode terbatas dalam Verum murni pada **Cincin 5 (domain)** yang mencakup **Gzip** (RFC 1952), **DEFLATE mentah** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard** (RFC 8878, termasuk kamus mentah dan terlatih), **LZ4** (blok berbingkai dan mentah), serta **Identity** (penerusan no-op).

Setiap pendekode memberlakukan batas atas `max_output_bytes` positif secara eksplisit untuk menghentikan bom dekompresi dan menampung bita terdekode secara transaksional sehingga galat apa pun membiarkan penyangga tujuan pemanggil tetap utuh.

## Memilih kodek kompresi {#choosing-a-compression-codec}

| Kodek / API | Modul | Paling cocok untuk | Catatan |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Penyimpanan serbaguna, RPC, dan muatan kecil yang berulang | Rasio dan kecepatan tinggi; mendukung kamus mentah dan terlatih (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Cache ultra-cepat, bingkai WAL, dan jalur pipa waktu nyata | Berbingkai (`encode`/`decode` dengan XXH32) atau blok mentah (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Aset HTTP/web statis (`Content-Encoding: br`) | Rasio kompresi teks/HTML/JS tertinggi |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | HTTP lama (`gzip`), arsip `.tar.gz`, dan interoperabilitas universal | Gzip RFC 1952 (`Gzip`), zlib RFC 1950, dan DEFLATE mentah RFC 1951 |
| **Penyaluran dinamis** | `core.compress.Algorithm` | Menegosiasikan header `Content-Encoding` saat runtime | `Algorithm.from_content_encoding` + `encode`/`decode` tingkat atas (termasuk `Identity`) |

## Mulai cepat {#quick-start}

### Dekode satu anggota gzip {#decode-a-gzip-member}

Program lengkap ini mendekode satu anggota gzip tetap dan memverifikasi keluarannya (jalankan dengan `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Satu anggota gzip lengkap yang berisi bita UTF-8 dari "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Penyaluran `Content-Encoding` runtime dan kamus Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Bingkai LZ4 vs blok mentah {#lz4-frames-vs-raw-blocks}

Gunakan `Lz4.encode` / `Lz4.decode` untuk aliran berbingkai deskripsi-diri dengan checksum XXH32 blok dan konten, atau `Lz4.encode_raw` / `Lz4.decode_raw` ketika kontainer pelingkup sudah menyediakan pembingkaian dan pemeriksaan integritas:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Memilih kodek {#choosing-a-codec}

| Kodek | Pemeriksaan integritas | Kamus | Kasus penggunaan lazim |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (ditambah CRC-16 header opsional) | Tidak | HTTP `Content-Encoding: gzip`, arsip `.tar.gz`, interoperabilitas perkakas portabel. |
| `Deflate` | Tidak ada | Tidak | Aliran RFC 1951 mentah di dalam kontainer tingkat lebih tinggi (permessage-deflate WebSocket, zip). |
| `Zlib` | Adler-32 | Ditolak (`DictionaryMismatch`) | Aliran `IDAT` PNG dan muatan berbingkai RFC 1950. |
| `Brotli` | Validasi aliran bit | Kamus statis RFC 7932 tertanam | HTTP `Content-Encoding: br` untuk aset HTML, CSS, JavaScript, dan JSON. |
| `Zstd` | XXH64 opsional (diverifikasi saat dekode) | Prefiks riwayat mentah atau kamus RFC 8878 terlatih | Bundel `.tar.zst`, muatan RPC, halaman basis data, kamus pesan kecil. |
| `Lz4` | XXH32 (mode berbingkai) / Tidak ada (mode mentah) | Ditolak (`DictionaryMismatch`) | Jalur pipa peka-latensi, penyangga IPC/RDMA, blok log. |
| `Identity` | Tidak ada | Tidak | Cadangan negosiasi pass-through dengan penjaga `max_output_bytes` yang sama. |

## Tata letak modul {#module-layout}

| Modul | Ekspor | Checksum / pembingkaian |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, protokol `Codec`, fungsi bebas `encode` dan `decode`. | Penyalur runtime di seluruh kodek + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Kodek DEFLATE bersama; CRC-32 + ISIZE untuk gzip, Adler-32 untuk zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Aliran bit RFC 7932 + kamus statis tertanam. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Bingkai RFC 8878, verifikasi checksum konten XXH64, kamus mentah & terlatih. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Bingkai standar/dapat-dilewati LZ4 (checksum blok & konten XXH32) + blok mentah. |

## `Algorithm` dan negosiasi HTTP {#algorithm-and-http-negotiation}

`Algorithm` memiliki tujuh varian serta mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`:

| Varian | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Catatan |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Cocok dengan `"gzip"` (tak peka huruf besar/kecil ASCII) | Kontainer RFC 1952 di sekeliling DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Cocok dengan `"deflate"` | DEFLATE RFC 1951 mentah (tanpa pembungkus). |
| `Algorithm.Zlib` | `"deflate"` | *(pilih `Algorithm.Zlib` secara eksplisit)* | Kontainer zlib RFC 1950; berbagi token HTTP dengan `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Cocok dengan `"br"` | Kodek optimal-teks padat RFC 7932. |
| `Algorithm.Zstd` | `"zstd"` | Cocok dengan `"zstd"` | Kodek kecepatan/rasio dapat-disetel RFC 8878. |
| `Algorithm.Lz4` | `"lz4"` | Cocok dengan `"lz4"` | Kodek bingkai/blok berkecepatan tinggi. |
| `Algorithm.Identity` | `"identity"` | Cocok dengan `"identity"` | Penerusan no-op. |

Token tak dikenal mengembalikan `Maybe.None`. Karena token `"deflate"` HTTP bersifat ambigu, `from_content_encoding` memetakannya ke `Algorithm.Deflate` mentah; pilih `Algorithm.Zlib` secara eksplisit bila rekan menggunakan pembingkaian zlib.

## Protokol `Codec` vs struct kodek unit {#codec-protocol-vs-unit-codec-structs}

`core.compress` mendefinisikan protokol `Codec` sekali jalan di samping fungsi bebas penyaluran runtime:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Metode inheren pada struct kodek unit bawaan"}
Tipe unit kodek bawaan (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) mengekspos `ALGORITHM`, `encode`, `decode`, dan ekstensi khusus kodek sebagai item inheren alih-alih blok `implement Codec for ...`. Panggil secara langsung (seperti `Gzip.encode(...)`) ketika algoritmenya diketahui secara statis, atau gunakan `core.compress.encode(algo, ...)` dan `core.compress.decode(algo, ...)` untuk penyaluran runtime.
:::

## Metode kodek dan tingkat kompresi {#codec-methods-and-compression-levels}

Semua pengenkode mengembalikan `Result<Int, CompressError>` berisi jumlah bita yang ditambahkan ke `out`. Semua pendekode menerima `input: &[Byte]`, `max_output_bytes: Int` positif, dan `out: &mut List<Byte>`, mengembalikan jumlah bita terdekode yang ditambahkan.

| Kodek | Metode | Tingkat (bawaan / cadangan di luar rentang) | Perilaku pendekodean |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` disimpan, `1..=9` kedalaman pencarian (bawaan & cadangan `6`). | `decode` membaca 1+ anggota gzip lengkap berurutan; `decode_single` menerima tepat satu anggota. Memvalidasi CRC16 header (jika ada), CRC-32 muatan, dan ISIZE. Menolak bita sisa termasuk padding nol. |
| `Deflate` | `encode`, `decode` | `0` disimpan, `1..=9` kedalaman pencarian (bawaan & cadangan `6`). | Mendekode satu aliran DEFLATE mentah lengkap (blok tersimpan, Huffman tetap, dan Huffman dinamis); menolak bita sisa. |
| `Zlib` | `encode`, `decode` | `0` disimpan, `1..=9` kedalaman pencarian (bawaan & cadangan `6`). | Mendekode satu aliran zlib, memvalidasi bit periksa CMF/FLG dan akhiran Adler-32. Aliran berkamus pra-setel gagal dengan `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (bawaan & cadangan `4`); `window_bits` `10..=24` (bawaan & cadangan `22`). | Mendekode satu aliran RFC 7932 lengkap menggunakan kamus statis tertanam; menolak bit padding akhir bukan nol dan bita sisa. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` dan tingkat cepat negatif `-131072..=-1` (bawaan, `0`, & cadangan `3`). | Mendekode bingkai standar dan dapat-dilewati yang dirangkai, memverifikasi ukuran konten terdeklarasi dan checksum XXH64 bila ada. Pengenkode menulis paling banyak satu kecocokan per blok terkompresi dan menghilangkan checksum opsional. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (bawaan & cadangan `1`). | `encode` menulis blok independen 64 KiB dengan checksum XXH32 blok & konten. `decode` membaca bingkai standar dan dapat-dilewati (termasuk blok dependen); ID kamus pra-setel gagal dengan `DictionaryMismatch`. `encode_raw`/`decode_raw` beroperasi pada satu blok tak berbingkai. |

### Kamus Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` dan `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` menerima [kamus RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) terlatih (membawa magic `0xec30a437`, ID kamus bukan nol, tabel entropi, dan offset ulang) atau prefiks riwayat mentah:

- Kamus terlatih menyematkan ID-nya dalam header bingkai; ID yang hilang atau tidak cocok menghasilkan `CompressError.DictionaryMismatch`.
- Prefiks mentah tidak membawa ID; pemanggil harus menyediakan irisan bita yang sama persis saat enkode maupun dekode.

## Perlindungan bom dekompresi dan semantik transaksional {#decompression-bomb-protection-and-transactional-semantics}

Setiap pendekode menegakkan tiga invarian keamanan:

1. **Batas positif wajib:** `max_output_bytes <= 0` langsung gagal dengan `CompressError.OutputTooLarge { limit: max_output_bytes }`. Batas ini membatasi total bita yang ditambahkan di seluruh anggota atau bingkai yang dirangkai.
2. **Keluaran transaksional:** Pendekode menampung bita terdekode di dalam penyangga internal dan hanya menambahkannya ke `out` setelah seluruh pemeriksaan pembingkaian, checksum, dan bita sisa berhasil. Kegagalan apa pun — bahkan pada anggota kedua setelah anggota sebelumnya berhasil — membiarkan bita `out` yang ada tetap utuh.
3. **Riwayat terisolasi:** Bita yang sudah ada di `out` sebelum pemanggilan tidak pernah terlihat oleh referensi-balik LZ77.

:::caution{title="Penganggaran memori dan batas berlapis"}
Karena pendekode menampung keluaran terdekode sebelum menambahkannya ke `out`, memori puncak selama pendekodean bisa mencapai dua kali ukuran muatan terdekode. Selalu batasi ukuran masukan terkompresi sebelum mendekode, pilih `max_output_bytes` yang realistis, dan — untuk arsip terkompresi seperti `.tar.gz` — ikuti dekompresi dengan [pembaca tar ketat](/id/docs/stdlib/archive#strict-complete-stream-reading) beserta `TarReadLimits`-nya sendiri. Checksum (CRC-32, Adler-32, XXH32, XXH64) hanya mendeteksi kerusakan data; checksum tidak mengautentikasi pengirim tak tepercaya.
:::

## Taksonomi galat {#error-taxonomy}

`CompressError` mengimplementasikan `Display`, `Debug`, `PartialEq`, dan `Eq`:

| Varian | Field publik / muatan | Kapan dikembalikan |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Magic buruk, header/pohon/referensi-balik tidak valid, pemotongan, ketidakcocokan checksum, padding bukan nol, atau bita sisa. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, ekspansi melampaui `max_output_bytes`, atau luapan ukuran daftar keluaran. |
| `DictionaryMismatch` | *(tidak ada)* | ID kamus Zstd hilang/tidak cocok, atau bendera kamus pra-setel disetel dalam aliran zlib atau LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Galat terdeklarasi untuk algoritme yang tidak tersedia. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Galat terdeklarasi untuk penyimpanan keluaran tetap yang tidak mencukupi. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Galat terdeklarasi untuk tingkat pengenkode yang tidak valid. |
| `IoFailure` | `(Text)` | Galat I/O atau luapan batas ukuran (misalnya pemeriksaan ukuran `Zstd.encode`). |

## Keterbatasan saat ini {#current-limitations}

- **Diagnostik build sumber AOT natif Brotli:** Di bawah interpreter, `Brotli` mengodekan dan mendekode aliran referensi dengan bersih. Mengompilasi `br_compressed` di `core/compress/mod_brotli.vr` melalui backend LLVM dapat melaporkan `Unproven native array storage`; jalankan proyek terdampak dengan `verum run --tier interpret`.
- **API penyangga sekali jalan:** Adaptor pembungkus `Read`/`Write` streaming belum tersedia; kodek beroperasi pada irisan dalam memori dan penyangga `List<Byte>` lengkap.

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — token `Algorithm`, penguraian tak peka huruf besar/kecil, dan cakupan `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — DEFLATE mentah, gzip multi-anggota, kegagalan CRC/ISIZE, dan zlib di bawah interpreter. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — blok mentah, aliran berbingkai, batas, offset rusak, dan checksum XXH32 di bawah interpreter. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — transformasi kamus statis, konteks blok, batas pendekodean, dan aliran cacat di bawah interpreter. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — checksum, kamus mentah/terlatih, bingkai terangkai, pendekodean Huffman/FSE, dan batas di bawah interpreter. |

## Lihat juga {#see-also}

- [`core.archive`](/id/docs/stdlib/archive) — pengemasan tar yang dikomposisikan di atas `core.compress`.
- [`core.encoding`](/id/docs/stdlib/encoding) — kodek JSON, Base64, hex, dan varint.
- [`core.net`](/id/docs/stdlib/net) — integrasi transpor HTTP `Content-Encoding`.
