---
sidebar_position: 3
title: "Paket QUIC (RFC 9000 §17)"
description: "Tata letak paket header panjang dan header pendek, Negosiasi Versi, Retry, pengodean nomor paket, serta alur pembangunan/penerimaan terproteksi."
status: partial
status_detail: "Kodek header paket, penggabungan (coalescing), dan alur TX/RX/Retry memiliki cakupan kesesuaian interpreter parsial di seluruh core-tests/net/quic/packet dan core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/id/docs/stdlib/net/quic/packets"
---

# Paket QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Kodek paket teks polos berada di `core.net.quic.packet` dan memaparkan tipe jumlah `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`) beserta `parse_long`, `parse_short`, `encode_packet_number_len`, dan `decode_packet_number` (seluruh bidang pada `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader`, dan `Packet.VersionNegotiation` bersifat privat untuk `core.net.quic.packet`). Alur TX, RX, penggabungan (coalescing), dan Retry terproteksi yang memadukan penyegelan AEAD dan perlindungan header berada di `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Mulai cepat {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Periksa dukungan QUIC v1 dan deteksi versi greased RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Potong nomor paket 0x0001_0005 dengan largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Dekode paket Initial teks polos (PN 1-byte, DCID 4-byte, SCID/token kosong).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Paket header panjang (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // byte PN + payload + tag AEAD 16-byte
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Bit tipe panjang `TT` memilih `LongPacketType`:

| Bit tipe | Subtipe | Byte pertama (pasca-HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (tanpa nomor paket) |

Menurut RFC 9000 §17.2, bit cadangan `RR` harus bernilai `0` setelah pelepasan perlindungan header (`TransportErrorCode.PROTOCOL_VIOLATION` pada bit yang tidak nol; validasi bit cadangan dan bit tetap pasca-HP belum ditegakkan secara otomatis di `packet.vr` / `rx.vr`).

### Initial, Handshake, dan 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Paket Initial membawa bingkai `CRYPTO` dan `ACK` awal ditambah token Retry atau `NEW_TOKEN` opsional. Contoh tata letak teks polos untuk paket Initial bertoken kosong dengan DCID 4-byte:

```text
0xC0                                       // byte pertama, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // DCID 4-byte
0x00                                       // SCID kosong
0x00                                       // panjang token kosong
0x04                                       // Length = 4 (1 PN + 3 payload)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // payload
```

Paket Handshake dan 0-RTT menggunakan tata letak header yang sama tanpa bidang Token, dan hanya berbeda pada bit tipe serta kunci enkripsinya.

### Retry (§17.2.5) {#retry-17-2-5}

Paket Retry QUIC v1 membawa CID sumber pilihan server, token Retry buram, dan tag integritas `AEAD_AES_128_GCM` 16-byte yang dihitung di atas kunci dan nonce tetap RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // byte pertama, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[panjang DCID + DCID]
[panjang SCID + SCID]
[Token Retry (bervariasi)]
[Tag Integritas (16 byte)]
```

Gunakan `core.net.quic.connection_sm.retry.build_server_retry` di server dan `accept_retry` di klien; `accept_retry` memverifikasi tag dan menurunkan kunci Initial baru dari SCID Retry server ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Negosiasi Versi (§17.2.1) {#version-negotiation-17-2-1}

Ketika `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` mendekode paket Version Negotiation yang berisi daftar versi didukung 4-byte. `core.net.quic.version` mendefinisikan `VERSION_1` (`0x00000001`), `VERSION_2` (`0x6B3343CF`, RFC 9369), dan `VERSION_NEGOTIATION` (`0x00000000`). `is_supported(v)` menerima `VERSION_1`; `is_greased(v)` mencocokkan nilai greased RFC 8701 berbentuk `0x?A?A?A?A`.

## Paket header pendek (§17.3) {#short-header-packets-17-3}

Paket 1-RTT menghilangkan panjang DCID dari wire (diketahui dari panjang CID lokal):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len byte)       |
| Packet Number (1..4 byte)             |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (wajib kecuali bit GREASE dinegosiasikan).
- Bit 5 (`spin`) = bit spin latensi RFC 9000 §17.4.
- Bit 4–3 (`reserved`) = harus `0` pasca-HP.
- Bit 2 (`key_phase`) = beralih pada setiap rotasi kunci RFC 9001 §6.
- Bit 1–0 (`pn_len - 1`) = 1, 2, 3, atau 4 byte PN.

Perlindungan header menyamarkan 5 bit rendah dari byte pertama dan byte PN, membiarkan bit form, fixed, dan spin tetap dapat diamati.

## Pengodean nomor paket (§17.1) {#packet-number-encoding-17-1}

Nomor paket adalah bilangan bulat 62-bit yang dipotong menjadi 1–4 byte di wire. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` memilih pengodean terpendek yang tidak ambigu:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` memulihkan nomor paket penuh sesuai RFC 9000 §A.3.

## Alur TX, penggabungan, dan RX terproteksi {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame untuk setiap bingkai
  -> bangun header teks polos (byte pertama, versi, CID, [token], panjang, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> terapkan masker perlindungan header dari sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> datagram wire
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` dan `ShortPacketInput.new` meminjam CID, bingkai, dan `QuicSpaceKeys` terarah, lalu meneruskannya ke `build_long_packet` atau `build_short_packet`. Payload pendek (seperti PN 1-byte ditambah `PING` 1-byte) secara otomatis diisi oleh `encode_frames` hingga setidaknya `4 - pn_len` byte agar sampel perlindungan header 16-byte tersedia tanpa menambahkan `PADDING` secara manual. Nomor paket `>= 2⁶²` gagal dengan `TxError.InvalidPacketNumber`; meneruskan `LongPacketType.Retry` mengembalikan `TxError.InvalidLongPacketType`.
- **Penggabungan (`core.net.quic.connection_sm.coalesce`)**: teruskan entri `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` ke `CoalescePlan.new(version, dcid, scid, packets, pad_to)` dan panggil `assemble(&plan)`. Paling banyak satu paket header pendek boleh muncul, dan hanya di posisi terakhir (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` menetapkan panjang datagram minimum hingga `MAX_PLPMTU` dengan menambahkan `PADDING` di dalam payload terautentikasi milik paket terakhir (rencana kosong dengan `pad_to` bukan nol mengembalikan `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` dan `parse_short_packet` mengembalikan `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` melaporkan byte wire yang dikonsumsi di semua varian; `InboundLongPacket` dan `InboundShortPacket` memaparkan `packet_number()` dan `payload()`. Kegagalan verifikasi tag mengembalikan `RxError.AeadFailure`.

## Lihat juga {#see-also}

- [Ikhtisar `core.net.quic`](/id/docs/stdlib/net/quic/) — peta modul dan status kesesuaian.
- [Bingkai QUIC](/id/docs/stdlib/net/quic/frames) — pengodean bingkai payload.
- [Kriptografi QUIC](/id/docs/stdlib/net/quic/crypto) — kunci AEAD, perlindungan header, dan tag Retry.
