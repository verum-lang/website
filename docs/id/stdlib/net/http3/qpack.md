---
sidebar_position: 3
title: Kompresi header QPACK (RFC 9204)
description: Tabel statis + dinamis, pengodean bilangan bulat berawalan, kodek Huffman, instruksi aliran enkoder / dekoder, dan bagian bidang.
locale: "id"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/id/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK adalah varian HPACK yang diadaptasi untuk pengiriman aliran di luar
urutan pada HTTP/3. Tidak seperti pembaruan tabel dinamis di dalam aliran
pada HPACK, QPACK mengisolasi mutasi tabel ke aliran *enkoder* dan *dekoder*
terpisah sehingga bagian bidang (field section) pada aliran permintaan dapat
mereferensikan tabel tanpa menimbulkan pemblokiran head-of-line.

Modularitas `core.net.h3.qpack`:

| Modul | Peran |
|-------|-------|
| `qpack.static_table` | RFC 9204 Lampiran A — 99 entri statis |
| `qpack.dynamic_table` | Tabel berbatas byte dengan penggusuran tertua terlebih dahulu |
| `qpack.integer` | Kodek bilangan bulat berawalan (§4.1.1) |
| `qpack.huffman` | Enkoder / dekoder Huffman (RFC 7541 Lampiran B) |
| `qpack.encoder` | Pemancar bagian bidang |
| `qpack.decoder` | Pengurai bagian bidang + `QpackHeaderField` |
| `qpack.instructions` | Opcode aliran enkoder + dekoder |
| `qpack.session` | Pembungkus yang menghubungkan enkoder/dekoder ke alirannya |

## Bilangan bulat berawalan (§4.1.1) {#prefixed-integers-4-1-1}

Bilangan bulat dikodekan dengan awalan panjang variabel pada bit rendah
dari byte pertama ditambah byte lanjutan dengan bit teratas disetel:

```
if value < 2^N - 1:
    emit [opcode | value]           ← awalan N-bit + opcode
else:
    emit [opcode | (2^N - 1)]       ← luapan masker (mask overflow)
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← bit lanjutan disetel
        remaining /= 128
    emit [remaining]                ← byte terakhir, bit teratas bersih
```

Contoh (awalan 5-bit dengan opcode 0x00):

| Nilai | Wire |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (batas sebaris lalu lanjutan 0) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (dengan opcode 0xC0, awalan 5-bit) |

