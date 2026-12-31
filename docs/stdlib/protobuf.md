---
sidebar_position: 36
title: core.protobuf — Protocol Buffers wire-format codec
description: Low-level Protocol Buffers wire-format encoder and streaming ProtobufCursor decoder with varint, ZigZag, fixed-width, and bounded length-delimited primitives.
status: partial
status_detail: "core-tests/protobuf/wire is stable and core-tests/protobuf/error carries partial coverage under the interpreter; full native AOT parity remains tracked."
---

# `core.protobuf` — Protocol Buffers wire-format codec

`core.protobuf` provides a low-level encoder and streaming decoder for the [Protocol Buffers wire format](https://protobuf.dev/programming-guides/encoding/) at **Ring 5 (domain)**. It gives you the wire primitives needed to build gRPC/Connect envelopes, interoperate with external protobuf services, or frame custom binary protocols without pulling in code generation.

Schema-driven `.proto` code generation is intentionally outside this module — compose `core.protobuf` directly with ordinary Verum types.

## Quick start: encode and decode a message {#quick-start}

This example encodes a message with varint, ZigZag signed integer, string, and fixed64 fields, then decodes it with `Cursor` (re-exported alias for `ProtobufCursor`) while skipping unknown fields:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Choosing a protobuf wire primitive {#choosing-a-protobuf-primitive}

| Need | Wire primitive | Notes |
| --- | --- | --- |
| Non-negative integers, booleans, and enums (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Compact base-128 varint (1–10 bytes); avoid for frequent negative integers |
| Signed integers where negative values are common (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Applies ZigZag encoding so `-1`, `-2`, ... encode in 1 byte instead of 10 |
| Fixed-width 32/64-bit hashes, bitsets, or IEEE floats | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Constant 4- or 8-byte little-endian layout (`WireType.Fixed32` / `WireType.Fixed64`) |
| UTF-8 strings, byte blobs, embedded messages, or packed repeated fields | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Length-prefixed payload bounded on decode by `MAX_LENGTH_DELIM` |
| Forward-compatible decoding with unknown fields | `cursor.skip(wire_type)` | Advances past unrecognised field numbers; rejects deprecated proto2 groups with `UnsupportedGroup` |
| Human-readable config files or JSON/Base64/hex payloads | [`core.configuration`](/docs/stdlib/configuration) / [`core.encoding`](/docs/stdlib/encoding) | Prefer text/config codecs when schema-less readability matters more than binary wire compactness |

## Module layout

| Module | Exports |
| --- | --- |
| `core.protobuf` | Root re-exports: `WireType`, `Cursor` (alias of `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Defining module for `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`**, and all encoder/decoder functions. |
| `core.protobuf.error` | `ProtobufError` and `DecodeResult<T> is Result<T, ProtobufError>`. |

## Wire types and tags

`WireType` models the four active protobuf wire types and rejects deprecated proto2 group tags (`3` and `4`) explicitly:

| Wire value | `WireType` variant | Protobuf field types |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, embedded message, packed repeated field |
| `3`, `4` | *(rejected)* | Deprecated proto2 group start/end — `WireType.from_u8` returns `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(rejected)* | `WireType.from_u8` returns `ProtobufError.InvalidWireType(b)` |

Methods and tag helpers:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — computes `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — emits `tag_value` as a varint

Field number `0` is reserved by the protobuf specification; `read_tag` rejects it with `ProtobufError.InvalidFieldNumber(0)`.

## Encoder API

All encoders append little-endian bytes to `out: &mut List<Byte>`:

| Function | Signature | Wire encoding |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Base-128 unsigned varint (1–10 bytes). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32-bit ZigZag + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64-bit ZigZag + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4-byte little-endian integer. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8-byte little-endian integer. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | IEEE 754 `f32` bit pattern via `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | IEEE 754 `f64` bit pattern via `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` or `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint byte length + raw UTF-8 bytes. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint byte length + raw bytes. |

Pure ZigZag conversion helpers are also exported:

- `encode_zigzag_32(n: Int32) -> UInt32` and `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` and `decode_zigzag_64(n: UInt64) -> Int64`

## Stateless decoder functions

Each low-level decoder takes `buf: &[Byte]` and a byte offset `pos: Int`, returning `Result<(T, Int), ProtobufError>` with the decoded value and the updated cursor position:

| Function | Signature | Validation |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Bounded to 10 bytes; rejects 10th-byte overflow bits (`(b & 0x7F) > 1`) with `ProtobufError.VarintOverflow` so non-canonical encodings cannot alias `UInt64` values. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32-bit ZigZag decode. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64-bit ZigZag decode. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4-byte little-endian read; `UnexpectedEof` if fewer than 4 bytes remain. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8-byte little-endian read; `UnexpectedEof` if fewer than 8 bytes remain. |

:::note{title="No read_float32 / read_float64 helpers yet"}
`core.protobuf.wire` provides `write_float32` and `write_float64`, but matching `read_float32` and `read_float64` readers are not currently provided. Decode IEEE 754 float/double fields by reading the raw bit pattern with `read_fixed32` or `read_fixed64` (or `Cursor.read_fixed32` / `Cursor.read_fixed64`) and converting the bits in caller code.
:::

## Streaming reader — `ProtobufCursor` (`Cursor`)

`ProtobufCursor` (re-exported at `core.protobuf` as `Cursor`) owns a copied `buf: List<Byte>` and tracks `pos: Int`. **Both `buf` and `pos` are private** — inspect cursor progress through `position()` and `at_end()`, and read embedded slices through `read_length_delim_view()`.

```verum
// Defined in core.protobuf.wire (fields are private):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Method | Signature | Behavior |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Copies `buf` into an internal `List<Byte>` (`List.from_slice(buf)`) starting at `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true` when `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Current byte offset from the start of the buffer. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Decode tag varint, validate wire type, reject field number `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Read unsigned 64-bit varint. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Read ZigZag signed varint. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Read 4-byte or 8-byte little-endian integer. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Read varint (`0` is `false`, nonzero is `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Validate length against `MAX_LENGTH_DELIM` and buffer bounds, advance `pos`, and return `(start, len)` offsets without allocating a copy. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Read length-delimited slice and validate UTF-8 (`InvalidUtf8` on invalid bytes). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Read length-delimited slice into an owned `List<Byte>`. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Advance past one field of the given wire type. |

### Hostile-input safety cap (`MAX_LENGTH_DELIM`)

`core.protobuf.wire.MAX_LENGTH_DELIM` is **`32 * 1024 * 1024`** (32 MiB) and must be mounted from `core.protobuf.wire` (it is not re-exported at the `core.protobuf` root). `read_length_delim_view` defends against OOM and integer-overflow attacks in three layers:

1. Rejects wire lengths exceeding `Int.MAX` (returns `LengthTooLarge` with `declared: -1` and `limit: MAX_LENGTH_DELIM`).
2. Rejects wire lengths exceeding `MAX_LENGTH_DELIM` before any allocation (returns `LengthTooLarge`).
3. Checks `pos + len` for wraparound and buffer bounds (returns `InvalidLength`).

## Embedded messages and unknown-field forwarding

Because `ProtobufCursor`'s buffer and offset fields are private, keep the original `wire: &[Byte]` slice alongside `cursor` when decoding nested messages or preserving unknown fields byte-for-byte:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Decode a nested length-delimited message without copying its slice first.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Forward an unknown field verbatim to an outgoing protobuf buffer.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Error model

`ProtobufError` implements `Display`, `Debug`, `PartialEq`, and `Eq`, and `DecodeResult<T>` is `Result<T, ProtobufError>`:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Variant | Payload | When returned |
| --- | --- | --- |
| `UnexpectedEof` | *(none)* | Input ended mid-tag, mid-varint, or mid-fixed field. |
| `VarintOverflow` | *(none)* | Varint exceeded 10 bytes or carried invalid high bits in the 10th byte. |
| `InvalidWireType` | `(UInt8)` | Tag's low 3 bits were outside `{0, 1, 2, 3, 4, 5}` (specifically `6` or `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Length-delimited payload extends past remaining buffer bytes. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Declared length exceeds `MAX_LENGTH_DELIM` (32 MiB) or `Int.MAX`. |
| `InvalidUtf8` | *(none)* | `read_string` encountered invalid UTF-8 bytes. |
| `InvalidFieldNumber` | `(UInt64)` | Tag decoded to reserved field number `0`. |
| `UnsupportedGroup` | *(none)* | Deprecated proto2 group wire type `3` or `4`. |

## Status

| File | Status | Notes |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Root re-exports only. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — `ProtobufError` variants, equality matrix, `Display`, and `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, canonical 10-byte varints, ZigZag, fixed-width, `ProtobufCursor`, `MAX_LENGTH_DELIM`, and `skip` under the interpreter. |

## See also

- [`core.encoding`](/docs/stdlib/encoding) — JSON, Base64, hex, and standalone varint codecs.
- [`core.net` / HTTP/2](/docs/stdlib/http2) — HTTP/2 framing used underneath gRPC and Connect.
- [`core.compress`](/docs/stdlib/compress) — gzip and Zstd message compression.
