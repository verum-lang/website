---
sidebar_position: 3
title: Paket QUIC (RFC 9000 §17)
description: Tata letak paket header panjang dan header pendek, Negosiasi Versi, Retry, serta alur penguraian/pembangunan.
locale: "id"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/id/docs/stdlib/net/quic/packets"
---

# Paket QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Lapisan paket teks polos adalah `core.net.quic.packet`. Modul ini mengekspor
tipe jumlah `Packet` dengan tiga varian — `Long(LongPacket)`,
`Short(ShortHeader)`, `VersionNegotiation { dcid, scid, versions }` —
ditambah kodek header teks polos dan nomor paket (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Alur pembangunan,
penerimaan, penggabungan (coalescing), dan Retry terproteksi yang
menggabungkan penyegelan AEAD dan perlindungan header berada di
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Paket header panjang (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← byte pertama: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Initial saja]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← mencakup byte PN + muatan + tag AEAD 16-byte
| Packet Number (1..4) |
| Payload (..)       |
+-------------------+
```

Bit jenis panjang `TT` memilih subjenis (`LongPacketType`):

| Bit jenis | Subjenis | Byte pertama (pasca-HP) |
|:---------:|----------|-------------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (tanpa PN) |

Bit cadangan `RR` HARUS bernilai 0 setelah penghapusan perlindungan header;
jika disetel, penerima HARUS menutup koneksi dengan
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Paket Initial (§17.2.2) {#initial-packet-17-2-2}

Paket Initial membawa frame `CRYPTO` pertama dari handshake
(`ClientHello` / `ServerHello`) ditambah ACK. Bidang Token menggemakan token
Retry server (setelah Retry) atau token `NEW_TOKEN` (pada koneksi yang
dilanjutkan); selain itu kosong.

Tata letak wire untuk Initial bertoken kosong dengan DCID minimum:

```
0xC0                                       ← byte pertama, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID 4-byte
0x00                                       ← SCID kosong
0x00                                       ← panjang token kosong
0x04                                       ← Length = 4 (1 pn + 3 muatan)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← muatan
```

[`initial_handshake_parse_kat`](#references) menguji tata letak persis ini
ditambah varian token 4-byte (`"tokn"`) dan penolakan token yang terpotong.

### Handshake dan 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Identik dengan Initial dikurangi bidang Token; hanya bit jenisnya yang
berubah. Paket Handshake dienkripsi dengan kunci AEAD tahap handshake yang
diturunkan dari `handshake_secret`; 0-RTT menggunakan kunci data-awal yang
diturunkan selama pelanjutan (resumption).

### Retry (§17.2.5) {#retry-17-2-5}

Retry QUIC v1 membawa ID koneksi sumber pilihan server, sebuah token, dan tag
integritas 16-byte. ID tujuan menggemakan ID sumber klien dari paket
Initial-nya.

```
0xF0–0xFF                                  ← byte pertama, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[panjang DCID + DCID]
[panjang SCID + SCID]
[Retry Token (variabel)]
[Integrity Tag (16 byte tetap)]
```

Tag tersebut adalah `AEAD_AES_128_GCM` dengan kunci dan nonce tetap RFC 9001
§5.8 (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD adalah ID tujuan asli berawalan panjang diikuti oleh setiap byte Retry
yang diterima sebelum tag. Untuk mengonstruksi Retry server, teruskan versi,
ID tujuan asli, ID sumber klien, ID sumber Retry server, dan token ke
`build_server_retry` di `core.net.quic.connection_sm.retry`. Di sisi klien,
`accept_retry` memverifikasi tag integritas dan menurunkan kunci perlindungan
paket Initial berikutnya menggunakan ID sumber Retry server sebagai material
penguncian masukan HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Negosiasi Versi (§17.2.1) {#version-negotiation-17-2-1}

Bentuk byte pertama khusus — bidang Version = `0x00000000`
(`VERSION_NEGOTIATION`) memilih cabang VN terlepas dari bit jenis. Badannya
adalah daftar versi yang didukung berukuran 4 byte:

```
[byte pertama: sembarang]
0x00 0x00 0x00 0x00                        ← version = 0 → sentinel VN
[panjang DCID + DCID]
[panjang SCID + SCID]
[Versi yang Didukung: masing-masing 4 byte, N ≥ 1]
```

`parse_long` meneruskan ke penguraian VN ketika mengamati `version == 0`.
`core.net.quic.version` mendefinisikan `VERSION_1` (`0x00000001`),
`VERSION_2` (`0x6B3343CF`, RFC 9369), dan `VERSION_NEGOTIATION`
(`0x00000000`). `is_supported(v)` saat ini menerima `VERSION_1`; `VERSION_2`
didefinisikan untuk penguraian Negosiasi Versi. `is_greased(v)` mengenali
versi grease RFC 8701 yang cocok dengan `0x?A?A?A?A` (setiap byte memiliki
nibble rendah `0xA` — mis. `0xAABAAAAA`). Lihat
[`version_greased_predicate`](#references) dan
[`retry_vn_parse_kat`](#references).

## Paket header pendek (§17.3) {#short-header-packets-17-3}

Paket 1-RTT menggunakan header ringkas di mana panjang DCID *tidak ada di
wire* — penerima mengetahuinya dari konteks penerbitan CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len byte)       |
| Packet Number (1..4 byte)             |
| Payload (..)                           |
```

Semantik bit:

- **Bit 7 (form)** = 0 untuk header pendek.
- **Bit 6 (fixed)** = 1; jika diterima 0 tanpa negosiasi GREASE, penerima
  HARUS menutup dengan `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Bit 5 (spin)** — bit spin latensi RFC 9000 §17.4; sinyal RTT pasif
  opsional.
- **Bit 4-3 (reserved)** — HARUS 0 pasca-HP.
- **Bit 2 (key phase)** — sinyal pembaruan kunci RFC 9001 §6 (berubah pada
  setiap rotasi).
- **Bit 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

Perlindungan header menutupi bit 0–4 (5 bit rendah) dan byte PN; bit 5–7
(spin / fixed / form) tetap dapat diamati. Lihat
[`short_header_fields`](#references) dan
[`short_header_parse_roundtrip`](#references).

## Pengodean nomor paket (§17.1) {#packet-number-encoding-17-1}

Nomor paket adalah nilai 62-bit penuh, tetapi bentuk wire-nya dipotong
menjadi 1–4 byte sesuai bit flag.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
memilih lebar minimum yang menjaga bentuk terpotong tetap tidak ambigu:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Dekoder membalikkan ini melalui `decode_packet_number(largest_pn,
truncated_pn, pn_nbits)` menggunakan algoritma pemulihan jendela standar
(RFC 9000 §A.3). Lihat [`pn_encoding_kat`](#references).

## Alur pembangunan {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame untuk masing-masing (→ byte muatan)
  → bangun header (byte pertama | versi | CID | [token] | panjang | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → terapkan masker HP dari sample = wire[pn_offset+4..pn_offset+20]
  → datagram wire
```

Pembangun paket di `core.net.quic.connection_sm.tx` menerima masukan
pinjaman. `LongPacketInput.new` mengambil jenis paket panjang, versi, ID
koneksi tujuan dan sumber, token, nomor paket, nomor terbesar yang diakui,
frame, dan kunci berarah (`QuicSpaceKeys`). `ShortPacketInput.new` mengambil
ID tujuan, bit spin, fase kunci, nomor paket, nomor terbesar yang diakui,
frame, dan kunci berarah. Teruskan masukan ke `build_long_packet` atau
`build_short_packet`. Sebagai contoh, nomor paket satu byte dan `PING` satu
byte memerlukan dua byte `PADDING` agar sampel perlindungan header 16-byte
yang dimulai 4 byte setelah offset bidang PN tersedia. Nomor paket harus di
bawah 2⁶² (`TxError.InvalidPacketNumber`), dan `LongPacketType.Retry` ditolak
dengan `TxError.InvalidLongPacketType` karena paket Retry menggunakan format
tag integritasnya sendiri.

[`build_long_packet_integration_kat`](#references) menggerakkan seluruh alur
dengan kunci initial RFC 9001 §A.1 dan menegaskan invarian struktural
pasca-HP (bit form/fixed, versi big-endian, DCID dipertahankan, ekspansi
AEAD terbatas). [`build_short_packet_integration_kat`](#references) adalah
padanan 1-RTT-nya.

Untuk menggabungkan (coalesce) paket, gunakan
`core.net.quic.connection_sm.coalesce`: teruskan daftar nilai
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake`, atau `.one_rtt` ke
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` dan panggil
`assemble(&plan)`. Berikan nomor paket, nomor terbesar yang diakui, dan kunci
berarah untuk setiap ruang nomor paket. Paket header pendek dapat muncul paling
banyak satu kali, dan hanya di akhir datagram
(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`).

`pad_to` menetapkan ukuran datagram minimum dalam satuan byte (dibatasi oleh
`MAX_PLPMTU`). Paket terakhir membawa frame `PADDING` tambahan apa pun di
dalam muatannya yang terautentikasi. Length paket panjang menyertakan padding
tersebut, dan melintasi batas pengodean Length dapat membuat datagram sedikit
lebih besar dari minimum yang diminta. Rencana kosong menghasilkan datagram
kosong ketika `pad_to` bernilai nol dan mengembalikan
`CoalesceError.InvalidDatagramSize` ketika `pad_to` bukan nol.

Di `core.net.quic.connection_sm.rx`, `parse_long_packet` dan
`parse_short_packet` mengembalikan `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` mengembalikan jumlah byte wire di dalam paket pada
semua varian (termasuk `VersionNegotiation`). Mencocokkan
`InboundPacket.Long(packet)` atau `InboundPacket.Short(packet)` menghasilkan
`InboundLongPacket` atau `InboundShortPacket`, yang metode `packet_number()`-nya
mengembalikan nomor yang direkonstruksi dan metode `payload()`-nya meminjam
byte frame yang terautentikasi. Kegagalan tag AEAD mengembalikan
`RxError.AeadFailure`.

## Referensi {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
