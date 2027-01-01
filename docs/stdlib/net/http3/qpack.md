---
sidebar_position: 3
title: QPACK header compression (RFC 9204)
description: Static and dynamic tables, prefixed-integer encoding, Huffman codec, encoder and decoder stream instructions, and field section APIs.
status: partial
status_detail: "core.net.http3.qpack session adapters are stable in core-tests/net/http3/qpack, and granular core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} suites carry partial interpreter coverage; native AOT parity is tracked separately."
---

# QPACK — RFC 9204

QPACK adapts HPACK for HTTP/3's out-of-order QUIC streams. Instead of mutating the dynamic table inline inside request header blocks, QPACK isolates table updates onto dedicated unidirectional *encoder* and *decoder* streams to avoid head-of-line blocking across independent requests.

## Quick start {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Look up a canonical RFC 9204 Appendix A static entry (:method: GET = index 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Encode and decode a stateless QPACK field section (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Submodule layout (`core.net.h3.qpack`)

| Module | Role |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Appendix A — 99 static entries (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Byte-bounded dynamic table with reference-tracked oldest-first eviction |
| `core.net.h3.qpack.integer` | Prefixed-integer codec (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Canonical RFC 7541 Appendix B Huffman encoder and decoder |
| `core.net.h3.qpack.encoder` | Stateless field-section encoder (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Field-section decoder and `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Encoder-stream and decoder-stream instruction codecs |
| `core.net.h3.qpack.session` | Stateful `QpackSession` coordinating dynamic encoding (`encode_stream`) and both control streams |

## Prefixed integers (§4.1.1)

Integers pack into the low `N` bits of an opcode byte, spilling into 7-bit continuation bytes (high bit set) when `value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Examples with a 5-bit prefix:

| Value | Wire bytes |
| ---: | --- |
| `10` | `0x0A` (opcode `0x00`) |
| `31` | `0x1F 0x00` (inline max + zero continuation) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (opcode `0xC0`) |

## Static and dynamic tables (§3.2)

### Static table (`static_table`)

99 immutable entries (`0..=98`), including `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`), and `user-agent` (`95`).

Use `core.net.h3.qpack.static_table.get(index)` to read an entry. A static indexed field with index `>= 99` returns `QpackDecodeError.InvalidIndex(index)`. Passing a dynamic indexed field to the stateless `decode_field_section` returns `DynamicTableNotSupported`; use `QpackSession` or `core.net.http3.qpack.QpackDecoder` for dynamic references.

### Dynamic table (`dynamic_table`)

`DynamicTable.new(max_capacity)` establishes the ceiling in bytes and starts at `0` active capacity. `set_capacity` rejects values above `max_capacity` with `DynamicTableError.CapacityExceedsSettings`. Each entry costs `name.len() + value.len() + 32` bytes. Eviction removes the oldest unreferenced entry first and refuses to evict entries with outstanding stream references. `insert` and `duplicate` return `Result<UInt64, DynamicTableError>` carrying the assigned absolute index, looked up via `get_by_absolute`.

## Encoder and decoder stream instructions (§4.3)

### Encoder stream (§4.3.1)

| High bits | Instruction | Prefix width |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 bits |
| `1T` | Insert with Name Reference (`T=1` static, `T=0` dynamic) | 6 bits |
| `01H` | Insert with Literal Name (`H=1` Huffman) | 5 bits |
| `000` | Duplicate existing dynamic entry | 5 bits |

### Decoder stream (§4.3.2)

| High bits | Instruction | Prefix width |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 bits |
| `01` | Stream Cancellation (`stream_id`) | 6 bits |
| `00` | Insert Count Increment (`delta`) | 6 bits |

## Field sections (§4.5)

Every `HEADERS` or `PUSH_PROMISE` payload begins with a 2-field prefix:

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

A static-only block starts with `0x00 0x00`. Field-line opcodes (`T` = static, `N` = never-indexed, `H` = Huffman):

| High bits | Field line representation | Prefix |
| :---: | --- | :---: |
| `1T` | Indexed field line | 6 bits |
| `01NT` | Literal field line with name reference | 4 bits |
| `001NH` | Literal field line with literal name | 3 bits |
| `0001` | Indexed field line, post-base | 4 bits |
| `0000N` | Literal field line with post-base name reference | 3 bits |

For example, `GET https://example.com/` static pseudo-headers encode as `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Huffman codec (RFC 7541 Appendix B)

String literal values carry a leading `H` flag and a 7-bit prefixed byte length (literal names use a 3-bit length prefix in `001NHxxx` field lines and a 5-bit prefix in `01Hxxxxx` `InsertWithLiteralName` encoder instructions). The encoder selects Huffman encoding only when it is strictly shorter than the raw bytes. The decoder accepts 0–7 trailing `1` bits of EOS padding and rejects complete EOS codes, padding longer than 7 bits, or truncated codewords.

:::note{title="macOS native compilation note"}
The interpreter round-trips the full 256-byte Huffman alphabet. Native macOS AOT compilation currently stops when lowering the decoder's fixed-size working array.
:::

## Stateful session API (`core.net.http3.qpack`)

Use `core.net.h3.qpack.{encode_field_section, decode_field_section}` for stateless sections over `QpackHeaderField`. For stateful dynamic compression over HTTP/2 `HeaderField` values, construct `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` with the negotiated table capacity and blocked-stream limit:

1. Call `encode` on a mutable `QpackEncoder`, appending the field section and any encoder-stream instructions into separate output buffers.
2. Feed ordered encoder-stream bytes into `QpackDecoder.feed_encoder_stream` (partial instructions are buffered across calls), then call `decode` with `stream_id` and the complete field section.
3. On `DecodeOutput.Blocked`, retain the encoded section and retry after more encoder updates arrive, or call `cancel_stream` when abandoning the stream. Exceeding the negotiated blocked-stream limit returns `BlockedStreamLimitExceeded`.
4. Drain decoder feedback with `take_decoder_stream` and feed it to the peer's `feed_decoder_stream` so outstanding dynamic-table references can be released.

## See also

- [`core.net.h3` overview](/docs/stdlib/net/http3/) — module map and conformance table.
- [HTTP/3 frames](/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE`, and QPACK stream prefixes.
- [`core.net.http2`](/docs/stdlib/http2) — HPACK sharing the RFC 7541 Huffman table.
