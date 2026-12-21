---
sidebar_position: 2
title: QUIC frames (RFC 9000 §19)
description: Byte-exact wire layout and classification of every QUIC frame type in core.net.quic.frame.
---

# QUIC frames — RFC 9000 §19

Every QUIC packet carries a sequence of frames. The frame layer lives in
`core.net.quic.frame` (`core/net/quic/frame.vr`) and exposes a single
`QuicFrame` sum type with 24 variants. The variant count differs from the
count of RFC type codes because some wire codes share a variant (`AckFrame`
covers `0x02`/`0x03`, `StreamFrame` covers `0x08`–`0x0F`, `Datagram` covers
`0x30`/`0x31`) while some concepts split across variants (`MaxStreamsBidi` /
`MaxStreamsUni`, `StreamsBlockedBidi` / `StreamsBlockedUni`,
`ConnectionCloseTransport` / `ConnectionCloseApplication`). The last variant
is `Datagram`, from RFC 9221. Each frame is serialized as:

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`, and
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` handle
wire serialization and parsing; decode failures report `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)`, or
`VarintFailure`).

## Frame catalogue

| Type | Name | Ack-eliciting | Probing | Module | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 flag combinations) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x1C | `CONNECTION_CLOSE` (transport) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (app) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (no-len / with-len) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

The "Ack-eliciting" column drives whether the peer must send an ACK within
`max_ack_delay`. "Probing" marks frames that MAY travel on a path that has
not yet been validated (RFC 9000 §9.1). `QuicFrame` exposes three public
predicates in `core/net/quic/frame.vr`: `is_ack_eliciting()`, `is_probing()`,
and `is_flow_controlled()` (`true` for `StreamFrame` only).

## Variable-length integer encoding

Every frame field tagged `(i)` in RFC 9000 is a QUIC varint (§16). The top 2
bits of the first byte encode the total length:

| Prefix | Length | Value range |
|:------:|:------:|-------------|
| `00` | 1 byte | 0 ..= 63 |
| `01` | 2 bytes | 0 ..= 16,383 |
| `10` | 4 bytes | 0 ..= 2³⁰ − 1 |
| `11` | 8 bytes | 0 ..= 2⁶² − 1 |

The primitive lives in `core.encoding.varint` as `quic_encode`,
`quic_encode_into`, and `quic_decode`. Every RFC 9000 §A.1 worked example is
covered in [`varint_examples_errors_kat`](#references):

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

## STREAM frame type byte

`STREAM` (§19.8) encodes three flag bits in the type byte itself:

```
Type = 0b00001OLF   where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`core.net.quic.frame.encode_frame` always sets `L`, sets `O` iff
`offset > 0`, and sets `F` per the frame's `fin` field. The resulting type
byte values are:

| Type | Condition |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Values `0x08`, `0x09`, `0x0C`, and `0x0D` are valid on the wire (`LEN` bit
clear — length derived from the enclosing packet) and are accepted by
`decode_frame`. `encode_frame` emits only the `L`-set forms so multiple frames
can be coalesced inside one packet.

In `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(paired with `AssemblyBudget.from_caps`) accounts for the complete encoded
frame against packet space and the congestion window. Only newly emitted
application bytes consume connection flow-control credit. A closed stream can
emit an empty `FIN` when its header fits, even with zero data credit. New
frames start at the next unsent offset, and the returned cursor selects the
stream after the last one that emitted a frame.

## ACK frame layout

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← length of first range
    ACK Range (..) ... ,       ← (gap, range_length) pairs
    [ECN Counts (..)],         ← three varints when type = 0x03
}
```

Ranges are stored in descending PN order. The gap between range `i` and range
`i + 1` satisfies `prev.smallest = curr.largest + gap + 2` (§19.3.1). The
`ECN Counts` trailer is present iff Type = `0x03` and carries three varints
for ECT(0), ECT(1), and CE counters.

`AckRanges` (`core.net.quic.ack_ranges`) wraps `List<AckRange>` so every
`insert_pn` call preserves non-overlapping, strictly descending intervals with
gap ≥ 2 (checked at runtime via `is_valid()`, with the pairwise ordering,
singleton, and adjacent-coalescing steps verified formally by `verum verify`
in `v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE

Two distinct type bytes encode transport-level vs application-level errors
(§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

The `frame_type` field on transport variants identifies the source frame that
triggered the error (`0` = generic). Neither variant is ack-eliciting
(§13.2.1) — the peer MUST NOT ACK a `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` catalogues the 17 registered
transport errors (`0x00` through `0x10`) plus `CRYPTO_ERROR_BASE = 0x0100`
used for TLS Alert relay.

## DATAGRAM (RFC 9221)

Two type bytes distinguish length-less vs length-prefixed datagrams:

```
0x30: type | data (consumes rest of packet)
0x31: type | length(i) | data
```

Use the with-length form (`with_length: true`) when the datagram is not the
last frame in the packet; the no-length form is lighter but must be terminal.
`max_datagram_frame_size` (transport parameter `0x20`) advertises peer
support.

## References

Reference KAT and specification files:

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
