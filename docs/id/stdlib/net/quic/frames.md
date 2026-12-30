---
sidebar_position: 2
title: "Frame QUIC (RFC 9000 §19)"
description: "Tata letak kawat persis per byte dan klasifikasi setiap jenis frame QUIC di core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges, dan core.net.quic.connection_sm.stream_assembler memiliki cakupan kesesuaian interpreter parsial bersama rangkaian payung core-tests/net/quic; kodek muatan penuh dan paritas AOT native tetap dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/id/docs/stdlib/net/quic/frames"
---

# Frame QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Setiap paket QUIC membawa barisan frame. Kodek frame berada di
`core.net.quic.frame` dan mengekspos satu tipe jumlah `QuicFrame` dengan 24
varian. Jumlah varian berbeda dari jumlah kode jenis RFC karena beberapa kode
kawat berbagi satu varian (`AckFrame` mencakup `0x02`/`0x03`, `StreamFrame`
mencakup `0x08`–`0x0F`, `Datagram` mencakup `0x30`/`0x31`) sementara konsep
berarah terpisah ke varian yang berbeda (`MaxStreamsBidi`/`MaxStreamsUni`,
`StreamsBlockedBidi`/`StreamsBlockedUni`,
`ConnectionCloseTransport`/`ConnectionCloseApplication`).

Setiap frame diserialisasikan sebagai:

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`, dan
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` menangani
serialisasi dan penguraian. Kegagalan dekode mengembalikan `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)`, atau
`VarintFailure`).

## Mulai cepat {#quick-start}

Lakukan pengodean dan pendekodean bolak-balik (*round-trip*) frame `MAX_DATA` RFC 9000 dalam Verum murni:

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Katalog frame {#frame-catalogue}

| Jenis | Nama | Memicu-ACK | Probing | Spesifikasi |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Ya | RFC 9000 §19.1 |
| `0x01` | `PING` | Ya | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Ya | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Ya | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Ya | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Ya | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 kombinasi flag) | Ya | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Ya | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Ya | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Ya | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Ya | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Ya | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Ya | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Ya | Ya | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Ya | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Ya | Ya | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Ya | Ya | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (transpor) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (aplikasi) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Ya | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (tanpa-len / dengan-len) | Ya | — | RFC 9221 |

`QuicFrame` mengekspos tiga predikat: `is_ack_eliciting()` (mendorong kewajiban
ACK peer dalam `max_ack_delay`), `is_probing()` (mengizinkan transmisi pada
jalur yang belum tervalidasi sesuai RFC 9000 §9.1), dan `is_flow_controlled()`
(`true` hanya untuk `StreamFrame`).

## Pengodean bilangan bulat panjang-variabel {#variable-length-integer-encoding}

Setiap bidang frame bertanda `(i)` di RFC 9000 adalah bilangan bulat
panjang-variabel QUIC (§16). Dua bit teratas dari byte pertama memilih lebar
byte terkode:

| Prefiks | Panjang | Rentang nilai |
| :---: | :---: | --- |
| `00` | 1 byte | `0 ..= 63` |
| `01` | 2 byte | `0 ..= 16,383` |
| `10` | 4 byte | `0 ..= 2³⁰ − 1` |
| `11` | 8 byte | `0 ..= 2⁶² − 1` |

Kodeknya berada di `core.encoding.varint` (`quic_encode`, `quic_encode_into`,
`quic_decode`):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Byte jenis frame `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) mengemas tiga bit flag ke dalam bit rendah byte jenis:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` selalu menyetel `L` (agar frame dapat digabung dengan aman dalam
satu paket), menyetel `O` jika dan hanya jika `offset > 0`, dan menyetel `F`
sesuai `fin`:

| Jenis | Kondisi |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Bentuk kawat `0x08`, `0x09`, `0x0C`, dan `0x0D` (`LEN` nol — frame meluas
hingga akhir paket) diterima oleh `decode_frame`.

Di `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(berpasangan dengan `AssemblyBudget.from_caps`) membebankan ukuran frame
terkode penuh terhadap kapasitas paket dan jendela kemacetan sementara hanya
membebankan byte aplikasi yang baru dipancarkan terhadap kredit kontrol aliran
koneksi. Stream yang tertutup dapat memancarkan frame `FIN` kosong bila
headernya muat, meskipun kredit data bernilai nol.

## Tata letak frame `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // panjang rentang pertama
    ACK Range (..) ... ,       // pasangan (gap, range_length)
    [ECN Counts (..)],         // tiga varint bila Type == 0x03
}
```

Rentang diurutkan dalam urutan nomor paket menurun dengan
`prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges`
(`core.net.quic.ack_ranges`) mempertahankan selang menurun ketat yang tidak
tumpang tindih dengan celah ≥ 2 di setiap pemanggilan `insert_pn` (diperiksa
melalui `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Dua byte jenis yang berbeda membedakan penutupan tingkat transpor dan tingkat
aplikasi (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Kedua varian tidak memicu ACK (§13.2.1).
`core.net.quic.error.TransportErrorCode` mendefinisikan 17 kode galat transpor
terdaftar (`0x00` hingga `0x10`) ditambah `CRYPTO_ERROR_BASE = 0x0100` untuk
meneruskan peringatan TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (mengonsumsi sisa paket)
0x31: type || length(i) || data    (panjang eksplisit, aman untuk digabung)
```

Dukungan peer diiklankan melalui parameter transpor
`max_datagram_frame_size` (`0x20`).

## Lihat juga {#see-also}

- [Ikhtisar `core.net.quic`](/id/docs/stdlib/net/quic/) — peta modul dan status kesesuaian.
- [Paket QUIC](/id/docs/stdlib/net/quic/packets) — cara frame terkode dibungkus dan dilindungi.
- [Pemulihan QUIC](/id/docs/stdlib/net/quic/recovery) — `AckRanges` dan penanganan deteksi kehilangan atas frame pemicu-ACK.
