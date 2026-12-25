---
title: "core.compress — kodek kompresi"
description: "Kompresi Gzip, DEFLATE mentah, zlib, LZ4, Brotli, dan Zstd, pendekodean terbatas, serta pemilihan kodek."
status: regression-only
locale: "id"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/id/docs/stdlib/compress"
---

# `core.compress` — kodek kompresi {#core-compress-compression-codecs}

Gzip, DEFLATE mentah, zlib, LZ4, Brotli, dan Zstd menyediakan pengenkode
serta pendekode terbatas yang ditulis dalam Verum. `Identity` menyalin bita
tanpa kompresi.

## Dekode satu anggota gzip {#decode-one-gzip-member}

Program lengkap ini mendekode satu anggota gzip tetap dan memverifikasi
keluarannya. Jalankan dengan `verum run --tier interpret` di dalam sebuah
proyek.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Satu anggota gzip lengkap yang berisi bita UTF-8 dari "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

Contoh ini memverifikasi eksekusi interpreter. Hal ini tidak membuktikan
dukungan AOT asli untuk setiap operasi kompresi.

## Kontrak pendekodean {#decoding-contract}

Metode pendekodean di bawah ini menerima `input: &[Byte]`, nilai positif
`max_output_bytes: Int`, dan `out: &mut List<Byte>`. Metode-metode tersebut
mengembalikan `Result<Int, CompressError>` berupa jumlah bita yang
ditambahkan saat berhasil.

| Metode | Masukan yang diterima |
|---|---|
| `Gzip.decode` | Satu atau lebih anggota gzip lengkap yang berurutan. |
| `Gzip.decode_single` | Tepat satu anggota gzip lengkap. |
| `Deflate.decode` | Satu aliran DEFLATE mentah lengkap, tanpa kontainer. |
| `Zlib.decode` | Satu aliran zlib tunggal dengan jendela, header, dan checksum Adler-32 yang valid. |
| `Lz4.decode` | Bingkai LZ4 lengkap, termasuk bingkai yang dapat dilewati (*skippable frames*) dan blok dependen. |
| `Lz4.decode_raw` | Satu blok LZ4 mentah tunggal. |
| `Brotli.decode` | Tepat satu aliran Brotli lengkap. |
| `Zstd.decode` | Bingkai Zstandard lengkap, termasuk bingkai yang digabungkan dan yang dapat dilewati. |
| `Zstd.decode_with_dict` | Bingkai Zstandard dengan prefiks riwayat bersama atau kamus terlatih. |

Batas tersebut berlaku untuk jumlah bita yang ditambahkan di seluruh anggota
atau bingkai. Bita keluaran yang sudah ada sebelumnya tetap dipertahankan.
Kegagalan membiarkan `out` tidak berubah, termasuk ketika anggota berikutnya
gagal setelah anggota sebelumnya terdekode dengan benar. Pendekode menampung
keluarannya terlebih dahulu sebelum menambahkannya, sehingga anggarkan memori
untuk penyangga hasil dekode sekaligus tujuan alih-alih memperlakukan API
sebagai pembaca streaming.

Pendekodean gzip memvalidasi header, bidang header opsional, CRC header bila
ada, CRC32 muatan, dan ISIZE. DEFLATE mendukung blok tersimpan, Huffman
tetap, dan Huffman dinamis. Pohon kode yang tidak valid, simbol yang
dicadangkan, referensi balik yang mustahil, dan masukan yang terpotong
ditolak. Bita sisa di akhir, termasuk pengisian nol (*zero padding*),
ditolak; `decode_single` juga menolak anggota gzip kedua. Pemeriksaan CRC
dan panjang mendeteksi kerusakan data, tetapi tidak mengautentikasi
pengirimnya.

## Aliran Brotli {#brotli-streams}

Gunakan `Algorithm.Brotli` untuk konten HTTP yang dienkode dengan `br`.
Pendekode menggunakan [kamus statis RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)
secara otomatis. Referensi balik dapat melintasi batas meta-blok di dalam
jendela aliran. Bita yang sudah berada di dalam `out` tidak pernah memasuki
riwayat tersebut.

