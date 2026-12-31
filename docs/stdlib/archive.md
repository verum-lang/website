---
sidebar_position: 5
title: archive
description: Create and validate USTAR/GNU/PAX tar archives (core.archive.tar), inspect ArchiveEntry and TarEntry views, enforce bounded strict reading, and compose with core.compress.
status: partial
status_detail: "USTAR/GNU/PAX tar writing, strict bounded reading, universal Archive/TarFormat round-trips, and gzip pipeline composition are covered under the interpreter across core-tests/archive/{tar,mod}; native AOT parity and zip/ar/cpio formats remain tracked."
---

# `core.archive` — File-archive packaging

`core.archive` provides multi-file archive packaging at **Ring 4 (language-services)**. It separates packaging (`List<Entry> -> List<Byte>`) from byte-stream compression ([`core.compress`](/docs/stdlib/compress)): `core.archive.tar` reads and writes uncompressed tar streams, and callers wrap or unwrap gzip or zstd layers explicitly.

Use `core.archive.tar.read_archive_strict` with explicit `TarReadLimits` whenever reading untrusted archives. It validates complete framing, numeric bounds, extensions, and zero padding before returning any entries.

## Module layout

| Module | Exports |
| --- | --- |
| `core.archive` | `public module tar`, `Archive` protocol, `ArchiveEntry` (and getters), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, universal constructors (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), unprefixed `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` re-exports, and `tar_`-prefixed function re-exports (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive`, and entry builders) from `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (and getters), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Choosing an archive API {#choosing-an-archive-api}

| Need | API | Safety / boundary notes |
| --- | --- | --- |
| Read untrusted or externally supplied tar archives | `read_archive_strict(bytes, &limits)` | Enforces explicit `TarReadLimits` (input bytes, entries, content, PAX extensions, trailing padding) before returning any entries |
| Read trusted internal tar buffers | `read_archive(bytes)` | Convenience decoder without custom resource-budget tuning |
| Write portable tar archives (including long paths) | `write_archive(&entries)` | Emits USTAR headers with two terminating zero blocks; automatically prepends PAX headers when paths exceed 155 + 100 bytes |
| Produce or unpack `.tar.gz` / `.tar.zst` bundles | `core.archive.tar` + [`core.compress`](/docs/stdlib/compress) (`Gzip` / `Zstd`) | Always bound decompression output first (`Gzip.decode_single` / `Zstd.decode`), then pass decompressed bytes to `read_archive_strict` |
| Write format-agnostic archival pipelines | `Archive` protocol + `TarFormat` / `adapter_for` | Uses universal `ArchiveEntry`, `ArchiveEntryKind`, and `ArchiveAlgorithm` abstractions |

## Quick start: create and strictly verify a tar archive {#quick-start}

This complete program builds a tar archive containing one binary entry and validates it with explicit `TarReadLimits` (run with `verum run --tier interpret`):

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## Composing `core.archive` with `core.compress` (`.tar.gz` / `.tar.zst`)

`core.archive` intentionally keeps compression orthogonal. To produce and safely unpack a `.tar.gz` bundle, encode the tar bytes with `core.compress.mod_gzip.Gzip.encode` on write, and decode with a bounded `Gzip.decode_single` before passing the decompressed bytes to `read_archive_strict` on read:

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

Swap `Gzip.encode` / `Gzip.decode_single` for `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` to produce and verify `.tar.zst` bundles with the same two-stage bounding discipline.

## `core.archive.tar` — Tar entries, types, and writing

### `TarEntry` fields and borrowed views {#tarentry-borrowed-views}

All ten fields of `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) are `public`, and `TarEntry` also provides borrowed view methods so callers can inspect paths, kinds, and binary payloads by reference without copying:

| Method | Return type | Meaning |
| --- | --- | --- |
| `path()` | `&Text` | Archive path using `/` separators (unvalidated; callers must normalize/screen before disk extraction). |
| `entry_type()` | `&EntryType` | Regular file, directory, symlink/hardlink (carrying target `&Text`), or special tar type. |
| `content()` | `&List<Byte>` | Exact binary payload (non-empty only for regular files). |
| `mode()` | `Int` | POSIX mode bits (for example `0o644` or `0o755`). |
| `mtime()` | `Int` | Modification time in Unix seconds. |

### `EntryType` and constructors

`EntryType` has nine variants (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), mapped to canonical USTAR typeflag ASCII bytes (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) via `entry_type_byte(&EntryType) -> Byte`.

| Constructor (`core.archive.tar`) | Signature | Notes |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Regular file; sets `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Directory entry with empty content. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Symlink using conventional `0o777` mode. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Symlink preserving an explicit POSIX mode. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Hardlink storing `target` without filesystem access. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` emits USTAR headers with two terminating 512-byte zero blocks. Paths that cannot be split on a `/` boundary into a 155-byte prefix and 100-byte name automatically receive a preceding local PAX extended header carrying `path`.

`TarError` (9 variants, implementing `Display`, `Debug`, `Clone`, `PartialEq`, and `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Strict complete-stream reading

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` validates an entire uncompressed tar buffer against an explicit profile and resource budget before returning any entries.

**Accepted profile:**

- Exact USTAR (`"ustar\000"`) and GNU (`"ustar  \0"`) 512-byte headers with checked checksums and nonnegative octal or GNU binary numeric fields.
- Regular files (`'0'` / NUL), directories (`'5'`), hard links (`'1'`), and symbolic links (`'2'`).
- GNU long-path (`'L'`) and long-link (`'K'`) extensions (must end with a single NUL and contain no embedded NUL).
- At most one local PAX header (`'x'`) per entry, restricted to `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname`, and integer `mtime`. PAX `size` governs the entry's payload and padding, never an extension header's own body.

**Rejected inputs:**

- Global PAX (`'g'`), sparse files, character/block devices, FIFOs, unknown typeflags, and unknown PAX keys.
- Non-UTF-8 text, embedded NUL in extensions, duplicate or competing GNU/PAX overrides, orphan extensions, non-file entries with nonzero payload, negative or fractional numbers, and GNU binary fields with the sign bit set.
- Nonzero payload padding, missing or isolated zero terminator blocks, and non-zero or non-block-aligned trailing data.

### `TarReadLimits`, `TarReadLimit`, and `TarReadError`

Every field of `TarReadLimits` is public and must be nonnegative (`0` forbids that resource; even an empty valid archive requires `max_input_bytes >= 1024` for the two zero terminator blocks). `TarReadLimits` implements `Default` (64 MiB input/total content, 10,000 entries/extensions, 16 MiB per entry, 1 MiB extension bytes, 4 KiB text, 10 KiB trailing padding), `Clone`, `PartialEq`, `Eq`, and `Debug`:

| `TarReadLimits` field | Matching `TarReadLimit` variant | Budget controlled |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Total uncompressed input buffer length. |
| `max_entries` | `EntryCount` | Returned entries (excluding extension headers). |
| `max_entry_bytes` | `EntryBytes` | Payload size of any single returned entry. |
| `max_total_content_bytes` | `TotalContentBytes` | Combined payload bytes across all returned entries. |
| `max_extensions` | `ExtensionCount` | Number of PAX / GNU extension headers. |
| `max_extension_bytes` | `ExtensionBytes` | Combined payload bytes across all extension headers. |
| `max_text_bytes` | `TextBytes` | Byte length of any decoded path, link target, or owner string. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Whole zero blocks permitted after the two required end blocks. |

`TarReadLimit` implements `Clone`, `PartialEq`, and `Eq`. `TarReadError` (11 variants, implementing `Display`, `Debug`, `Clone`, `PartialEq`, and `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Application admission and the permissive reader

:::caution{title="Strict format validation is not extraction safety"}
`read_archive_strict` validates wire framing and resource caps only. Before extracting an untrusted archive to disk, applications must independently reject absolute paths, `..` traversal components, duplicate or colliding file/directory paths, and unwanted symlinks or hardlinks, and bound compressed expansion before tar parsing. See [source archives](/docs/tooling/cog-packages#source-archive) for Cog publication checks.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` keeps legacy permissive framing behavior (tolerating missing end blocks and global PAX headers without resource caps). `TarFormat.unpack` delegates to `read_archive`; call `read_archive_strict` directly whenever strict admission validation is required.

## Universal `Archive` protocol and `ArchiveEntry`

`core.archive` defines a format-neutral layer over `ArchiveEntry` and the `Archive` protocol:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### `ArchiveEntry` accessors and constructors

`ArchiveEntry` stores its fields privately and exposes five read-only accessors:

| Method | Return type | Meaning |
| --- | --- | --- |
| `path()` | `&Text` | Entry path inside the archive. |
| `mode()` | `Int` | POSIX mode bits (for example `0o644`). |
| `mtime()` | `Int` | Modification time in Unix seconds (`0` for unset). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)`, or `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | File payload bytes (non-empty for regular files). |

Construct universal entries with `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (the root also re-exports the tar-specific constructors as `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive`, and `tar_write_archive`).

### Universal `Archive` worked example

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### `TarEntry` ↔ `ArchiveEntry` conversion

| Function | Signature | Notes |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Preserves path, mode, mtime, content, and supported link targets. Rejects device, FIFO, and PAX kinds with `ArchiveError.InvalidEntry`. Drops `uid`, `gid`, `uname`, and `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Reconstructs a `TarEntry` with default owner metadata (`uid/gid = Some(0)`, empty `uname`/`gname`). |

### Algorithm dispatch

`tar_format() -> TarFormat` constructs the concrete tar adapter implementing `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` returns `ArchiveError.UnsupportedAlgorithm` for unimplemented formats; note that dynamic `Heap<dyn Archive>` coercion can fail strict source checking, so prefer `tar_format()` directly.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Concrete adapter |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Unimplemented (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Unimplemented (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Unimplemented (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm`, and `ArchiveError` all implement `Clone`, `PartialEq`, and `Eq`; `TarFormat` implements `Default`, `Clone`, and `Debug`. `ArchiveError` also implements `Display` and `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Status

| File | Status | Notes |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — universal `Archive` protocol, `TarFormat`, `ArchiveEntry`, conversions, `TarReadLimits.default()`, and `.tar.gz` composition covered under the interpreter. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — USTAR/GNU/PAX writer, strict bounded reader, entry views, and error taxonomy covered under the interpreter. |

## See also

- [`core.compress`](/docs/stdlib/compress) — gzip, Brotli, Zstd, and LZ4 codecs composed around archive streams.
- [`core.encoding`](/docs/stdlib/encoding) — structured data serialization formats.
- [`core.io`](/docs/stdlib/io) — byte-stream I/O primitives.
- [Cog source archives](/docs/tooling/cog-packages#source-archive) — package archive layout and manifest checks.
