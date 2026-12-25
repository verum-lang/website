---
sidebar_position: 5
title: "Parameter transport QUIC (RFC 9000 §18)"
description: "Tata letak wire, katalog parameter lengkap, teorema batas V9, dan disiplin encode/decode."
locale: "id"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/id/docs/stdlib/net/quic/transport-params"
---

# Parameter transport QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Parameter transport dipertukarkan di dalam ekstensi TLS 1.3 `quic_transport_parameters` (ID 57). Setiap parameter berbentuk:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← panjang byte nilai
    Parameter Value (..),
}
```

Parameter skalar mengodekan nilainya sebagai varint QUIC di dalam area nilai; parameter flag memiliki nilai dengan panjang nol; parameter kompleks (`preferred_address`) membawa substruktur.

Koneksi baru langsung memberlakukan batas terima lokalnya. Kredit kirim jarak jauh dimulai dari nol. Setelah mengautentikasi parameter transport rekan, panggil `install_peer_parameters(params)` pada `QuicConnectionSm<Handshaking>` untuk memasang batas byte dan aliran awal milik rekan. Pemanggilan ini mengembalikan `Result<(), QuicError>`, menolak pemanggilan berulang atau himpunan parameter yang gagal melewati pemeriksaan batas.

## Katalog parameter {#parameter-catalogue}

| ID | Nama | Tipe | Bawaan | Pembawa |
|----:|------|------|--------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 byte) | tidak ada | hanya server |
| 0x01 | `max_idle_timeout` | varint ms | 0 (dinonaktifkan) | keduanya |
| 0x02 | `stateless_reset_token` | 16 byte | tidak ada | hanya server |
| 0x03 | `max_udp_payload_size` | varint | 65527 | keduanya (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | keduanya |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | keduanya |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | keduanya |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | keduanya |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | keduanya (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | keduanya (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | keduanya (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | keduanya (< 16384) |
| 0x0C | `disable_active_migration` | flag | tidak ada | keduanya |
| 0x0D | `preferred_address` | struct | tidak ada | hanya server |
| 0x0E | `active_connection_id_limit` | varint | 2 | keduanya (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | wajib | keduanya |
| 0x10 | `retry_source_connection_id` | CID | tidak ada | hanya server setelah Retry |
| 0x20 | `max_datagram_frame_size` | varint | tidak ada | keduanya (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | flag | tidak ada | keduanya (RFC 9287) |

Tipenya adalah `core.net.quic.transport_params.TransportParams`:

```verum
public type TransportParams is {
    original_destination_connection_id: Maybe<ConnectionId>,
    max_idle_timeout_ms:                 UInt64,
    stateless_reset_token:               Maybe<[Byte; 16]>,
    max_udp_payload_size:                UInt64,
    initial_max_data:                    UInt64,
    initial_max_stream_data_bidi_local:  UInt64,
    initial_max_stream_data_bidi_remote: UInt64,
    initial_max_stream_data_uni:         UInt64,
    initial_max_streams_bidi:            UInt64,
    initial_max_streams_uni:             UInt64,
    ack_delay_exponent:                  UInt8,
    max_ack_delay_ms:                    UInt64,
    disable_active_migration:            Bool,
    preferred_address:                   Maybe<PreferredAddress>,
    active_connection_id_limit:          UInt64,
    initial_source_connection_id:        Maybe<ConnectionId>,
    retry_source_connection_id:          Maybe<ConnectionId>,
    max_datagram_frame_size:             Maybe<UInt64>,
    grease_quic_bit:                     Bool,
};
```

`TransportParams.defaults()` mengembalikan nilai bawaan RFC 9000 §18.2. Field rekaman dibatasi cakupannya ke `core.net.quic`; pemanggil eksternal membangun nilai melalui `defaults()`, `client_defaults()`, `server_defaults()`, atau `decode(...)`.

## Teorema batas (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` menegakkan batasan §18.2 yang HARUS dipenuhi untuk setiap himpunan parameter yang valid:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Dekoder publik memeriksa batasan ini sebelum mengembalikan `TransportParams`. Penundaan pengakuan (acknowledgment delay) terbesar yang diterima adalah 16383 milidetik.

Dekode menolak ID parameter yang berulang, termasuk ID yang tidak dikenal. Satu parameter yang tidak dikenal akan dilewati. Jika panjang yang dideklarasikan melebihi byte yang tersedia, dekode mengembalikan `TpError.Truncated`. Varint yang rusak mengembalikan `TpError.VarintFailure`; panjang tetap atau flag yang salah (atau byte sisa di dalam nilai varint) mengembalikan `TpError.InvalidLength`; nilai numerik tidak valid atau ID duplikat mengembalikan `TpError.InvalidValue`.

## Pengodean wire {#wire-encoding}

Setiap parameter skalar terdiri dari tiga varint bersarang: id, panjang, nilai. Contoh tepat-byte untuk blok parameter server minimum dengan `max_idle_timeout=0 ms`, `max_udp_payload_size=1200 B`, dan `initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

`max_udp_payload_size` sebesar 1200 byte meluap menjadi varint 2-byte: 2 bit teratas `01` (awalan 14-bit) + nilai 14-bit 0x4B0 → byte wire `0x44 0xB0` (0x4000 | 0x04B0).

Parameter bertubuh kosong (`disable_active_migration`, `grease_quic_bit`) memancarkan `[id_varint, 0x00]`:

```
0x0C 0x00                     ← disable_active_migration hadir
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → varint 2-byte)
```

ID `grease_quic_bit` yang di-grease (0x2AB2) dikodekan sebagai varint QUIC 2-byte: 2 bit teratas `01` (awalan 14-bit) ditambah nilai 0x2AB2 → byte wire `0x6A 0xB2`. Lihat [`transport_params_encode_kat`](#references) dan [`rfc9000_transport_params_roundtrip`](#references).

## Alamat pilihan {#preferred-address}

Parameter khusus server 0x0D yang membawa petunjuk migrasi:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← byte panjang + byte CID
    stateless_reset_token: [Byte; 16],
}
```

Baik IPv4 maupun IPv6 boleh bernilai nol semua yang berarti "tidak ditawarkan". Panjang CID berupa satu byte yang diikuti oleh byte-byte CID. Lihat [`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` membangun nilai bawaan RFC untuk parameter yang tidak ada. `TransportParams.client_defaults()` dan `TransportParams.server_defaults()` membangun iklan lokal yang digunakan oleh pembangun endpoint, termasuk jendela koneksi dan per-alirannya. `encode(params: &TransportParams, out: &mut List<Byte>)` menerima profil mana pun atau pinjaman (borrow) yang dikembalikan oleh metode `transport_params()` milik opsi. `decode(buf: &[Byte])` mengembalikan `Result<TransportParams, TpError>`.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice()).unwrap();
    assert(parsed.bounds_ok());
}
```

## Referensi {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
