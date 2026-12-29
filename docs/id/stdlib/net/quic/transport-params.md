---
sidebar_position: 5
title: "Parameter transport QUIC (RFC 9000 §18)"
description: "Tata letak kawat, katalog parameter transport RFC 9000 lengkap, validasi batas, dan API encode/decode."
status: partial
status_detail: "Pengkodean, pendekodean, dan pemeriksaan batas RFC 9000 §18.2 parameter transport di core.net.quic.transport_params memiliki cakupan kesesuaian interpreter parsial di core-tests/net/quic/transport_params; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/id/docs/stdlib/net/quic/transport-params"
---

# Parameter transport QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Parameter transport dipertukarkan di dalam ekstensi TLS 1.3
`quic_transport_parameters` (ID `57`). Setiap parameter dikodekan sebagai
tupel tiga `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // panjang byte nilai
    Parameter Value (..),
}
```

Parameter skalar membawa varint QUIC di dalam area nilai; parameter bendera
membawa nilai berpanjang nol; `preferred_address` membawa rekaman biner
komposit.

Suatu koneksi langsung menegakkan batas terima lokalnya sementara kredit
kirim jarak jauh dimulai dari nol. Setelah mengautentikasi parameter
transport rekan, panggil `install_peer_parameters(params)` pada
`QuicConnectionSm<Handshake>` untuk memasang batas byte dan aliran awal;
pemanggilan berulang atau batas tidak valid mengembalikan
`Result.Err(QuicError)`.

## Mulai cepat {#quick-start}

Validasi parameter transport bawaan klien RFC 9000 dan lakukan bolak-balik (*round-trip*) melalui pengodean serta pendekodean kawat:

```verum
mount core.net.quic.transport_params.{TransportParams, encode, decode};

fn main() {
    let params = TransportParams.client_defaults();
    assert(params.bounds_ok());
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    let decoded = decode(wire.as_slice()).unwrap();
    assert(decoded.bounds_ok());
    print(f"quic transport_params ok: {wire.len()} bytes\n");
}
```

## Katalog parameter {#parameter-catalogue}

| ID | Nama | Tipe kawat | Bawaan | Pembawa |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | absen | Khusus server |
| `0x01` | `max_idle_timeout` | varint ms | `0` (dinonaktifkan) | Keduanya |
| `0x02` | `stateless_reset_token` | 16 byte | absen | Khusus server |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Keduanya (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Keduanya |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Keduanya |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Keduanya |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Keduanya |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Keduanya (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Keduanya (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Keduanya (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Keduanya (`< 16384`) |
| `0x0C` | `disable_active_migration` | bendera | absen | Keduanya |
| `0x0D` | `preferred_address` | rekaman komposit | absen | Khusus server |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Keduanya (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | wajib | Keduanya |
| `0x10` | `retry_source_connection_id` | CID | absen | Khusus server setelah Retry |
| `0x20` | `max_datagram_frame_size` | varint | absen | Keduanya (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | bendera | absen | Keduanya (RFC 9287) |

```verum
public type TransportParams is {
    pub(in core.net.quic) original_destination_connection_id: Maybe<ConnectionId>,
    pub(in core.net.quic) max_idle_timeout_ms:                 UInt64,
    pub(in core.net.quic) stateless_reset_token:               Maybe<[Byte; 16]>,
    pub(in core.net.quic) max_udp_payload_size:                UInt64,
    pub(in core.net.quic) initial_max_data:                    UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_local:  UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_remote: UInt64,
    pub(in core.net.quic) initial_max_stream_data_uni:         UInt64,
    pub(in core.net.quic) initial_max_streams_bidi:            UInt64,
    pub(in core.net.quic) initial_max_streams_uni:             UInt64,
    pub(in core.net.quic) ack_delay_exponent:                  UInt8,
    pub(in core.net.quic) max_ack_delay_ms:                    UInt64,
    pub(in core.net.quic) disable_active_migration:            Bool,
    pub(in core.net.quic) preferred_address:                   Maybe<PreferredAddress>,
    pub(in core.net.quic) active_connection_id_limit:          UInt64,
    pub(in core.net.quic) initial_source_connection_id:        Maybe<ConnectionId>,
    pub(in core.net.quic) retry_source_connection_id:          Maybe<ConnectionId>,
    pub(in core.net.quic) max_datagram_frame_size:             Maybe<UInt64>,
    pub(in core.net.quic) grease_quic_bit:                     Bool,
};
```

Bidang dicakupkan ke `core.net.quic`; pemanggil eksternal membangun
instans melalui `defaults()`, `client_defaults()`, `server_defaults()`, atau
`decode(...)`.

## Validasi batas RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` memverifikasi semua batas normatif:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (nilai maksimal diterima: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` memeriksa `bounds_ok()` sebelum mengembalikan `Result.Ok(params)`
dan menegakkan kebersihan kawat yang ketat:

- ID parameter duplikat (termasuk ID tak dikenal) ditolak dengan `TpError.InvalidValue`; kemunculan tunggal ID tak dikenal diabaikan sesuai RFC 9000 §18.1.
- Panjang terdeklarasi yang melampaui akhir penyangga mengembalikan `TpError.Truncated`.
- Varint cacat mengembalikan `TpError.VarintFailure`; panjang tetap/bendera yang tidak valid atau byte sisa di dalam nilai varint mengembalikan `TpError.InvalidLength`.

## Contoh pengkodean kawat {#wire-encoding-examples}

Parameter skalar dikodekan sebagai tiga varint (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Parameter bendera dikodekan dengan byte panjang nol:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 sebagai varint 2-byte)
```

### `PreferredAddress` (`0x0D`) {#preferredaddress-0x0d}

```verum
public type PreferredAddress is {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,
    stateless_reset_token: [Byte; 16],
};
```

Alamat IPv4 atau IPv6 nol semua menunjukkan bahwa keluarga alamat tersebut
tidak ditawarkan.

## Contoh encode / decode {#encode-decode-example}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode, TpError};

fn roundtrip_params() -> Result<(), TpError> {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice())?;
    assert(parsed.bounds_ok());
    Result.Ok(())
}
```

## Lihat juga {#see-also}

- [Ikhtisar `core.net.quic`](/id/docs/stdlib/net/quic/) — peta modul dan status.
- [Ekstensi TLS 1.3](/id/docs/stdlib/net/tls/extensions) — ekstensi ID `57` yang membawa parameter transport terkode.