Batas `max_output_bytes` membatasi gabungan keluaran dari seluruh meta-blok.
`Brotli.decode` memeriksa pengisian (*padding*) akhir sebelum menambahkan bita
apa pun. Pemotongan aliran, bit pengisian bukan nol, dan data sisa di akhir,
termasuk aliran kedua, menghasilkan `CorruptInput`. Saat terjadi galat, `out`
tetap mempertahankan isi aslinya.

Interpreter dapat membaca aliran dari alat referensi Brotli dan menulis
aliran yang dapat didekode oleh alat tersebut. Saat mengompilasi pendekode
dari kode sumber, backend LLVM dapat melaporkan `Unproven native array storage`
untuk pembacaan larik terkemas (*packed array*) di [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr).
Jika Anda menemui diagnostik ini, jalankan proyek dengan `verum run --tier interpret`.

## Bingkai dan kamus Zstandard {#zstandard-frames-and-dictionaries}

Gunakan `Algorithm.Zstd` untuk bingkai biasa. Pendekode menerima blok mentah,
blok bita berulang, dan blok terkompresi. Pendekode memeriksa ukuran konten
yang dideklarasikan dan memverifikasi 32 bit rendah dari checksum XXH64 bila
tersedia. Setiap bingkai dimulai dengan riwayat baru. Isi tujuan sebelumnya
tidak dapat digunakan untuk memenuhi referensi balik.