Lihat [`qpack_integer_kat`](#references).

## Tabel statis (§3.2.2) {#static-table-3-2-2}

99 entri yang ditetapkan saat waktu spesifikasi. Baris-baris utama:

| Indeks | Nama | Nilai |
|-------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Gunakan `core.net.h3.qpack.static_table.get(index)` untuk membaca suatu entri.
Dekoder bidang mengembalikan nama dan nilai berindeks secara berurutan. Bidang
berindeks statis dengan indeks 99 mengembalikan
`QpackDecodeError.InvalidIndex(99)`. Bidang berindeks dinamis di dalam dekoder
bagian bidang mengembalikan `DynamicTableNotSupported`. Gunakan sebuah sesi
untuk mendekode bagian yang merujuk ke entri dinamis.

## Tabel dinamis (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` menetapkan batas atas dalam satuan byte.
Tabel dimulai pada kapasitas nol. `set_capacity` menolak nilai di atas batas
dengan `DynamicTableError.CapacityExceedsSettings`. Setiap entri memakan biaya
sebesar panjang byte UTF-8 dari nama dan nilainya ditambah 32 byte. Penggusuran
dimulai dari entri tertua dan berhenti pada entri yang masih memiliki
referensi.

`insert` dan `duplicate` mengembalikan indeks absolut `UInt64`.
`get_by_absolute` mengembalikan `Maybe<DynEntry>`. Bagian bidang menggunakan
indeks relatif terhadap basis bagian, termasuk indeks pasca-basis untuk entri
yang lebih baru.

Lihat [`qpack_dynamic_table`](#references).

## Instruksi aliran enkoder (§4.3.1) {#encoder-stream-instructions-4-3-1}

Taksonomi opcode (bit tinggi dari byte pertama):

| Opcode | Instruksi | Lebar awalan |
|:------:|-----------|:------------:|
| `001` | Set Dynamic Table Capacity | 5 bit |
| `1T`  | Insert with Name Reference (T = flag statis) | 6 bit |
| `01H` | Insert with Literal Name (H = flag Huffman) | 5 bit |
| `000` | Duplicate (rujuk entri yang ada) | 5 bit |

Tata letak byte opcode:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → statis, T=0 → dinamis)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Lihat [`qpack_instructions_kat`](#references).

## Instruksi aliran dekoder (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Opcode | Instruksi | Lebar awalan |
|:------:|-----------|:------------:|
| `1`    | Section Acknowledgement | 7 bit |
| `01`   | Stream Cancellation | 6 bit |
| `00`   | Insert Count Increment | 6 bit |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Bagian bidang (§4.5) {#field-sections-4-5}

Bagian bidang (field section) adalah muatan dari frame `HEADERS` atau
`PUSH_PROMISE`. Awalan:

```
[Encoded Required Insert Count (awalan 8-bit, varint)]
[Sign-bit + Delta Base (awalan 7-bit, varint)]
[baris-baris bidang...]
```

Bagian khusus statis dimulai dengan `0x00 0x00`. Bit tinggi pada byte
berikutnya mengidentifikasi representasinya. `T` memilih tabel statis ketika
disetel, `N` menandai bidang yang tidak boleh diindeks, dan `H` menunjukkan
nama Huffman.

| Opcode | Baris bidang | Awalan |
|:------:|--------------|:------:|
| `1T` | Berindeks | 6 bit |
| `01NT` | Literal dengan referensi nama | 4 bit |
| `001NH` | Literal dengan nama literal | 3 bit |
| `0001` | Berindeks, pasca-basis | 4 bit |
| `0000N` | Literal dengan referensi nama pasca-basis | 3 bit |

Contoh — `:method: GET` (indeks statis 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — baris bidang berindeks, statis
```

Contoh — baris permintaan tiga bidang untuk `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (statis 17)
[0xD7]             ← :scheme https (statis 23)
[0xC1]             ← :path / (statis 1)
```

Lihat [`qpack_field_section_kat`](#references).

## Kodek Huffman (RFC 7541 Lampiran B) {#huffman-codec-rfc-7541-appendix-b}

QPACK menggunakan kembali tabel Huffman HPACK. String di dalam baris bidang
membawa bit awal yang menunjukkan pengodean Huffman versus literal:

```
[H x x x x x x x]   ← H = flag Huffman, awalan 7-bit untuk panjang
[byte terkode...]
```

Enkoder memilih Huffman jika dan hanya jika panjang terkode lebih pendek
secara ketat daripada panjang byte mentah. Lihat
[`qpack_huffman_roundtrip`](#references) dan
[`rfc9204_qpack_huffman`](#references).

Dekoder publik menerima nol hingga tujuh bit satu di akhir dari awalan EOS.
Dekoder menolak kode EOS lengkap di dalam masukan, padding yang lebih panjang,
dan codeword yang tidak lengkap. Dengan buku kode RFC, `www.example.com`
menggunakan 89 bit konten dan menempati 12 byte. Interpreter juga melakukan
round-trip penuh untuk seluruh alfabet 256-byte. Kompilasi natif di macOS
saat ini berhenti saat menurunkan larik kerja berukuran tetap milik dekoder.

## Permukaan API {#api-surface}

Gunakan `core.net.h3.qpack.encode_field_section` dan `decode_field_section`
untuk bagian tanpa status (stateless) dengan `QpackHeaderField`. Untuk nilai
`HeaderField` HTTP/2, `core.net.http3.qpack` mengekspor `QpackEncoder` dan
`QpackDecoder`. Setiap instans memiliki status sesi yang dapat diubah
(mutable). Konstruksikan keduanya dengan kapasitas tabel dan batas aliran
terblokir yang telah disepakati.

1. Panggil `encode` pada enkoder yang dapat diubah. Metode ini menambahkan
   bagian bidang dan pembaruan aliran enkoder apa pun ke penyangga keluaran
   terpisah.
2. Masukkan pembaruan terurut ke `feed_encoder_stream`. Satu pemanggilan dapat
   memasok sebagian instruksi. Panggil `decode` pada dekoder yang dapat
   diubah dengan ID aliran dan bagian bidang yang lengkap.
3. Pada `DecodeOutput.Blocked`, simpan masukan dan coba lagi pada aliran yang
   sama setelah pembaruan lebih lanjut tiba. Jika membatalkan aliran, panggil
   `cancel_stream`. Melebihi batas yang dinegosiasikan mengembalikan
   `BlockedStreamLimitExceeded`.
4. Kirim byte dari `take_decoder_stream` ke `feed_decoder_stream` milik rekan
   (peer). Umpan balik tersebut mencakup pengakuan (acknowledgment),
   penambahan hitungan penyisipan, dan pembatalan yang melepaskan referensi
   yang masih tertunda.

## Referensi {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
