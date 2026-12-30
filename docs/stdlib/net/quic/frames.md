---
sidebar_position: 2
title: QUIC frames (RFC 9000 §19)
description: Byte-exact wire layout and classification of every QUIC frame type in core.net.quic.frame.
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges, and core.net.quic.connection_sm.stream_assembler carry partial interpreter conformance coverage alongside the umbrella core-tests/net/quic suite; full payload-codec and native AOT parity remain tracked separately."
---

# QUIC frames — RFC 9000 §19

Every QUIC packet carries a sequence of frames. The frame codec lives in `core.net.quic.frame` and exposes a single `QuicFrame` sum type with 24 variants. The variant count differs from the count of RFC type codes because several wire codes share a variant (`AckFrame` covers `0x02`/`0x03`, `StreamFrame` covers `0x08`–`0x0F`, `Datagram` covers `0x30`/`0x31`) while directional concepts split into distinct variants (`MaxStreamsBidi`/`MaxStreamsUni`, `StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Each frame is serialized as:

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`, and `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` handle serialization and parsing. Decode failures return `FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)`, or `VarintFailure`).

## Quick start {#quick-start}

Encode and decode a RFC 9000 `MAX_DATA` frame round-trip in pure Verum:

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

## Frame catalogue

| Type | Name | Ack-eliciting | Probing | Specification |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Yes | RFC 9000 §19.1 |
| `0x01` | `PING` | Yes | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Yes | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Yes | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Yes | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Yes | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 flag combinations) | Yes | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Yes | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Yes | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Yes | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Yes | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Yes | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Yes | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Yes | Yes | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Yes | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Yes | Yes | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Yes | Yes | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (transport) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (application) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Yes | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (no-len / with-len) | Yes | — | RFC 9221 |

`QuicFrame` exposes three predicates: `is_ack_eliciting()` (drives peer ACK obligation within `max_ack_delay`), `is_probing()` (permits transmission on unvalidated paths per RFC 9000 §9.1), and `is_flow_controlled()` (`true` for `StreamFrame` only).

## Variable-length integer encoding

Every frame field marked `(i)` in RFC 9000 is a QUIC variable-length integer (§16). The top two bits of the first byte select the encoded byte width:

| Prefix | Length | Value range |
| :---: | :---: | --- |
| `00` | 1 byte | `0 ..= 63` |
| `01` | 2 bytes | `0 ..= 16,383` |
| `10` | 4 bytes | `0 ..= 2³⁰ − 1` |
| `11` | 8 bytes | `0 ..= 2⁶² − 1` |

The codec lives in `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`):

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

## `STREAM` frame type byte

`STREAM` (§19.8) packs three flag bits into the low bits of the type byte:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` always sets `L` (so frames can be coalesced safely in one packet), sets `O` iff `offset > 0`, and sets `F` per `fin`:

| Type | Condition |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Wire forms `0x08`, `0x09`, `0x0C`, and `0x0D` (`LEN` clear — frame extends to packet end) are accepted by `decode_frame`.

In `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames` (paired with `AssemblyBudget.from_caps`) charges the full encoded frame size against packet capacity and congestion window while charging only newly emitted application bytes against connection flow-control credit. A closed stream may emit an empty `FIN` frame when its header fits, even with zero data credit.

## `ACK` frame layout

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // length of first range
    ACK Range (..) ... ,       // (gap, range_length) pairs
    [ECN Counts (..)],         // three varints when Type == 0x03
}
```

Ranges are ordered in descending packet-number order with `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`) maintains non-overlapping, strictly descending intervals with gap ≥ 2 across every `insert_pn` call (checked via `is_valid()`).

## `CONNECTION_CLOSE`

Two distinct type bytes distinguish transport-level and application-level closures (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Neither variant is ack-eliciting (§13.2.1). `core.net.quic.error.TransportErrorCode` defines the 17 registered transport error codes (`0x00` through `0x10`) plus `CRYPTO_ERROR_BASE = 0x0100` for relaying TLS alerts.

## `DATAGRAM` (RFC 9221)

```text
0x30: type || data                 (consumes remainder of packet)
0x31: type || length(i) || data    (explicit length, safe to coalesce)
```

Peer support is advertised via the `max_datagram_frame_size` transport parameter (`0x20`).

## See also

- [`core.net.quic` overview](/docs/stdlib/net/quic/) — module map and conformance status.
- [QUIC packets](/docs/stdlib/net/quic/packets) — how encoded frames are wrapped and protected.
- [QUIC recovery](/docs/stdlib/net/quic/recovery) — `AckRanges` and loss-detection handling of ack-eliciting frames.
