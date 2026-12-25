---
sidebar_position: 2
title: Frame QUIC (RFC 9000 §19)
description: Tata letak wire persis per byte dan klasifikasi setiap jenis frame QUIC di core.net.quic.frame.
locale: "id"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/id/docs/stdlib/net/quic/frames"
---

# Frame QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Setiap paket QUIC membawa urutan frame. Lapisan frame berada di
`core.net.quic.frame` (`core/net/quic/frame.vr`) dan mengekspor satu tipe
jumlah `QuicFrame` dengan 24 varian. Jumlah varian berbeda dari jumlah kode
jenis RFC karena beberapa kode wire berbagi satu varian (`AckFrame` mencakup
`0x02`/`0x03`, `StreamFrame` mencakup `0x08`–`0x0F`, `Datagram` mencakup
`0x30`/`0x31`) sementara beberapa konsep terbagi ke beberapa varian
(`MaxStreamsBidi` / `MaxStreamsUni`, `StreamsBlockedBidi` /
`StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). Varian terakhir adalah `Datagram`, dari RFC
9221. Setiap frame diserialisasikan sebagai:

```
Type (QUIC varint) || [bidang khusus-frame]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`, dan
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` menangani
serialisasi dan penguraian wire; kegagalan penguraian melaporkan `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)`, atau
`VarintFailure`).

## Katalog frame {#frame-catalogue}

| Jenis | Nama | Memicu-ACK | Probing | Modul | KAT |
|------:|------|:----------:|:-------:|-------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 kombinasi flag) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (transpor) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (aplikasi) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (tanpa-panjang / dengan-panjang) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Kolom "Memicu-ACK" (Ack-eliciting) menentukan apakah rekan (peer) harus
mengirim ACK dalam rentang `max_ack_delay`. "Probing" menandai frame yang
BOLEH berjalan pada jalur yang belum divalidasi (RFC 9000 §9.1). `QuicFrame`
mengekspor tiga predikat publik di `core/net/quic/frame.vr`:
`is_ack_eliciting()`, `is_probing()`, dan `is_flow_controlled()` (`true` hanya
untuk `StreamFrame`).

## Pengodean bilangan bulat panjang variabel {#variable-length-integer-encoding}

Setiap bidang frame bertanda `(i)` di RFC 9000 adalah varint QUIC (§16). Dua
bit teratas dari byte pertama mengodekan panjang total:

| Awalan | Panjang | Rentang nilai |
|:------:|:-------:|---------------|
| `00` | 1 byte | 0 ..= 63 |
| `01` | 2 byte | 0 ..= 16,383 |
| `10` | 4 byte | 0 ..= 2³⁰ − 1 |
| `11` | 8 byte | 0 ..= 2⁶² − 1 |

Primitifnya berada di `core.encoding.varint` sebagai `quic_encode`,
`quic_encode_into`, dan `quic_decode`. Setiap contoh kerja RFC 9000 §A.1
tercakup dalam [`varint_examples_errors_kat`](#references):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## Byte jenis frame STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) mengodekan tiga bit flag di dalam byte jenis itu sendiri:

```
Type = 0b00001OLF   di mana
  O = bit OFF (bidang offset hadir)
  L = bit LEN (bidang panjang hadir)
  F = bit FIN (frame terakhir pada aliran ini)
```

`core.net.quic.frame.encode_frame` selalu menyetel `L`, menyetel `O` jika dan
hanya jika `offset > 0`, dan menyetel `F` sesuai bidang `fin` pada frame.
Nilai byte jenis yang dihasilkan adalah:

| Jenis | Kondisi |
|:-----:|---------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Nilai `0x08`, `0x09`, `0x0C`, dan `0x0D` valid pada wire (bit `LEN` bersih —
panjang diturunkan dari paket pembungkusnya) dan diterima oleh
`decode_frame`. `encode_frame` hanya memancarkan bentuk dengan `L` disetel agar
beberapa frame dapat digabungkan di dalam satu paket.

Di `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(dipasangkan dengan `AssemblyBudget.from_caps`) memperhitungkan frame terkode
lengkap terhadap ruang paket dan jendela kemacetan. Hanya byte aplikasi yang
baru dipancarkan yang mengonsumsi kredit kontrol aliran koneksi. Aliran yang
ditutup dapat memancarkan `FIN` kosong ketika headernya muat, bahkan dengan
kredit data nol. Frame baru dimulai pada offset tak terkirim berikutnya, dan
kursor yang dikembalikan memilih aliran setelah aliran terakhir yang
memancarkan frame.

## Tata letak frame ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← panjang rentang pertama
    ACK Range (..) ... ,       ← pasangan (gap, range_length)
    [ECN Counts (..)],         ← tiga varint ketika type = 0x03
}
```

Rentang disimpan dalam urutan PN menurun. Jarak (gap) antara rentang `i` dan
rentang `i + 1` memenuhi `prev.smallest = curr.largest + gap + 2` (§19.3.1).
Trailer `ECN Counts` hadir jika dan hanya jika Type = `0x03` dan membawa tiga
varint untuk penghitung ECT(0), ECT(1), dan CE.

`AckRanges` (`core.net.quic.ack_ranges`) membungkus `List<AckRange>` sehingga
setiap pemanggilan `insert_pn` mempertahankan interval tidak tumpang tindih
yang menurun ketat dengan jarak ≥ 2 (diperiksa saat runtime melalui
`is_valid()`, dengan langkah pengurutan berpasangan, singleton, dan
penggabungan berdekatan diverifikasi secara formal oleh `verum verify` di
`v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Dua byte jenis yang berbeda mengodekan galat tingkat transpor versus galat
tingkat aplikasi (§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Bidang `frame_type` pada varian transpor mengidentifikasi frame sumber yang
memicu galat (`0` = generik). Tidak satu pun varian yang memicu ACK
(§13.2.1) — rekan (peer) TIDAK BOLEH membalas `CONNECTION_CLOSE` dengan ACK.
`core.net.quic.error.TransportErrorCode` mengatalogkan 17 galat transpor
terdaftar (`0x00` hingga `0x10`) ditambah `CRYPTO_ERROR_BASE = 0x0100` yang
digunakan untuk relai Alert TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Dua byte jenis membedakan datagram tanpa panjang versus datagram berawalan
panjang:

```
0x30: type | data (menghabiskan sisa paket)
0x31: type | length(i) | data
```

Gunakan bentuk dengan-panjang (`with_length: true`) ketika datagram bukan
frame terakhir di dalam paket; bentuk tanpa-panjang lebih ringan tetapi harus
menjadi terminal. `max_datagram_frame_size` (parameter transpor `0x20`)
mengiklankan dukungan rekan.

## Referensi {#references}

Berkas KAT dan spesifikasi referensi:

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
