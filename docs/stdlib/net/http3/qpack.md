---
sidebar_position: 3
title: QPACK header compression (RFC 9204)
description: Static + dynamic table, prefixed-integer encoding, Huffman codec, encoder / decoder stream instructions, and field sections.
---

# QPACK — RFC 9204

QPACK is the HPACK variant adapted for HTTP/3's out-of-order stream
delivery. Unlike HPACK's in-stream dynamic table updates, QPACK
isolates table mutations onto separate *encoder* and *decoder* streams
so field sections on request streams can reference the table without
creating head-of-line blocking.

`core.net.h3.qpack` modularity:

| Module | Role |
|--------|------|
| `qpack.static_table` | RFC 9204 Appendix A — the 99 static entries |
| `qpack.dynamic_table` | Byte-limited table with oldest-first eviction |
| `qpack.integer` | Prefixed-integer codec (§4.1.1) |
| `qpack.huffman` | Huffman encoder / decoder (RFC 7541 Appendix B) |
| `qpack.encoder` | Field-section emitter |
| `qpack.decoder` | Field-section parser + `QpackHeaderField` |
| `qpack.instructions` | Encoder + decoder stream opcodes |
| `qpack.session` | Wrapper tying encoder/decoder to their streams |

## Prefixed integers (§4.1.1)

Integers are encoded with a variable-length prefix in the low bits
of the first byte plus continuation bytes with top bit set:

```
if value < 2^N - 1:
    emit [opcode | value]           ← N-bit-prefix + opcode
else:
    emit [opcode | (2^N - 1)]       ← mask overflow
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← continuation bit set
        remaining /= 128
    emit [remaining]                ← final byte, top bit clear
```

Examples (5-bit prefix with opcode 0x00):

| Value | Wire |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (inline cap then 0 continuation) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (with opcode 0xC0, 5-bit prefix) |

See [`qpack_integer_kat`](#references).

## Static table (§3.2.2)

99 entries fixed at spec time. Key rows:

| Index | Name | Value |
|------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Use `core.net.h3.qpack.static_table.get(index)` to read an entry. The field
decoder returns the indexed name and value in order. A static indexed field
with index 99 returns `QpackDecodeError.InvalidIndex(99)`. A dynamic indexed
field in the field-section decoder returns `DynamicTableNotSupported`.
Use a session to decode sections that refer to dynamic entries.

## Dynamic table (§3.2.1)

`DynamicTable.new(max_capacity)` sets the upper limit in bytes. The table
starts at zero capacity. `set_capacity` rejects values above the limit with
`DynamicTableError.CapacityExceedsSettings`. Each entry costs the UTF-8 byte
lengths of its name and value plus 32 bytes. Eviction begins with the oldest
entry and stops at an entry that still has references.

`insert` and `duplicate` return absolute `UInt64` indices.
`get_by_absolute` returns a `Maybe<DynEntry>`. Field sections use indices
relative to the section base, including post-base indices for newer entries.

See [`qpack_dynamic_table`](#references).

## Encoder-stream instructions (§4.3.1)

Opcode taxonomy (high bits of first byte):

| Opcode | Instruction | Prefix width |
|:------:|-------------|:------------:|
| `001` | Set Dynamic Table Capacity | 5 bits |
| `1T`  | Insert with Name Reference (T = static flag) | 6 bits |
| `01H` | Insert with Literal Name (H = Huffman flag) | 5 bits |
| `000` | Duplicate (ref existing entry) | 5 bits |

Opcode byte layout:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → static, T=0 → dynamic)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

See [`qpack_instructions_kat`](#references).

## Decoder-stream instructions (§4.3.2)

| Opcode | Instruction | Prefix width |
|:------:|-------------|:------------:|
| `1`    | Section Acknowledgement | 7 bits |
| `01`   | Stream Cancellation | 6 bits |
| `00`   | Insert Count Increment | 6 bits |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Field sections (§4.5)

A field section is the payload of a `HEADERS` or `PUSH_PROMISE`
frame. Prefix:

```
[Encoded Required Insert Count (8-bit prefix, varint)]
[Sign-bit + Delta Base (7-bit prefix, varint)]
[field lines...]
```

A static-only section starts with `0x00 0x00`. The high bits of the next
byte identify the representation. `T` selects the static table when set,
`N` marks a field that must never be indexed and `H` indicates a Huffman name.

| Opcode | Field line | Prefix |
|:------:|------|:------:|
| `1T` | Indexed | 6 bits |
| `01NT` | Literal with a name reference | 4 bits |
| `001NH` | Literal with a literal name | 3 bits |
| `0001` | Indexed, post-base | 4 bits |
| `0000N` | Literal with a post-base name reference | 3 bits |

Example — `:method: GET` (static index 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — indexed field line, static
```

Example — three-field request line for `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (static 17)
[0xD7]             ← :scheme https (static 23)
[0xC1]             ← :path / (static 1)
```

See [`qpack_field_section_kat`](#references).

## Huffman codec (RFC 7541 Appendix B)

QPACK reuses the HPACK Huffman table. Strings inside field lines
carry a leading bit indicating Huffman-vs-literal encoding:

```
[H x x x x x x x]   ← H = Huffman flag, 7-bit prefix for length
[encoded bytes...]
```

Encoder chooses Huffman iff the encoded length is strictly shorter
than the raw byte length. See [`qpack_huffman_roundtrip`](#references)
and [`rfc9204_qpack_huffman`](#references).

The public decoder accepts zero to seven trailing one bits from the EOS
prefix. It rejects a complete EOS code in the input, longer padding and
incomplete codewords. With the RFC codebook, `www.example.com` uses 89
content bits and occupies 12 bytes. The interpreter also round-trips
the complete 256-byte alphabet. Native compilation on macOS currently
stops when lowering the decoder's fixed-size working array.

## API surface

Use `core.net.h3.qpack.encode_field_section` and `decode_field_section`
for stateless sections with `QpackHeaderField`. For HTTP/2 `HeaderField`
values, `core.net.http3.qpack` exposes `QpackEncoder` and `QpackDecoder`.
Each instance owns mutable session state. Construct both with the agreed
table capacity and blocked-stream limit.

1. Call `encode` on a mutable encoder. It appends a field section and any
   encoder-stream updates to separate output buffers.
2. Feed ordered updates to `feed_encoder_stream`. A call may supply part of
   an instruction. Call `decode` on a mutable decoder with the stream ID and
   the complete field section.
3. On `DecodeOutput.Blocked`, keep the input and retry it on the same stream
   after more updates arrive. If abandoning the stream, call `cancel_stream`.
   Exceeding the negotiated limit returns `BlockedStreamLimitExceeded`.
4. Send the bytes from `take_decoder_stream` to the peer's
   `feed_decoder_stream`. The feedback includes acknowledgments, insertion
   count increments and cancellations that release outstanding references.

## References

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
