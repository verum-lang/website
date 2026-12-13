---
title: core.compress — compression codecs
description: Gzip, raw DEFLATE, zlib and LZ4 compression, bounded decoding and codec selection.
status: regression-only
---

# `core.compress` — compression codecs

Gzip, raw DEFLATE, zlib and LZ4 provide encoders and bounded decoders
written in Verum. `Identity` copies bytes without compression. Calling the
Brotli or Zstd backends stops execution because those operations are unavailable.

## Decode one gzip member

This complete program decodes a fixed gzip member and verifies its output.
Run it with `verum run --tier interpret` in a project.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // One complete gzip member containing the UTF-8 bytes of "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

The example verifies interpreter execution. It does not establish native AOT
support for every compression operation.

## Decoding contract

All three supported decoding methods take `input: &[Byte]`, a positive
`max_output_bytes: Int` and `out: &mut List<Byte>`. They return
`Result<Int, CompressError>`; the integer is the number of bytes appended.

| Method | Accepted input |
|---|---|
| `Gzip.decode` | One or more consecutive complete gzip members. |
| `Gzip.decode_single` | Exactly one complete gzip member. |
| `Deflate.decode` | One complete raw DEFLATE stream, without a container. |
| `Zlib.decode` | A single zlib stream with a valid window, header and Adler-32 checksum. |
| `Lz4.decode` | Complete LZ4 frames, including skippable frames and dependent blocks. |
| `Lz4.decode_raw` | A single raw LZ4 block. |

The limit caps the bytes appended by this call, including all gzip members.
Previously existing output bytes are retained. Failure leaves `out` unchanged,
including when a later member fails after an earlier member decoded correctly.
The decoder stages its output before appending it, so budget memory for both
the decoded buffer and the destination rather than treating the API as a
streaming reader.

Gzip decoding validates headers, optional header fields, header CRC when
present, payload CRC32 and ISIZE. DEFLATE supports stored, fixed-Huffman and
dynamic-Huffman blocks. Invalid code trees, reserved symbols, impossible
back-references and truncated input are rejected. Trailing bytes, including
zero padding, are rejected; `decode_single` also rejects a second gzip member.
CRC and length checks detect corruption. They do not authenticate the sender.

## Limits and errors

Bound compressed input before calling a decoder and choose a realistic output
budget for the application. A positive expansion limit does not replace limits
on incoming request size, concurrent requests or the format inside the decoded
bytes. For a gzip-compressed tar archive, decode first, then call the
[strict tar reader](/docs/stdlib/archive#strict-complete-stream-reading) with its
own resource policy.

| Error | Meaning |
|---|---|
| `CorruptInput(Text)` | Invalid framing, truncation, checksum or compressed data. |
| `OutputTooLarge { limit }` | Nonpositive output limit or expansion exceeding the budget. |
| `UnsupportedAlgorithm(Algorithm)` | Declared error for an unavailable algorithm. |
| `BufferTooSmall { need, have }` | Declared error for insufficient fixed output storage. |
| `InvalidLevel { algo, level }` | Declared error for an invalid encoder level. |
| `DictionaryMismatch` | Declared dictionary incompatibility error. |
| `IoFailure(Text)` | Declared I/O error carrier. |

The zlib and LZ4 interfaces accept no preset dictionary. Streams that declare
one fail with `DictionaryMismatch`. The unavailable Brotli and Zstd operations
can panic before returning a `CompressError`.

## Choose a compression level

For `Gzip.encode`, `Deflate.encode` and `Zlib.encode`, level 0 stores blocks
without compression. Levels 1 through 9 set the search depth for repeated
sequences. The encoder writes stored or fixed-Huffman blocks. An out-of-range
level selects 6.

`Lz4.encode` writes independent blocks of up to 64 KiB with block and content
checksums. Levels 1 through 12 control the search effort. Other values select
level 1. Use `Lz4.encode_raw` when the surrounding format already supplies
framing and the reader expects a single block.

## Module layout

| Module | Types and operations |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Shared DEFLATE encoder and decoder with gzip and zlib framing. |
| `core.compress.mod_brotli` | Declared `Brotli` API; backend unavailable. |
| `core.compress.mod_zstd` | Declared `Zstd` and dictionary API; backend unavailable. |
| `core.compress.mod_lz4` | LZ4 frames and raw blocks. |

The Verum implementations use CRC32 for gzip, Adler-32 for zlib and XXH32
for LZ4 frames. Check the dependencies of each native executable separately.

## Algorithm selection

`Algorithm` contains `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` and
`Identity`. `content_encoding()` returns an HTTP token;
`Algorithm.from_content_encoding(&Text)` parses tokens case-insensitively and
returns `Maybe.None` for an unknown token.

| Algorithm | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

The helper maps the ambiguous `deflate` token to raw `Deflate`. When a
protocol requires zlib framing, select `Algorithm.Zlib` explicitly.

## Protocol and dispatch

`Codec` declares an `ALGORITHM` associated constant plus `encode` and `decode`
methods. Encoding takes a level; decoding takes an output limit. Both accept a
byte slice and mutable output list and return the number of appended bytes
through `Result<Int, CompressError>`.

Pass an `Algorithm` to the free `encode` and `decode` functions to select a
codec at runtime. With `Algorithm.Identity`, both functions append the input
bytes to the existing destination. Decoding requires a positive limit. If
the input exceeds it, match `CompressError.OutputTooLarge { limit }` to read
the supplied limit. The destination still contains exactly its previous bytes.

## See also

- [Archive packaging](/docs/stdlib/archive) — named entries inside decoded bytes.
- [Encoding formats](/docs/stdlib/encoding) — data representation, including JSON and Base64.
- [Networking](/docs/stdlib/net) — HTTP integrations and transport.
- [Decoder implementation](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
