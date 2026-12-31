---
sidebar_position: 35
title: core.compress — compression codecs
description: Pure-Verum Gzip, raw DEFLATE, zlib, Brotli, Zstd (with dictionaries), and LZ4 codecs with bounded decoding, decompression-bomb protection, and runtime algorithm dispatch.
status: partial
status_detail: "Interpreter conformance tests pass for mod_gzip, mod_lz4, mod_brotli, and mod_zstd (stable) and cover the top-level Algorithm and CompressError dispatch surface in core-tests/compress/mod (partial); full native AOT parity remains tracked."
---

# `core.compress` — Compression codecs

`core.compress` provides pure-Verum one-shot encoders and bounded decoders at **Ring 5 (domain)** covering **Gzip** (RFC 1952), **raw DEFLATE** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard** (RFC 8878, including raw and trained dictionaries), **LZ4** (framed and raw blocks), and **Identity** (no-op passthrough).

Every decoder enforces an explicit positive `max_output_bytes` ceiling to stop decompression bombs and stages decoded bytes transactionally so any error leaves the caller's destination buffer untouched.

## Choosing a compression codec {#choosing-a-compression-codec}

| Codec / API | Module | Best for | Notes |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | General-purpose storage, RPC, and small repeated payloads | High ratio and speed; supports raw and trained dictionaries (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Ultra-fast caches, WAL frames, and real-time pipelines | Framed (`encode`/`decode` with XXH32) or raw blocks (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Static HTTP/web assets (`Content-Encoding: br`) | Highest text/HTML/JS compression ratio |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | Legacy HTTP (`gzip`), `.tar.gz` archives, and universal interop | RFC 1952 Gzip (`Gzip`), RFC 1950 zlib, and RFC 1951 raw DEFLATE |
| **Dynamic dispatch** | `core.compress.Algorithm` | Negotiating `Content-Encoding` headers at runtime | `Algorithm.from_content_encoding` + top-level `encode`/`decode` (including `Identity`) |

## Quick start {#quick-start}

### Decode a gzip member

This complete program decodes a fixed gzip member and verifies the output (run with `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // One complete gzip member containing the UTF-8 bytes of "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Runtime `Content-Encoding` dispatch and Zstd dictionaries

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### LZ4 frames vs raw blocks

Use `Lz4.encode` / `Lz4.decode` for self-describing framed streams with block and content XXH32 checksums, or `Lz4.encode_raw` / `Lz4.decode_raw` when an enclosing container already provides framing and integrity checks:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Choosing a codec

| Codec | Integrity check | Dictionaries | Typical use cases |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (plus optional header CRC-16) | No | HTTP `Content-Encoding: gzip`, `.tar.gz` archives, portable tooling interop. |
| `Deflate` | None | No | Raw RFC 1951 streams inside higher-level containers (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Rejected (`DictionaryMismatch`) | PNG `IDAT` streams and RFC 1950 framed payloads. |
| `Brotli` | Bitstream validation | Embedded RFC 7932 static dictionary | HTTP `Content-Encoding: br` for HTML, CSS, JavaScript, and JSON assets. |
| `Zstd` | Optional XXH64 (verified on decode) | Raw history prefix or trained RFC 8878 dict | `.tar.zst` bundles, RPC payloads, database pages, small-message dictionaries. |
| `Lz4` | XXH32 (framed mode) / None (raw mode) | Rejected (`DictionaryMismatch`) | Latency-sensitive pipelines, IPC/RDMA buffers, log blocks. |
| `Identity` | None | No | Pass-through negotiation fallback with the same `max_output_bytes` guard. |

## Module layout

| Module | Exports | Checksum / framing |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, `Codec` protocol, free functions `encode` and `decode`. | Runtime dispatcher across all codecs + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Shared DEFLATE codec; CRC-32 + ISIZE for gzip, Adler-32 for zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | RFC 7932 bitstream + embedded static dictionary. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | RFC 8878 frames, XXH64 content checksum verification, raw & trained dicts. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | LZ4 standard/skippable frames (XXH32 block & content checksums) + raw blocks. |

## `Algorithm` and HTTP negotiation

`Algorithm` has seven variants and implements `Display`, `Debug`, `PartialEq`, and `Eq`:

| Variant | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Notes |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Matches `"gzip"` (ASCII case-insensitive) | RFC 1952 container around DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Matches `"deflate"` | Raw RFC 1951 DEFLATE (no wrapper). |
| `Algorithm.Zlib` | `"deflate"` | *(select `Algorithm.Zlib` explicitly)* | RFC 1950 zlib container; shares HTTP token with `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Matches `"br"` | RFC 7932 dense text-optimized codec. |
| `Algorithm.Zstd` | `"zstd"` | Matches `"zstd"` | RFC 8878 tunable speed/ratio codec. |
| `Algorithm.Lz4` | `"lz4"` | Matches `"lz4"` | High-speed frame/block codec. |
| `Algorithm.Identity` | `"identity"` | Matches `"identity"` | No-op passthrough. |

Unknown tokens return `Maybe.None`. Because HTTP's `"deflate"` token is ambiguous, `from_content_encoding` maps it to raw `Algorithm.Deflate`; choose `Algorithm.Zlib` explicitly when the peer uses zlib framing.

## `Codec` protocol vs unit codec structs

`core.compress` defines a one-shot `Codec` protocol alongside free runtime-dispatch functions:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Inherent methods on built-in unit codec structs"}
The built-in codec unit types (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) expose `ALGORITHM`, `encode`, `decode`, and codec-specific extensions as inherent items rather than `implement Codec for ...` blocks. Call them directly (such as `Gzip.encode(...)`) when the algorithm is statically known, or use `core.compress.encode(algo, ...)` and `core.compress.decode(algo, ...)` for runtime dispatch.
:::

## Codec methods and compression levels

All encoders return `Result<Int, CompressError>` with the number of bytes appended to `out`. All decoders accept `input: &[Byte]`, a positive `max_output_bytes: Int`, and `out: &mut List<Byte>`, returning the count of decoded bytes appended.

| Codec | Methods | Levels (default / out-of-range fallback) | Decoding behavior |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` stored, `1..=9` search depth (default & fallback `6`). | `decode` reads 1+ consecutive complete gzip members; `decode_single` accepts exactly one member. Validates header CRC16 (if present), payload CRC-32, and ISIZE. Rejects trailing bytes including zero padding. |
| `Deflate` | `encode`, `decode` | `0` stored, `1..=9` search depth (default & fallback `6`). | Decodes one complete raw DEFLATE stream (stored, fixed-Huffman, and dynamic-Huffman blocks); rejects trailing bytes. |
| `Zlib` | `encode`, `decode` | `0` stored, `1..=9` search depth (default & fallback `6`). | Decodes one zlib stream, validating CMF/FLG check bits and Adler-32 trailer. Preset-dictionary streams fail with `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (default & fallback `4`); `window_bits` `10..=24` (default & fallback `22`). | Decodes one complete RFC 7932 stream using the embedded static dictionary; rejects nonzero final padding bits and trailing bytes. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` and negative fast levels `-131072..=-1` (default, `0`, & fallback `3`). | Decodes concatenated standard and skippable frames, verifying declared content size and XXH64 checksum when present. Encoder writes at most one match per compressed block and omits the optional checksum. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (default & fallback `1`). | `encode` writes independent 64 KiB blocks with block & content XXH32 checksums. `decode` reads standard and skippable frames (including dependent blocks); preset dictionary IDs fail with `DictionaryMismatch`. `encode_raw`/`decode_raw` operate on a single unframed block. |

### Zstandard dictionaries

`Zstd.encode_with_dict(input, dict, level, out)` and `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` accept either a trained [RFC 8878 dictionary](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) (carrying magic `0xec30a437`, a nonzero dictionary ID, entropy tables, and repeat offsets) or a raw history prefix:

- Trained dictionaries embed their ID in the frame header; a missing or mismatched ID produces `CompressError.DictionaryMismatch`.
- Raw prefixes carry no ID; callers must supply the exact matching byte slice on both encode and decode.

## Decompression-bomb protection and transactional semantics

Every decoder enforces three safety invariants:

1. **Mandatory positive bound:** `max_output_bytes <= 0` fails immediately with `CompressError.OutputTooLarge { limit: max_output_bytes }`. The bound caps the total bytes appended across all concatenated members or frames.
2. **Transactional output:** Decoders stage decoded bytes in an internal buffer and append to `out` only after all framing, checksums, and trailing-byte checks succeed. Any failure — even on a second member after an earlier member succeeded — leaves `out`'s existing bytes untouched.
3. **Isolated history:** Bytes already present in `out` before the call are never visible to LZ77 back-references.

:::caution{title="Memory budgeting and layered limits"}
Because decoders stage decoded output before appending to `out`, peak memory during decoding is up to twice the decoded payload size. Always cap compressed input size before decoding, choose a realistic `max_output_bytes`, and — for compressed archives such as `.tar.gz` — follow decompression with the [strict tar reader](/docs/stdlib/archive#strict-complete-stream-reading) and its own `TarReadLimits`. Checksums (CRC-32, Adler-32, XXH32, XXH64) detect corruption only; they do not authenticate an untrusted sender.
:::

## Error taxonomy

`CompressError` implements `Display`, `Debug`, `PartialEq`, and `Eq`:

| Variant | Public fields / payload | When returned |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Bad magic, invalid header/tree/back-reference, truncation, checksum mismatch, nonzero padding, or trailing bytes. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, expansion exceeding `max_output_bytes`, or output list size overflow. |
| `DictionaryMismatch` | *(none)* | Missing/mismatched Zstd dictionary ID, or preset dictionary flag set in a zlib or LZ4 stream. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Declared error for an unavailable algorithm. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Declared error for insufficient fixed output storage. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Declared error for an invalid encoder level. |
| `IoFailure` | `(Text)` | I/O error or size-bound overflow (for example, `Zstd.encode` size checks). |

## Current limitations

- **Brotli native AOT source build diagnostic:** Under the interpreter, `Brotli` encodes and decodes reference streams cleanly. Compiling `br_compressed` in `core/compress/mod_brotli.vr` through the LLVM backend can report `Unproven native array storage`; run affected projects with `verum run --tier interpret`.
- **One-shot buffered API:** Streaming `Read`/`Write` wrapper adapters are not yet provided; codecs operate on complete in-memory slices and `List<Byte>` buffers.

## Status

| File | Status | Notes |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — `Algorithm` tokens, case-insensitive parsing, and `CompressError` coverage. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — raw DEFLATE, multi-member gzip, CRC/ISIZE failures, and zlib under the interpreter. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — raw blocks, framed streams, limits, corrupt offsets, and XXH32 checksums under the interpreter. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — static dictionary transforms, block contexts, decoding limits, and malformed streams under the interpreter. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — checksums, raw/trained dictionaries, concatenated frames, Huffman/FSE decoding, and limits under the interpreter. |

## See also

- [`core.archive`](/docs/stdlib/archive) — tar packaging composed on top of `core.compress`.
- [`core.encoding`](/docs/stdlib/encoding) — JSON, Base64, hex, and varint codecs.
- [`core.net`](/docs/stdlib/net) — HTTP `Content-Encoding` transport integration.