Untuk kompresi dengan kamus, panggil `Zstd.encode_with_dict(input, dict, level, out)`
dan `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`. Berikan irisan
bita yang sama sebagai `dict` di kedua sisi. [Kamus Zstandard](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
terlatih mencakup pengidentifikasi, tabel entropi, dan jarak kecocokan awal.
Ketika suatu bingkai menentukan pengidentifikasi kamus bukan nol,
pengidentifikasi yang hilang atau berbeda menghasilkan `DictionaryMismatch`.
Riwayat mentah tidak memiliki pengidentifikasi. Catat prefiks yang tepat
secara terpisah karena pendekode tidak dapat mendeteksi prefiks mentah yang
berbeda secara andal.

## Batas dan galat {#limits-and-errors}

Batasi masukan terkompresi sebelum memanggil pendekode dan pilih anggaran
keluaran yang realistis bagi aplikasi. Batas ekspansi yang positif tidak
menggantikan batas pada ukuran permintaan masuk, permintaan konkuren, atau
format di dalam bita yang didekode. Untuk arsip tar terkompresi gzip,
dekode terlebih dahulu, lalu panggil [pembaca tar ketat](/id/docs/stdlib/archive#strict-complete-stream-reading)
dengan kebijakan sumber dayanya sendiri.

| Galat | Arti |
|---|---|
| `CorruptInput(Text)` | Pembingkaian tidak valid, pemotongan data, checksum, atau data terkompresi rusak. |
| `OutputTooLarge { limit }` | Batas keluaran tidak positif atau ekspansi melampaui anggaran. |
| `UnsupportedAlgorithm(Algorithm)` | Galat yang dideklarasikan untuk algoritma yang tidak tersedia. |
| `BufferTooSmall { need, have }` | Galat yang dideklarasikan untuk penyimpanan keluaran tetap yang tidak mencukupi. |
| `InvalidLevel { algo, level }` | Galat yang dideklarasikan untuk tingkat pengenkode yang tidak valid. |
| `DictionaryMismatch` | Kamus yang tidak kompatibel atau tidak tersedia. |
| `IoFailure(Text)` | Galat I/O atau pembawa luapan ukuran (misalnya pemeriksaan ukuran `Zstd.encode`). |

Antarmuka zlib dan LZ4 tidak menerima kamus prasetel. Aliran yang
mendeklarasikan kamus akan gagal dengan `DictionaryMismatch`.

## Memilih tingkat kompresi {#choose-a-compression-level}

Untuk `Gzip.encode`, `Deflate.encode`, dan `Zlib.encode`, tingkat 0 menyimpan
blok tanpa kompresi. Tingkat 1 hingga 9 mengatur kedalaman pencarian untuk
urutan berulang. Pengenkode menulis blok tersimpan atau blok Huffman tetap.
Tingkat di luar rentang akan memilih tingkat 6.

`Lz4.encode` menulis blok independen hingga 64 KiB dengan checksum blok dan
konten. Tingkat 1 hingga 12 mengendalikan upaya pencarian. Nilai lain memilih
tingkat 1. Gunakan `Lz4.encode_raw` ketika format di sekitarnya sudah
menyediakan pembingkaian dan pembaca mengharapkan satu blok tunggal.

`Brotli.encode` menerima tingkat 0 hingga 11 dan menggunakan jendela 22-bit.
Tingkat yang lebih tinggi memungkinkan tabel pencarian yang lebih besar dan
kecocokan yang lebih pendek. Tingkat di luar rentang akan memilih tingkat 4.
Gunakan `Brotli.encode_with(input, level, window_bits, out)` untuk mengatur
jendela antara 10 hingga 24 bit. Pengaturan jendela lainnya memilih 22.

`Zstd.encode` menggunakan blok mentah, deretan bita berulang, dan kecocokan
terhadap bita sebelumnya. Pengenkode menulis paling banyak satu kecocokan per
blok terkompresi. Tingkat 1–5 dan 6–22 memilih dua ukuran tabel pencarian.
Tingkat negatif hingga −131072 memilih tabel yang lebih kecil, dengan langkah
pencarian (*search stride*) dibatasi maksimal 64 bita. Tingkat 0 dan nilai di
luar rentang ini memilih tingkat 3. Pengenkode menghilangkan checksum konten
opsional. Angka tingkat tidak menyiratkan rasio kompresi yang sama dengan
pengenkode lainnya.

## Tata letak modul {#module-layout}

| Modul | Tipe dan operasi |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Pengenkode dan pendekode DEFLATE bersama dengan pembingkaian gzip dan zlib. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with`, dan `Brotli.decode`. |
| `core.compress.mod_zstd` | Bingkai Zstandard, riwayat mentah, dan kamus terlatih. |
| `core.compress.mod_lz4` | Bingkai LZ4 dan blok mentah. |

Implementasi Verum menggunakan CRC32 untuk gzip, Adler-32 untuk zlib,
XXH32 untuk LZ4, dan XXH64 untuk bingkai Zstandard. Periksa dependensi setiap
eksekutabel asli secara terpisah.

## Pemilihan algoritma {#algorithm-selection}

`Algorithm` berisi `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`, dan
`Identity`. `content_encoding()` mengembalikan token HTTP;
`Algorithm.from_content_encoding(&Text)` mengurai token secara tidak peka
huruf besar/kecil dan mengembalikan `Maybe.None` untuk token yang tidak
dikenal.

| Algoritma | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

Pembantu ini memetakan token `deflate` yang ambigu ke `Deflate` mentah.
Ketika suatu protokol memerlukan pembingkaian zlib, pilih `Algorithm.Zlib`
secara eksplisit.

## Protokol dan pengiriman {#protocol-and-dispatch}

`Codec` mendeklarasikan konstanta terkait `ALGORITHM` ditambah metode `encode`
dan `decode`. Pengenkodean menerima tingkat kompresi; pendekodean menerima
batas keluaran. Keduanya menerima irisan bita serta daftar keluaran yang
dapat dimutasi dan mengembalikan jumlah bita yang ditambahkan melalui
`Result<Int, CompressError>`. Tipe unit kodek bawaan (`Gzip`, `Deflate`,
`Zlib`, `Brotli`, `Zstd`, `Lz4`) memaparkan `ALGORITHM`, `encode`, dan `decode`
sebagai item inheren alih-alih blok `implement Codec for ...`.

Berikan sebuah `Algorithm` ke fungsi bebas `encode` dan `decode` untuk
memilih kodek saat runtime. Dengan `Algorithm.Identity`, kedua fungsi
menambahkan bita masukan ke tujuan yang ada. Pendekodean memerlukan batas
positif. Jika masukan melebihinya, cocokkan `CompressError.OutputTooLarge { limit }`
untuk membaca batas yang diberikan. Tujuan tetap berisi persis bita-bita
sebelumnya.

## Lihat juga {#see-also}

- [Pengemasan arsip](/id/docs/stdlib/archive) — entri bernama di dalam bita yang didekode.
- [Format pengenkodean](/id/docs/stdlib/encoding) — representasi data, termasuk JSON dan Base64.
- [Jaringan](/id/docs/stdlib/net) — integrasi HTTP dan transport.
- [Implementasi pendekode](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
