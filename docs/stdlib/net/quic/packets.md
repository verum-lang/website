---
sidebar_position: 3
title: QUIC packets (RFC 9000 §17)
description: Long-header and Short-header packet layouts, Version Negotiation, Retry, packet-number coding, and the protected build/receive pipeline.
status: partial
status_detail: "Packet header codecs, coalescing, and TX/RX/Retry pipelines carry partial interpreter conformance coverage across core-tests/net/quic/packet and core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; native AOT parity is tracked separately."
---

# QUIC packets — RFC 9000 §17

The plaintext packet codec lives in `core.net.quic.packet` and exposes the `Packet` sum type (`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`) along with `parse_long`, `parse_short`, `encode_packet_number_len`, and `decode_packet_number` (all fields on `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader`, and `Packet.VersionNegotiation` are private to `core.net.quic.packet`). The protected TX, RX, coalescing, and Retry pipelines combining AEAD sealing and header protection live in `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Quick start {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Check QUIC v1 support and RFC 8701 greased version detection.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Truncate packet number 0x0001_0005 given largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Decode a plaintext Initial packet (1-byte PN, 4-byte DCID, empty SCID/token).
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

## Long-header packets (§17.2)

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
| Length (i)         |  // PN bytes + payload + 16-byte AEAD tag
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Long type bits `TT` select `LongPacketType`:

| Type bits | Subtype | First byte (post-HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (no packet number) |

Per RFC 9000 §17.2, the reserved bits `RR` must be `0` after header-protection removal (`TransportErrorCode.PROTOCOL_VIOLATION` on nonzero bits; post-HP reserved-bit and fixed-bit validation is not yet enforced automatically in `packet.vr` / `rx.vr`).

### Initial, Handshake, and 0-RTT (§17.2.2–§17.2.4)

Initial packets carry early `CRYPTO` and `ACK` frames plus an optional Retry or `NEW_TOKEN` token. Example plaintext layout for an empty-token Initial packet with a 4-byte DCID:

```text
0xC0                                       // first byte, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4-byte DCID
0x00                                       // empty SCID
0x00                                       // empty token length
0x04                                       // Length = 4 (1 PN + 3 payload)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // payload
```

Handshake and 0-RTT packets use the same header layout without the Token fields, differing only in type bits and encryption keys.

### Retry (§17.2.5)

A QUIC v1 Retry packet carries the server's chosen source CID, an opaque Retry token, and a 16-byte `AEAD_AES_128_GCM` integrity tag computed over the RFC 9001 §5.8 fixed key and nonce (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // first byte, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes)]
```

Use `core.net.quic.connection_sm.retry.build_server_retry` on the server and `accept_retry` on the client; `accept_retry` verifies the tag and derives fresh Initial keys from the server's Retry SCID ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Version Negotiation (§17.2.1)

When `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` decodes a Version Negotiation packet containing a list of 4-byte supported versions. `core.net.quic.version` defines `VERSION_1` (`0x00000001`), `VERSION_2` (`0x6B3343CF`, RFC 9369), and `VERSION_NEGOTIATION` (`0x00000000`). `is_supported(v)` accepts `VERSION_1`; `is_greased(v)` matches RFC 8701 greased values of the form `0x?A?A?A?A`.

## Short-header packets (§17.3)

1-RTT packets omit the DCID length from the wire (known from the local CID length):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (required unless GREASE bit negotiated).
- Bit 5 (`spin`) = RFC 9000 §17.4 latency spin bit.
- Bits 4–3 (`reserved`) = must be `0` post-HP.
- Bit 2 (`key_phase`) = toggles on each RFC 9001 §6 key rotation.
- Bits 1–0 (`pn_len - 1`) = 1, 2, 3, or 4 PN bytes.

Header protection masks the low 5 bits of the first byte and the PN bytes, leaving form, fixed, and spin bits observable.

## Packet number encoding (§17.1)

Packet numbers are 62-bit integers truncated to 1–4 bytes on the wire. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` chooses the shortest unambiguous encoding:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` recovers the full packet number per RFC 9000 §A.3.

## Protected TX, coalescing, and RX pipelines

```text
frames: List<QuicFrame>
  -> encode_frame for each
  -> build plaintext header (first byte, version, CIDs, [token], length, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> apply header-protection mask from sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> wire datagram
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` and `ShortPacketInput.new` borrow CIDs, frames, and directional `QuicSpaceKeys`, then pass to `build_long_packet` or `build_short_packet`. Short payloads (such as a 1-byte PN plus a 1-byte `PING`) are automatically padded by `encode_frames` to at least `4 - pn_len` bytes so the 16-byte header-protection sample is available without manually adding `PADDING`. Packet numbers `>= 2⁶²` fail with `TxError.InvalidPacketNumber`; passing `LongPacketType.Retry` returns `TxError.InvalidLongPacketType`.
- **Coalescing (`core.net.quic.connection_sm.coalesce`)**: pass `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` entries into `CoalescePlan.new(version, dcid, scid, packets, pad_to)` and call `assemble(&plan)`. At most one short-header packet may appear, and only last (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` sets minimum datagram length up to `MAX_PLPMTU` by appending `PADDING` inside the final packet's authenticated payload (an empty plan with nonzero `pad_to` returns `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` and `parse_short_packet` return `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` reports wire bytes consumed across all variants; `InboundLongPacket` and `InboundShortPacket` expose `packet_number()` and `payload()`. Tag verification failures return `RxError.AeadFailure`.

## See also

- [`core.net.quic` overview](/docs/stdlib/net/quic/) — module map and conformance status.
- [QUIC frames](/docs/stdlib/net/quic/frames) — payload frame encoding.
- [QUIC cryptography](/docs/stdlib/net/quic/crypto) — AEAD keys, header protection, and Retry tag.
